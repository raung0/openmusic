use diesel::prelude::*;

#[derive(HasQuery)]
#[diesel(table_name = crate::schema::plugin_settings)]
pub struct PluginSettings {
    pub id: i32,
    pub plugin_id: i32,
    pub setting_id: i32,
    pub value: String,
}
