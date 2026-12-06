use serde::Serialize;

pub use impls;
pub use wasm_bindgen;

pub const CAPABILITY_AUDIO_PROCESSOR: u32 = 1 << 0;
pub const CAPABILITY_CROSSFADE_AUDIO_PROCESSOR: u32 = 1 << 1;

#[derive(Serialize)]
pub enum SettingControl {
    Numeric {
        min: Option<f64>,
        max: Option<f64>,
        unit: Option<String>,
        default: f64,
    },
    Slider {
        min: Option<f64>,
        max: Option<f64>,
        default: f64,
    },
}

#[derive(Serialize)]
pub enum SettingValue {
    Float(f64),
    Int(i64),
}

#[derive(Serialize)]
pub struct SettingLabels {
    name: String,
    description: String,
}

#[derive(Serialize)]
pub struct Setting {
    id: u64,
    control: SettingControl,
    labels: SettingLabels,
}

fn get_setting_value(id: u64) -> SettingValue {
    let mut ty: u8 = 0;
    let value_raw = plugin_sys::setting_get(id, &mut ty);
    match ty {
        0 => SettingValue::Float(f64::from_bits(value_raw)),
        1 => SettingValue::Int(value_raw.cast_signed()),
        _ => unreachable!("Invalid setting type from server. Is server newer?"),
    }
}

impl Setting {
    pub fn new_numeric(
        id: u64,
        min: Option<f64>,
        max: Option<f64>,
        unit: Option<String>,
        default: f64,
        labels: SettingLabels,
    ) -> Self {
        let setting = Self {
            id,
            control: SettingControl::Numeric {
                min,
                max,
                unit,
                default,
            },
            labels,
        };
        setting.register();
        setting
    }

    pub fn new_slider(
        id: u64,
        min: Option<f64>,
        max: Option<f64>,
        default: f64,
        labels: SettingLabels,
    ) -> Self {
        let setting = Self {
            id,
            control: SettingControl::Slider { min, max, default },
            labels,
        };
        setting.register();
        setting
    }

    pub fn get_float(&self) -> Option<f64> {
        match get_setting_value(self.id) {
            SettingValue::Float(v) => Some(v),
            _ => None,
        }
    }

    pub fn get_int(&self) -> Option<i64> {
        match get_setting_value(self.id) {
            SettingValue::Int(v) => Some(v),
            _ => None,
        }
    }

    fn register(&self) -> bool {
        #[derive(Serialize)]
        struct Options<'a> {
            labels: &'a SettingLabels,
            control: &'a SettingControl,
        }

        let Ok(options) = serde_json::to_string(&Options {
            labels: &self.labels,
            control: &self.control,
        }) else {
            return false;
        };

        plugin_sys::setting_register(self.id, &options)
    }
}

impl SettingLabels {
    pub fn new(name: impl Into<String>, description: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            description: description.into(),
        }
    }
}

pub struct Track {
    id: u64,
    duration: f64,
}

impl Track {
    pub fn current() -> Self {
        let id = plugin_sys::current_track_id();
        let duration = plugin_sys::track_duration(id);
        Self { id, duration }
    }

    pub fn next() -> Option<Self> {
        let id = plugin_sys::next_track_id();
        if id == u64::MAX {
            None
        } else {
            Some(Self {
                id,
                duration: plugin_sys::track_duration(id),
            })
        }
    }

    pub fn duration(&self) -> f64 {
        self.duration
    }

    pub fn id(&self) -> u64 {
        self.id
    }

    pub fn position(&self) -> f64 {
        plugin_sys::track_position(self.id)
    }

    pub fn sample_rate(&self) -> u64 {
        plugin_sys::track_sample_rate(self.id)
    }

    pub fn read(&self, output: &mut [f32]) -> usize {
        plugin_sys::track_read(self.id, output)
    }

    pub fn set_speed(&mut self, speed: f32, transition_duration: Option<f64>) -> f64 {
        plugin_sys::track_set_speed(self.id, speed, transition_duration.unwrap_or(0.0))
    }

    pub fn set_volume(&self, volume: f32, transition_duration: Option<f64>) -> f64 {
        plugin_sys::track_set_volume(self.id, volume, transition_duration.unwrap_or(0.0))
    }

    pub fn set_position(&self, position: f64, transition_duration: Option<f64>) -> f64 {
        plugin_sys::track_set_position(self.id, position, transition_duration.unwrap_or(0.0))
    }
}

pub trait Processor {
    fn new() -> Self;
}

pub trait AudioProcessor {
    /// Process an audio frame.
    fn process(&mut self, frame: &mut [f32]);
}

pub struct CrossfadeContext<'a> {
    pub current: &'a mut Track,
    pub next: Option<&'a mut Track>,
}

impl<'a> CrossfadeContext<'a> {
    pub fn notify_complete() {
        plugin_sys::transition_complete();
    }
}

pub enum CrossfadeState {
    /// No transition is happening or is going to happen.
    Idle,
    /// A transition is going to happen. Modifying the next song might require re-planning.
    Planned,
    /// Currently transitioning between songs. Player controls should be disabled.
    Transitioning,
}

pub trait CrossfadeAudioProcessor {
    /// A song has changed (current or next). New crossfade context, you may plan here how to
    /// crossfade with the next song.
    fn song_change(&mut self, _ctx: &mut CrossfadeContext<'_>) {}

    /// Process the actual crossfade.
    fn process(&mut self, ctx: &mut CrossfadeContext<'_>, output: &mut [f32]) -> CrossfadeState;
}

/// Used to request information from the server.
pub fn request_info<T, I>(request: &str, request_data: T) -> Option<I>
where
    T: serde::Serialize,
    I: for<'a> serde::Deserialize<'a>,
{
    #[derive(Serialize)]
    struct Request<'a, T> {
        id: &'a str,
        data: T,
    }

    let req = Request {
        id: request,
        data: request_data,
    };

    let ret = plugin_sys::request_data(&serde_json::to_string(&req).ok()?);
    serde_json::from_str(&ret).ok()
}

pub fn register_done() {
    plugin_sys::setting_register_done();
}

#[macro_export]
macro_rules! register_processor {
    ($name:ident) => {
        std::thread_local! {
            static PROCESSOR: std::cell::RefCell<Option<$name>> = const { std::cell::RefCell::new(None) };
        }

        #[$crate::wasm_bindgen::prelude::wasm_bindgen]
        pub fn processor_start() {
            PROCESSOR.with(|processor| {
                *processor.borrow_mut() = Some($name::new());
            });
            $crate::register_done();
        }

        #[$crate::wasm_bindgen::prelude::wasm_bindgen]
        pub fn processor_capabilities() -> u32 {
            (($crate::impls::impls!($name: $crate::AudioProcessor) as u32)
                * $crate::CAPABILITY_AUDIO_PROCESSOR)
                | (($crate::impls::impls!($name: $crate::CrossfadeAudioProcessor) as u32)
                    * $crate::CAPABILITY_CROSSFADE_AUDIO_PROCESSOR)
        }
    };
}
