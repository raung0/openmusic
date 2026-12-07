use std::path::PathBuf;

use anyhow::{Context, Result};
use axum::{Router, routing::get};
use serde::Deserialize;

use crate::plugin::PluginRegistry;

#[derive(Deserialize)]
struct ApplicationConfig {
    pub bind: String,
    pub data_directory: PathBuf,
}

impl Default for ApplicationConfig {
    fn default() -> Self {
        Self {
            bind: "127.0.0.1:8090".to_owned(),
            data_directory: dirs::data_local_dir().unwrap().join("openmusicd"),
        }
    }
}

pub struct Application {
    config: ApplicationConfig,
    plugin_registry: PluginRegistry,
}

impl Application {
    pub fn new() -> Result<Self> {
        let mut ret = Self {
            config: Default::default(),
            plugin_registry: PluginRegistry::new(),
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
