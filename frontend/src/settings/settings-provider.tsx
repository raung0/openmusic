import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import {
  defaultSettings,
  SettingsContext,
  type AppSettings,
} from "./settings-context";

const storageKey = "openmusic:settings";

function parseSettings(value: string | null): AppSettings {
  if (!value) return defaultSettings;
  try {
    const stored: unknown = JSON.parse(value);
    if (stored && typeof stored === "object" && "reduceMotion" in stored) {
      return {
        ...defaultSettings,
        reduceMotion:
          typeof stored.reduceMotion === "boolean"
            ? stored.reduceMotion
            : false,
      };
    }
  } catch {}
  return defaultSettings;
}

function readSettings(): AppSettings {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored !== null) return parseSettings(stored);
    return {
      ...defaultSettings,
      reduceMotion: localStorage.getItem("openmusic:reduce-motion") === "true",
    };
  } catch {
    return defaultSettings;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(readSettings);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle(
      "reduce-motion",
      settings.reduceMotion,
    );
  }, [settings.reduceMotion]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (
        event.storageArea === localStorage &&
        (event.key === storageKey || event.key === null)
      ) {
        setSettings(parseSettings(event.newValue));
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const updateSettings = (changes: Partial<AppSettings>) => {
    setSettings((current) => ({ ...current, ...changes }));
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      <MotionConfig reducedMotion={settings.reduceMotion ? "always" : "user"}>
        {children}
      </MotionConfig>
    </SettingsContext.Provider>
  );
}
