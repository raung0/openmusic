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
    extract::{Path, State},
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
            "SELECT account_type, token_version FROM users WHERE id = ?",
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
        let token_version: i64 = row
            .try_get("", "token_version")
            .map_err(|_| internal_error())?;
        if token_version != claims.token_version {
            return Err(unauthorized());
        }
        Ok(AuthenticatedUser {
            id: user_id,
            account_type: account_type.parse()?,
            expires_at: claims.exp,
        })
    }
}

pub struct AuthenticatedUser {
    id: i64,
    account_type: AccountType,
    expires_at: u64,
}

impl AuthenticatedUser {
    pub fn authorized_id(&self, id: &str) -> Result<i64, ApiError> {
        if id == "me" {
            return Ok(self.id);
        }
        let target_id = parse_user_id(id)?;
        if self.id != target_id && self.account_type != AccountType::Admin {
            return Err((StatusCode::FORBIDDEN, "Not allowed to access this user"));
        }
        Ok(target_id)
    }
}

pub fn parse_user_id(id: &str) -> Result<i64, ApiError> {
    id.parse()
        .map_err(|_| (StatusCode::BAD_REQUEST, "Invalid user ID"))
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
    #[serde(default)]
    remember_me: bool,
}

#[derive(PartialEq, Serialize)]
enum AccountType {
    Admin,
    User,
    Guest,
}

impl std::str::FromStr for AccountType {
    type Err = ApiError;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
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
    token_version: i64,
}

impl TryFrom<UserRecord> for User {
    type Error = ApiError;

    fn try_from(record: UserRecord) -> Result<Self, Self::Error> {
        Ok(Self {
            id: record.id,
            username: record.username,
            display_name: record.display_name,
            account_type: record.account_type.parse()?,
        })
    }
}

pub(crate) type ApiError = (StatusCode, &'static str);

fn internal_error() -> ApiError {
    (StatusCode::INTERNAL_SERVER_ERROR, "Internal server error")
}

fn valid_name(value: &str) -> bool {
    value.len() <= 255 && !value.trim().is_empty()
}

fn valid_new_password(password: &str) -> bool {
    password.len() <= 1024 && password.encode_utf16().count() >= 8
}

fn hash_password(password: &str) -> Result<String, ApiError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|_| internal_error())
}

fn verify_password(password: &str, hash: &str) -> bool {
    PasswordHash::new(hash).ok().is_some_and(|parsed| {
        Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok()
    })
}

pub async fn register(
    State(state): State<AuthState>,
    Json(request): Json<RegisterRequest>,
) -> Result<(StatusCode, Json<User>), ApiError> {
    if !valid_name(&request.username)
        || !valid_name(&request.display_name)
        || !valid_new_password(&request.password)
    {
        return Err((StatusCode::BAD_REQUEST, "Invalid registration fields"));
    }
    let hash = tokio::task::spawn_blocking(move || hash_password(&request.password))
        .await
        .map_err(|_| internal_error())??;
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "INSERT INTO users (username, password_hash, display_name, account_type) \
         SELECT ?, ?, ?, \
             CASE WHEN NOT EXISTS (SELECT 1 FROM users) THEN 'Admin' ELSE 'User' END \
         WHERE ? OR NOT EXISTS (SELECT 1 FROM users) \
         RETURNING id, username, password_hash, display_name, account_type, token_version",
        [
            request.username.into(),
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
    token_version: i64,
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
        "SELECT id, username, password_hash, display_name, account_type, token_version FROM users WHERE username = ?",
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
    let record = tokio::task::spawn_blocking(move || {
        verify_password(&request.password, &record.password_hash).then_some(record)
    })
    .await
    .map_err(|_| internal_error())?
    .ok_or((StatusCode::UNAUTHORIZED, "Invalid username or password"))?;
    let lifetime = if request.remember_me {
        30 * 24 * 60 * 60
    } else {
        24 * 60 * 60
    };
    let expires_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| internal_error())?
        .as_secs()
        + lifetime;
    let token = issue_token(&state, record.id, record.token_version, expires_at)?;
    Ok(Json(LoginResponse {
        token,
        user: record.try_into()?,
    }))
}

fn issue_token(
    state: &AuthState,
    id: i64,
    token_version: i64,
    expires_at: u64,
) -> Result<String, ApiError> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| internal_error())?
        .as_secs();
    let claims = Claims {
        sub: id.to_string(),
        iat: now,
        exp: expires_at,
        token_version,
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(&state.secret),
    )
    .map_err(|_| internal_error())
}

