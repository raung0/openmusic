use anyhow::Result;
use tracing_subscriber::{EnvFilter, layer::SubscriberExt as _, util::SubscriberInitExt as _};

use crate::application::Application;

mod application;
mod auth;
mod database;
mod plugin;
mod profile_picture;
mod traits;
mod types;

mod migration;
mod models;

#[tokio::main]
async fn main() -> Result<()> {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));

    tracing_subscriber::registry()
        .with(filter)
        .with(tracing_subscriber::fmt::layer())
        .init();

    let app = Application::new().await?;
    app.run().await
}
