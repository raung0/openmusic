use std::path::PathBuf;

use anyhow::{Context, Result, bail};
use axum::{
    Router,
    extract::DefaultBodyLimit,
    http::{HeaderValue, Method, Uri, header},
    routing::{get, post},
};
use serde::Deserialize;
use tower_http::cors::CorsLayer;

use crate::{
    auth::{self, AuthState},
    database::Database,
    plugin::PluginRegistry,
    profile_picture,
};

#[derive(Deserialize)]
#[serde(default)]
struct ApplicationConfig {
    pub bind: String,
    pub data_directory: PathBuf,
    pub database_url: String,
    pub registrations_enabled: bool,
    pub jwt_secret: Option<String>,
    pub allowed_origins: Vec<String>,
}

impl Default for ApplicationConfig {
    fn default() -> Self {
        let data_directory = dirs::data_local_dir().unwrap().join("openmusicd");
        Self {
            bind: "127.0.0.1:8090".to_owned(),
            database_url: data_directory
                .join("db.sqlite")
                .to_str()
                .unwrap()
                .to_owned(),
            data_directory,
            registrations_enabled: true,
            jwt_secret: None,
            allowed_origins: Vec::new(),
        }
    }
}

pub struct Application {
    config: ApplicationConfig,
    plugin_registry: PluginRegistry,
    database: Database,
}

impl Application {
    pub async fn new() -> Result<Self> {
        let defaults = ApplicationConfig::default();
        let config_path = defaults.data_directory.join("config.toml");
        let config = match std::fs::read_to_string(&config_path) {
            Ok(contents) => toml::from_str(&contents)
                .with_context(|| format!("Invalid configuration in {}", config_path.display()))?,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => defaults,
            Err(error) => {
                return Err(error)
                    .with_context(|| format!("Could not read {}", config_path.display()));
            }
        };
        if config
            .jwt_secret
            .as_ref()
            .is_none_or(|secret| secret.len() < 32)
        {
            bail!(
                "Set jwt_secret to at least 32 bytes in {}",
                config_path.display()
            );
        }
        std::fs::create_dir_all(&config.data_directory)
            .context("Could not create application data directory")?;

        let database_url = format!("sqlite://{}?mode=rwc", config.database_url);
        let database = Database::new(&database_url).await?;

        let mut ret = Self {
            plugin_registry: PluginRegistry::new(),
            database,
            config,
        };

        ret.plugin_registry
            .scan_directory(&ret.config.data_directory);

        Ok(ret)
    }

    /// Run the application.
    pub async fn run(&self) -> Result<()> {
        let secret = self
            .config
            .jwt_secret
            .as_ref()
            .context("JWT secret is missing")?
            .as_bytes()
            .to_vec();
        let state = AuthState::new(
            self.database.connection().clone(),
            self.config.registrations_enabled,
            secret,
        );
        let api = Router::new()
            .route("/health", get(Self::health_check))
            .route("/register", post(auth::register))
            .route("/login", post(auth::login))
            .route("/users/{id}", get(auth::get_user))
            .route(
                "/users/{id}/account",
                axum::routing::put(auth::update_account),
            )
            .route(
                "/users/{id}/display-name",
                axum::routing::put(auth::update_display_name),
            )
            .route(
                "/users/{id}/password",
                axum::routing::put(auth::update_password),
            )
            .route(
                "/users/{id}/profile-picture",
                get(profile_picture::get)
                    .put(profile_picture::upload)
                    .layer(DefaultBodyLimit::max(10 * 1024 * 1024)),
            )
            .with_state(state);

        let origins: Vec<HeaderValue> = self
            .config
            .allowed_origins
            .iter()
            .map(|origin| {
                let uri: Uri = origin.parse().context("Invalid allowed origin")?;
                if !matches!(uri.scheme_str(), Some("http" | "https"))
                    || uri.authority().is_none()
                    || uri
                        .authority()
                        .is_some_and(|authority| authority.as_str().contains('@'))
                    || uri
                        .path_and_query()
                        .is_some_and(|path| path.as_str() != "/")
                    || origin.ends_with('/')
                {
                    bail!("Allowed origins must be HTTP(S) origins without a path: {origin}");
                }
                HeaderValue::from_str(origin).context("Invalid allowed origin")
            })
            .collect::<Result<_>>()?;
        let app = Router::new().nest("/api/v1", api).layer(
            CorsLayer::new()
                .allow_origin(origins)
                .allow_methods([Method::GET, Method::POST, Method::PUT])
                .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE]),
        );

        let listener = tokio::net::TcpListener::bind(&self.config.bind)
            .await
            .unwrap();

        tracing::info!("Listening on http://{}", listener.local_addr().unwrap());
        Ok(axum::serve(listener, app).await?)
    }

    async fn health_check() -> String {
        "OK".to_owned()
    }
}
