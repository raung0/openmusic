// @generated automatically by Diesel CLI.

diesel::table! {
    plugin_settings (id) {
        id -> Integer,
        plugin_id -> Integer,
        setting_id -> Integer,
        value -> Text,
    }
}