pub async fn get_user(
    State(state): State<AuthState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<User>, ApiError> {
    let id = state.authenticate(&headers).await?.authorized_id(&id)?;
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "SELECT id, username, password_hash, display_name, account_type, token_version FROM users WHERE id = ?",
        [id.into()],
    );
    let row = state
        .database()
        .query_one(statement)
        .await
        .map_err(|_| internal_error())?
        .ok_or((StatusCode::NOT_FOUND, "User not found"))?;
    let record = UserRecord::from_query_result(&row, "").map_err(|_| internal_error())?;
    Ok(Json(record.try_into()?))
}

#[derive(Deserialize)]
pub struct AccountRequest {
    username: String,
    display_name: String,
}

pub async fn update_account(
    State(state): State<AuthState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(request): Json<AccountRequest>,
) -> Result<StatusCode, ApiError> {
    let id = state.authenticate(&headers).await?.authorized_id(&id)?;
    if !valid_name(&request.username) || !valid_name(&request.display_name) {
        return Err((StatusCode::BAD_REQUEST, "Invalid account fields"));
    }
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "UPDATE users SET username = ?, display_name = ? WHERE id = ?",
        [
            request.username.into(),
            request.display_name.into(),
            id.into(),
        ],
    );
    let result = state.database().execute(statement).await.map_err(|error| {
        if error
            .to_string()
            .contains("UNIQUE constraint failed: users.username")
        {
            return (StatusCode::CONFLICT, "Username already exists");
        }
        tracing::error!(%error, "Could not update account");
        internal_error()
    })?;
    if result.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, "User not found"));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct DisplayNameRequest {
    display_name: String,
}

pub async fn update_display_name(
    State(state): State<AuthState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(request): Json<DisplayNameRequest>,
) -> Result<StatusCode, ApiError> {
    let id = state.authenticate(&headers).await?.authorized_id(&id)?;
    if !valid_name(&request.display_name) {
        return Err((StatusCode::BAD_REQUEST, "Invalid display name"));
    }
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "UPDATE users SET display_name = ? WHERE id = ?",
        [request.display_name.into(), id.into()],
    );
    let result = state.database().execute(statement).await.map_err(|error| {
        tracing::error!(%error, "Could not update display name");
        internal_error()
    })?;
    if result.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, "User not found"));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct PasswordRequest {
    current_password: Option<String>,
    new_password: String,
}

#[derive(Serialize)]
pub struct TokenResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    token: Option<String>,
}

pub async fn update_password(
    State(state): State<AuthState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(request): Json<PasswordRequest>,
) -> Result<Json<TokenResponse>, ApiError> {
    let user = state.authenticate(&headers).await?;
    let id = user.authorized_id(&id)?;
    if request
        .current_password
        .as_ref()
        .is_some_and(|password| password.len() > 1024)
        || !valid_new_password(&request.new_password)
    {
        return Err((StatusCode::BAD_REQUEST, "Invalid password"));
    }
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "SELECT password_hash, token_version FROM users WHERE id = ?",
        [id.into()],
    );
    let row = state
        .database()
        .query_one(statement)
        .await
        .map_err(|error| {
            tracing::error!(%error, "Could not read password");
            internal_error()
        })?
        .ok_or((StatusCode::NOT_FOUND, "User not found"))?;
    let old_hash: String = row
        .try_get("", "password_hash")
        .map_err(|_| internal_error())?;
    let target_version: i64 = row
        .try_get("", "token_version")
        .map_err(|_| internal_error())?;
    let changing_own_password = user.id == id;
    let (old_hash, new_hash) = tokio::task::spawn_blocking(move || {
        let current = request.current_password.as_deref().unwrap_or_default();
        if changing_own_password && !verify_password(current, &old_hash) {
            return Err((StatusCode::FORBIDDEN, "Current password is incorrect"));
        }
        Ok((old_hash, hash_password(&request.new_password)?))
    })
    .await
    .map_err(|_| internal_error())??;
    let next_version = target_version.checked_add(1).ok_or_else(internal_error)?;
    let token = if changing_own_password {
        Some(issue_token(&state, user.id, next_version, user.expires_at)?)
    } else {
        None
    };
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "UPDATE users SET password_hash = ?, token_version = ? WHERE id = ? AND password_hash = ? AND token_version = ?",
        [
            new_hash.into(),
            next_version.into(),
            id.into(),
            old_hash.into(),
            target_version.into(),
        ],
    );
    let result = state.database().execute(statement).await.map_err(|error| {
        tracing::error!(%error, "Could not update password");
        internal_error()
    })?;
    if result.rows_affected() == 0 {
        return Err((StatusCode::CONFLICT, "Password changed; please try again"));
    }
    Ok(Json(TokenResponse { token }))
}
