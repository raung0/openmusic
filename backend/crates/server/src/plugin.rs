use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::Path;

use anyhow::{Context, Result};
use getset::Getters;
use serde::Deserialize;

type PluginID = u64;

#[derive(Hash, Clone, Getters, Deserialize)]
pub struct PluginManifest {
    #[getset(get)]
    name: String,
    #[getset(get)]
    author: String,
    #[getset(get)]
    version: String,
}

impl PluginManifest {
    pub fn from_str(s: &str) -> Result<Self> {
        Ok(toml::from_str::<Self>(s)?)
    }

    pub fn from_file(path: &Path) -> Result<Self> {
        Self::from_str(&std::fs::read_to_string(path).context("Could not read string from file")?)
    }

    pub fn get_id(&self) -> PluginID {
        let mut hasher = DefaultHasher::new();
        self.hash(&mut hasher);
        hasher.finish()
    }
}

pub struct LoadedPlugin {}

pub struct PluginRegistry {
    available_plugins: HashMap<PluginID, PluginManifest>,
    loaded_plugins: HashMap<PluginID, LoadedPlugin>,
}

impl PluginRegistry {
    pub fn new() -> Self {
        Self {
            available_plugins: HashMap::new(),
            loaded_plugins: HashMap::new(),
        }
    }

    /// Scan directory for new plugins. This removes available plugins and may unload plugins that
    /// are no longer present.
    pub fn scan_directory(&mut self, path: &Path) {
        for entry in std::fs::read_dir(path).unwrap() {
            let entry = entry.unwrap();
            let path = entry.path();

            // Discover available plugins in directory
            let mut new_available: HashMap<PluginID, PluginManifest> = HashMap::new();
            if path.is_dir() {
                let manifest_path = path.join("manifest.toml");
                let wasm_path = path.join("main.wasm");
                if manifest_path.exists() && wasm_path.exists() {
                    match PluginManifest::from_file(&manifest_path) {
                        Ok(manifest) => {
                            let id = manifest.get_id();
                            new_available.insert(id, manifest);
                        }
                        Err(e) => {
                            eprintln!(
                                "Failed to load plugin manifest from {}: {}",
                                manifest_path.display(),
                                e
                            );
                        }
                    }
                }
            }

            // Before replacing, unload every loaded plugin no longer present:
            let to_unload: Vec<PluginID> = self
                .loaded_plugins
                .keys()
                .filter(|id| !new_available.contains_key(id))
                .cloned()
                .collect();

            for id in to_unload {
                self.loaded_plugins.remove(&id);
            }
        }
    }
}
