use std::{
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use anyhow::Result;
use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{SaltString, rand_core::OsRng},
};
use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode, header},
};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, FromQueryResult, Statement};
use serde::{Deserialize, Serialize};

#[derive(Clone)]
pub struct AuthState {
    db: DatabaseConnection,
    registrations_enabled: bool,
    secret: Arc<Vec<u8>>,
}

impl AuthState {
    pub fn new(db: DatabaseConnection, registrations_enabled: bool, secret: Vec<u8>) -> Self {
        Self {
            db,
            registrations_enabled,
            secret: Arc::new(secret),
        }
    }

    pub fn database(&self) -> &DatabaseConnection {
        &self.db
    }

    pub async fn user_exists(&self, id: i64) -> Result<bool, ApiError> {
        let statement = Statement::from_sql_and_values(
            DbBackend::Sqlite,
            "SELECT id FROM users WHERE id = ?",
            [id.into()],
        );
        self.db
            .query_one(statement)
            .await
            .map(|row| row.is_some())
            .map_err(|error| {
                tracing::error!(%error, "User lookup failed");
                internal_error()
            })
    }

    pub async fn authenticate(&self, headers: &HeaderMap) -> Result<AuthenticatedUser, ApiError> {
        let unauthorized = || (StatusCode::UNAUTHORIZED, "Invalid or missing bearer token");
        let authorization = headers
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .ok_or_else(unauthorized)?;
        let (scheme, token) = authorization.split_once(' ').ok_or_else(unauthorized)?;
        if !scheme.eq_ignore_ascii_case("bearer") || token.is_empty() {
            return Err(unauthorized());
        }
        let claims = decode::<Claims>(
            token,
            &DecodingKey::from_secret(&self.secret),
            &Validation::default(),
        )
        .map_err(|_| unauthorized())?
        .claims;
        let user_id: i64 = claims.sub.parse().map_err(|_| unauthorized())?;
        let statement = Statement::from_sql_and_values(
            DbBackend::Sqlite,
            "SELECT account_type FROM users WHERE id = ?",
            [user_id.into()],
        );
        let row = self
            .db
            .query_one(statement)
            .await
            .map_err(|error| {
                tracing::error!(%error, "Authorization database error");
                internal_error()
            })?
            .ok_or_else(unauthorized)?;
        let account_type: String = row
            .try_get("", "account_type")
            .map_err(|_| internal_error())?;
        Ok(AuthenticatedUser {
            id: user_id,
            account_type: AccountType::try_from(account_type.as_str())?,
        })
    }
}

pub struct AuthenticatedUser {
    id: i64,
    account_type: AccountType,
}

impl AuthenticatedUser {
    pub fn require_owner_or_admin(&self, target_id: i64) -> Result<(), ApiError> {
        if self.id != target_id && self.account_type != AccountType::Admin {
            return Err((StatusCode::FORBIDDEN, "Not allowed to access this user"));
        }
        Ok(())
    }
}

#[derive(Deserialize)]
pub struct RegisterRequest {
    username: String,
    password: String,
    display_name: String,
}

#[derive(Deserialize)]
pub struct LoginRequest {
    username: String,
    password: String,
}

#[derive(PartialEq, Serialize)]
enum AccountType {
    Admin,
    User,
    Guest,
}

impl TryFrom<&str> for AccountType {
    type Error = ApiError;

    fn try_from(value: &str) -> Result<Self, Self::Error> {
        match value {
            "Admin" => Ok(Self::Admin),
            "User" => Ok(Self::User),
            "Guest" => Ok(Self::Guest),
            _ => Err(internal_error()),
        }
    }
}

#[derive(Serialize)]
pub struct User {
    id: i64,
    username: String,
    display_name: String,
    account_type: AccountType,
}

#[derive(FromQueryResult)]
struct UserRecord {
    id: i64,
    username: String,
    password_hash: String,
    display_name: String,
    account_type: String,
}

