use std::time::Duration;

pub enum Lyrics {
    Plain(String),
    Synced(Vec<(Duration, String)>),
}

pub struct LyricsID(u64);

pub enum SongFingerprint<'a> {
    /// Identify by internal ID scheme.
    Internal(&'a str),
    /// Identify using common traits
    Imprecise {
        title: &'a str,
        artist: &'a str,
        album: &'a str,
        duration: Duration,
    },
}
