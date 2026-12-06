use plugin::{
    CrossfadeAudioProcessor, CrossfadeContext, CrossfadeState, Processor, Setting, SettingLabels,
    Track,
};
use serde::Deserialize;

const TARGET_LUFS_SETTING_ID: u64 = 1;
const MAX_GAIN_SETTING_ID: u64 = 2;

#[derive(Deserialize)]
struct LoudnessResponse {
    integrated_lufs: f32,
}

pub struct LufsNormalizer {
    target_lufs: Setting,
    max_gain: Setting,
}

impl Processor for LufsNormalizer {
    fn new() -> Self {
        let target_lufs = Setting::new_slider(
            TARGET_LUFS_SETTING_ID,
            Some(-30.0),
            Some(0.0),
            -14.0,
            SettingLabels::new("Target loudness", "Desired integrated loudness in LUFS"),
        );

        let max_gain = Setting::new_slider(
            MAX_GAIN_SETTING_ID,
            Some(1.0),
            Some(8.0),
            4.0,
            SettingLabels::new("Maximum gain", "Maximum linear gain applied to a track"),
        );

        Self {
            target_lufs,
            max_gain,
        }
    }
}

impl LufsNormalizer {
    fn normalize_track(&self, track: &Track) {
        let Some(measured_lufs) = plugin::request_info::<_, LoudnessResponse>(
            "track_lufs",
            serde_json::json!({ "track_id": track.id() }),
        )
        .map(|response| response.integrated_lufs) else {
            return;
        };

        if !measured_lufs.is_finite() {
            return;
        }

        let target_lufs = self.target_lufs.get_float().unwrap_or(-14.0) as f32;
        let max_gain = self.max_gain.get_float().unwrap_or(4.0).max(0.0) as f32;
        let gain = 10.0_f32.powf((target_lufs - measured_lufs) / 20.0);
        track.set_volume(gain.clamp(0.0, max_gain), Some(0.0));
    }
}

impl CrossfadeAudioProcessor for LufsNormalizer {
    fn song_change(&mut self, ctx: &mut CrossfadeContext<'_>) {
        self.normalize_track(ctx.current);
        if let Some(next) = ctx.next.as_deref() {
            self.normalize_track(next);
        }
    }

    fn process(&mut self, _ctx: &mut CrossfadeContext<'_>, _output: &mut [f32]) -> CrossfadeState {
        CrossfadeState::Idle
    }
}

plugin::register_processor!(LufsNormalizer);
