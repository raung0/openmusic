use anyhow::{Context, Result};
use diesel::prelude::*;

pub struct Database {
    connection: SqliteConnection,
}

impl Database {
    pub fn new(database_url: &str) -> Result<Self> {
        let connection = SqliteConnection::establish(database_url).context(format!(
            "Failed to establish connection to database at {database_url}"
        ))?;

        Ok(Self { connection })
    }

    pub fn connection(&mut self) -> &mut SqliteConnection {
        &mut self.connection
    }
}
