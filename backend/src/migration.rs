use sea_orm_migration::prelude::*;
use sea_orm_migration::schema::*;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![Box::new(CreatePluginSettings)]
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
