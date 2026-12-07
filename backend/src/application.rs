use std::path::PathBuf;

use anyhow::{Context, Result};
use axum::{Router, routing::get};
use serde::Deserialize;

use crate::{database::Database, plugin::PluginRegistry};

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
    pub fn new() -> Result<Self> {
        let config = Config::default();
        let mut ret = Self {
            config,
            plugin_registry: PluginRegistry::new(),
            database: Database::new(config.database_url),
        };

        std::fs::create_dir_all(&ret.config.data_directory)
            .context("Could not create application data directory")?;

        ret.plugin_registry
            .scan_directory(&ret.config.data_directory);

        Ok(ret)
    }

    /// Run the application.
    pub async fn run(&self) -> Result<()> {
        let app = Router::new().route("/", get(Application::root));

        let listener = tokio::net::TcpListener::bind(&self.config.bind)
            .await
            .unwrap();

        tracing::debug!("Listening on http://{}", listener.local_addr().unwrap());
        Ok(axum::serve(listener, app).await?)
    }

    async fn root() -> &'static str {
        "Hello, World!"
    }
}
