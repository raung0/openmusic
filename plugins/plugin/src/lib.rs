use serde::Serialize;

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
    pub transition_complete: bool,
}

pub enum CrossfadeState {
    Idle,
    Planned,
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

#[macro_export]
macro_rules! register_processor {
    ($name:ident) => {
        pub fn processor_start() {
            let proc = $name::new();
        }
    };
}
