use plugin::{
    CrossfadeAudioProcessor, CrossfadeContext, CrossfadeState, Processor, Setting, SettingLabels,
};

const FADE_DURATION_SETTING_ID: u64 = 1;

pub struct Crossfade {
    transition_started: bool,
    fade_duration: Setting,
}

impl Processor for Crossfade {
    fn new() -> Self {
        let fade_duration = Setting::new_slider(
            FADE_DURATION_SETTING_ID,
            Some(0.0),
            Some(30.0),
            5.0,
            SettingLabels::new("Crossfade duration", "Time to fade between tracks"),
        );

        Self {
            transition_started: false,
            fade_duration,
        }
    }
}

impl CrossfadeAudioProcessor for Crossfade {
    fn song_change(&mut self, _ctx: &mut CrossfadeContext<'_>) {
        self.transition_started = false;
    }

    fn process(&mut self, ctx: &mut CrossfadeContext<'_>, _output: &mut [f32]) -> CrossfadeState {
        let Some(next) = ctx.next.as_deref_mut() else {
            self.transition_started = false;
            return CrossfadeState::Idle;
        };

        if self.transition_started {
            return CrossfadeState::Transitioning;
        }

        let fade_duration = self.fade_duration.get_float().unwrap_or(5.0).max(0.0);
        if ctx.current.position() < ctx.current.duration() - fade_duration {
            return CrossfadeState::Planned;
        }

        next.set_position(0.0, Some(0.0));
        next.set_volume(0.0, Some(0.0));
        next.set_volume(1.0, Some(fade_duration));
        ctx.current.set_volume(0.0, Some(fade_duration));
        self.transition_started = true;
        CrossfadeState::Transitioning
    }
}

plugin::register_processor!(Crossfade);
