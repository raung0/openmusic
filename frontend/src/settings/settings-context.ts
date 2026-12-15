import { createContext, useContext } from "react";

export type AppSettings = {
  reduceMotion: boolean;
};

export const defaultSettings: AppSettings = { reduceMotion: false };

export const SettingsContext = createContext<{
  settings: AppSettings;
  updateSettings: (changes: Partial<AppSettings>) => void;
} | null>(null);

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context)
    throw new Error("useSettings must be used within SettingsProvider");
  return context;
}
