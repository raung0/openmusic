use crate::types::{Lyrics, LyricsID, SongFingerprint};

pub trait Plugin {}

pub trait LyricsProvider {
    fn lookup(fingerprint: &SongFingerprint) -> LyricsID;
    fn resolve(id: LyricsID) -> Lyrics;
}

pub trait MetadataProvider {}

pub trait MusicProvider {}
