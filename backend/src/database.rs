use anyhow::{Context, Result};
use sea_orm::{Database as SeaDatabase, DatabaseConnection};

pub struct Database {
    connection: DatabaseConnection,
}

impl Database {
    pub async fn new(database_url: &str) -> Result<Self> {
        let connection = SeaDatabase::connect(database_url).await.context(format!(
            "Failed to establish connection to database at {database_url}"
        ))?;

        Ok(Self { connection })
    }

    pub fn connection(&self) -> &DatabaseConnection {
        &self.connection
    }
}
