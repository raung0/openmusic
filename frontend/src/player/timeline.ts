import type { Track } from "./player-data";
export type Timeline = {
  track: Track;
  time: number;
  seek: (time: number) => void;
};

export function timestamp(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
