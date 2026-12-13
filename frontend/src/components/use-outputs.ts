import { useState } from "react";

const initialGroups = [
  ["Firefox (Web)", "Navi (Sendspin)"],
  ["Pixel 8A (Android)"],
  ["Sonos Era 300 (Sonos)"],
];

type Channel = { volume: number; muted: boolean; previous: number };
type Mix = { balance: Record<string, number>; restore: number };
export type Levels = {
  channels: Record<string, Channel>;
  mixes: Record<string, Mix>;
};
export type SetVolume = (devices: string[], value: number | "mute") => void;

export function peakVolume(devices: string[], { channels }: Levels) {
  return Math.max(
    ...devices.map((name) =>
      channels[name].muted ? 0 : channels[name].volume,
    ),
  );
}

function adjustVolume(
  levels: Levels,
  group: string[],
  devices: string[],
  value: number | "mute",
): Levels {
  const channels = { ...levels.channels };
  const mixes = { ...levels.mixes };
  const leader = group[0];
  if (devices.length === 1) {
    const name = devices[0];
    const channel = channels[name];
    const volume =
      value === "mute" ? channel.volume || channel.previous : value;
    const muted = value === "mute" && !channel.muted && channel.volume > 0;
    channels[name] = { volume, muted, previous: volume || channel.previous };
    delete mixes[leader];
    return { channels, mixes };
  }

  const audible = group.filter((name) => !channels[name].muted);
  if (!audible.length) return levels;
  const mix = mixes[leader];
  const balance =
    mix?.balance ??
    Object.fromEntries(audible.map((name) => [name, channels[name].volume]));
  const base = Math.max(...Object.values(balance));
  const restore = mix?.restore ?? (base || 50);
  const target =
    value === "mute" ? (peakVolume(group, levels) ? 0 : restore) : value;
  for (const name of audible) {
    const start = balance[name];
    let volume = start;
    if (target < base) volume = Math.round((start * target) / base);
    if (target > base)
      volume = Math.round(
        start + ((100 - start) * (target - base)) / (100 - base),
      );
    channels[name] = {
      volume,
      muted: false,
      previous: volume || channels[name].previous,
    };
  }
  mixes[leader] = { balance, restore: target || restore };
  return { channels, mixes };
}

export function useOutputs() {
  const [groups, updateGroups] = useState(initialGroups);
  const [active, setActive] = useState(initialGroups[0][0]);
  const [levels, setLevels] = useState<Levels>(() => ({
    channels: Object.fromEntries(
      initialGroups
        .flat()
        .map((name) => [name, { volume: 50, previous: 50, muted: false }]),
    ),
    mixes: {},
  }));
  const devices = groups.find((group) => group.includes(active))!;
  function setGroups(nextGroups: string[][]) {
    setLevels((previous) => {
      const mixes: Levels["mixes"] = {};
      for (const group of nextGroups) {
        const leader = group[0];
        const old = groups.find((other) => other[0] === leader);
        if (
          previous.mixes[leader] &&
          old?.length === group.length &&
          group.every((name) => old.includes(name))
        ) {
          mixes[leader] = previous.mixes[leader];
        }
      }
      return { ...previous, mixes };
    });
    updateGroups(nextGroups);
  }
  const setVolume: SetVolume = (names, value) => {
    const group = groups.find((other) => other.includes(names[0]))!;
    setLevels((previous) => adjustVolume(previous, group, names, value));
  };
  return { devices, groups, setGroups, active, setActive, levels, setVolume };
}