impl TryFrom<UserRecord> for User {
    type Error = (StatusCode, &'static str);

    fn try_from(record: UserRecord) -> Result<Self, Self::Error> {
        let account_type = AccountType::try_from(record.account_type.as_str())?;
        Ok(Self {
            id: record.id,
            username: record.username,
            display_name: record.display_name,
            account_type,
        })
    }
}

pub(crate) type ApiError = (StatusCode, &'static str);

fn internal_error() -> ApiError {
    (StatusCode::INTERNAL_SERVER_ERROR, "Internal server error")
}

pub async fn register(
    State(state): State<AuthState>,
    Json(request): Json<RegisterRequest>,
) -> Result<(StatusCode, Json<User>), ApiError> {
    if request.username.trim().is_empty()
        || request.display_name.trim().is_empty()
        || request.password.is_empty()
        || request.username.len() > 255
        || request.display_name.len() > 255
        || request.password.len() > 1024
    {
        return Err((StatusCode::BAD_REQUEST, "Invalid registration fields"));
    }
    let password = request.password;
    let hash = tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map(|hash| hash.to_string())
    })
    .await
    .map_err(|_| internal_error())?
    .map_err(|_| internal_error())?;
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "INSERT INTO users (username, password_hash, display_name, account_type) \
         SELECT ?, ?, ?, \
             CASE WHEN NOT EXISTS (SELECT 1 FROM users) THEN 'Admin' ELSE 'User' END \
         WHERE ? OR NOT EXISTS (SELECT 1 FROM users) \
         RETURNING id, username, password_hash, display_name, account_type",
        [
            request.username.clone().into(),
            hash.into(),
            request.display_name.into(),
            state.registrations_enabled.into(),
        ],
    );
    let row = match state.db.query_one(statement).await {
        Ok(row) => row,
        Err(error) => {
            if error
                .to_string()
                .contains("UNIQUE constraint failed: users.username")
            {
                return Err((StatusCode::CONFLICT, "Username already exists"));
            }
            tracing::error!(%error, "Registration database error");
            return Err(internal_error());
        }
    };
    let row = row.ok_or((StatusCode::FORBIDDEN, "Registrations are disabled"))?;
    let record = UserRecord::from_query_result(&row, "").map_err(|_| internal_error())?;
    Ok((StatusCode::CREATED, Json(record.try_into()?)))
}

#[derive(Clone, Serialize, Deserialize)]
struct Claims {
    sub: String,
    iat: u64,
    exp: u64,
}

#[derive(Serialize)]
pub struct LoginResponse {
    token: String,
    user: User,
}

pub async fn login(
    State(state): State<AuthState>,
    Json(request): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, ApiError> {
    if request.username.len() > 255 || request.password.len() > 1024 {
        return Err((StatusCode::UNAUTHORIZED, "Invalid username or password"));
    }
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "SELECT id, username, password_hash, display_name, account_type FROM users WHERE username = ?",
        [request.username.into()],
    );
    let row = state
        .db
        .query_one(statement)
        .await
        .map_err(|error| {
            tracing::error!(%error, "Login database error");
            internal_error()
        })?
        .ok_or((StatusCode::UNAUTHORIZED, "Invalid username or password"))?;
    let record = UserRecord::from_query_result(&row, "").map_err(|_| internal_error())?;
    let hash = record.password_hash.clone();
    let verified = tokio::task::spawn_blocking(move || {
        PasswordHash::new(&hash).ok().is_some_and(|parsed| {
            Argon2::default()
                .verify_password(request.password.as_bytes(), &parsed)
                .is_ok()
        })
    })
    .await
    .map_err(|_| internal_error())?;
    if !verified {
        return Err((StatusCode::UNAUTHORIZED, "Invalid username or password"));
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| internal_error())?
        .as_secs();
    let claims = Claims {
        sub: record.id.to_string(),
        iat: now,
        exp: now + 24 * 60 * 60,
    };
    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(&state.secret),
    )
    .map_err(|_| internal_error())?;
    Ok(Json(LoginResponse {
        token,
        user: record.try_into()?,
    }))
}
