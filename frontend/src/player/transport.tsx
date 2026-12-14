import {
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
} from "lucide-react";
import { motion, type MotionValue } from "motion/react";
import { useMediaQuery } from "usehooks-ts";
import { iconButton } from "./button-styles";
import type { usePlayback } from "./use-playback";

type Props = {
  playback: ReturnType<typeof usePlayback>;
  fullscreen: boolean;
  mobile: boolean;
  progress: MotionValue<number>;
  layoutDependency: string;
};

export function Transport({
  playback,
  fullscreen,
  mobile,
  progress,
  layoutDependency,
}: Props) {
  const {
    order,
    track,
    index,
    nextTrack,
    play,
    time,
    setTime,
    playing,
    setPlaying,
    shuffled,
    shuffle,
    repeat,
    setRepeat,
  } = playback;
  const layout = {
    layout: mobile ? false : "position",
    layoutDependency,
  } as const;
  const compact = useMediaQuery("(width < 64rem)");
  function reveal(hide: boolean) {
    const hidden = hide && !fullscreen;
    return {
      inert: hidden,
      style: mobile ? { opacity: progress } : undefined,
      animate: mobile
        ? undefined
        : { opacity: hidden ? 0 : 1, scale: hidden ? 0.6 : 1 },
      className: `${iconButton} ${hidden && !mobile ? "absolute" : ""} aria-pressed:bg-current/20`,
    };
  }
  const extra = reveal(compact);
  const PlayIcon = playing ? Pause : Play;
  return (
    <div
      className={`player-transport relative flex items-center justify-center md:gap-1 ${fullscreen ? "md:mt-3" : "ml-auto md:ml-0"}`}
      aria-label="Playback controls"
    >
      <motion.button
        {...layout}
        aria-label="Shuffle"
        aria-pressed={shuffled}
        onClick={shuffle}
        {...extra}
      >
        <Shuffle />
      </motion.button>
      <motion.button
        {...layout}
        aria-label="Rewind"
        onClick={() => setTime(Math.max(0, time - 10))}
        {...extra}
      >
        <StepBack />
      </motion.button>
      <motion.button
        {...layout}
        aria-label="Previous track"
        onClick={() => play(order[index - 1] ?? track)}
        {...reveal(mobile)}
      >
        <SkipBack />
      </motion.button>
      <motion.button
        {...layout}
        aria-label={playing ? "Pause" : "Play"}
        onClick={() =>
          time >= track.duration ? play(track) : setPlaying(!playing)
        }
        className="player-play mx-1 flex size-13 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white transition-colors duration-500 hover:opacity-90 md:mx-3 dark:bg-white dark:text-neutral-800"
      >
        <PlayIcon size={25} fill="currentColor" />
      </motion.button>
      <motion.button
        {...layout}
        aria-label="Next track"
        disabled={!nextTrack}
        onClick={() => nextTrack && play(nextTrack)}
        className={iconButton}
      >
        <SkipForward />
      </motion.button>
      <motion.button
        {...layout}
        aria-label="Fast forward"
        onClick={() => setTime(Math.min(track.duration, time + 10))}
        {...extra}
      >
        <StepForward />
      </motion.button>
      <motion.button
        {...layout}
        aria-label="Repeat track"
        aria-pressed={repeat}
        onClick={() => setRepeat(!repeat)}
        {...extra}
      >
        <Repeat />
      </motion.button>
    </div>
  );
}
