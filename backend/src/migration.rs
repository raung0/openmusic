use sea_orm_migration::prelude::*;
use sea_orm_migration::schema::*;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(CreatePluginSettings),
            Box::new(CreateUsers),
            Box::new(AddProfilePicture),
            Box::new(AddTokenVersion),
        ]
    }
}

struct AddTokenVersion;

impl MigrationName for AddTokenVersion {
    fn name(&self) -> &str {
        "migration_add_token_version"
    }
}

#[async_trait::async_trait]
impl MigrationTrait for AddTokenVersion {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared(
                "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0",
            )
            .await?;
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared("ALTER TABLE users DROP COLUMN token_version")
            .await?;
        Ok(())
    }
}

struct AddProfilePicture;

impl MigrationName for AddProfilePicture {
    fn name(&self) -> &str {
        "migration_add_profile_picture"
    }
}

#[async_trait::async_trait]
impl MigrationTrait for AddProfilePicture {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared("ALTER TABLE users ADD COLUMN profile_picture BLOB")
            .await?;
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared("ALTER TABLE users DROP COLUMN profile_picture")
            .await?;
        Ok(())
    }
}

struct CreateUsers;

impl MigrationName for CreateUsers {
    fn name(&self) -> &str {
        "migration_create_users"
    }
}

#[async_trait::async_trait]
impl MigrationTrait for CreateUsers {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared(
                "CREATE TABLE users (\
                id INTEGER PRIMARY KEY AUTOINCREMENT, \
                username TEXT NOT NULL UNIQUE, \
                password_hash TEXT NOT NULL, \
                display_name TEXT NOT NULL, \
                account_type TEXT NOT NULL CHECK (account_type IN ('Admin', 'User', 'Guest'))\
            )",
            )
            .await?;
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared("DROP TABLE users")
            .await?;
        Ok(())
    }
}

#[derive(DeriveMigrationName)]
struct CreatePluginSettings;

#[async_trait::async_trait]
impl MigrationTrait for CreatePluginSettings {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(PluginSettings::Table)
                    .if_not_exists()
                    .col(pk_auto(PluginSettings::Id))
                    .col(integer(PluginSettings::PluginId))
                    .col(integer(PluginSettings::SettingId))
                    .col(text(PluginSettings::Value))
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(PluginSettings::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum PluginSettings {
    Table,
    Id,
    PluginId,
    SettingId,
    Value,
}
