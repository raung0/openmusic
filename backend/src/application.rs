use std::path::PathBuf;

use anyhow::{Context, Result};
use axum::{Router, routing::get};
use sea_orm_migration::MigratorTrait;
use serde::Deserialize;

use crate::{database::Database, migration::Migrator, plugin::PluginRegistry};

#[derive(Deserialize)]
struct ApplicationConfig {
    pub bind: String,
    pub data_directory: PathBuf,
    pub database_url: String,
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
        let config = ApplicationConfig::default();
        std::fs::create_dir_all(&config.data_directory)
            .context("Could not create application data directory")?;

        let database_url = format!("sqlite://{}?mode=rwc", config.database_url);
        let database = Database::new(&database_url).await?;
        Migrator::up(database.connection(), None).await?;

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
        let api = Router::new().route("/health", get(Self::health_check));

        let app = Router::new().nest("/api/v1", api);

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
