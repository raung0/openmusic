use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    pub fn request_data(data: &str) -> String;
    pub fn current_track_id() -> u64;
    pub fn next_track_id() -> u64;
    pub fn track_duration(id: u64) -> f64;
    pub fn track_position(id: u64) -> f64;
    pub fn track_sample_rate(id: u64) -> u64;
    pub fn track_read(id: u64, output: &mut [f32]) -> usize;
    pub fn track_set_position(id: u64, position: f64, transition_duration: f64) -> f64;
    pub fn track_set_speed(id: u64, speed: f32, transition_duration: f64) -> f64;
    pub fn track_set_volume(id: u64, volume: f32, transition_duration: f64) -> f64;
    pub fn transition_complete() -> f64;

    pub fn setting_register(id: u64, options: &str) -> bool;
    /// Used to know if all settings have been registered for the server to know which it can remove
    /// safely.
    pub fn setting_register_done() -> bool;
    pub fn setting_get(id: u64, ty: *mut u8) -> u64;
}
