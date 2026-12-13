import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  Spline,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  X,
} from "lucide-react";
import {
  animate,
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionStyle,
} from "motion/react";
import { usePlayerDrag } from "./use-player-drag";
import "./player.css";
import { useMediaQuery } from "usehooks-ts";
import { Lyrics, Queue, Waveform } from "./player-panels";
import { AudioControls } from "./audio-controls";
import { usePlayback } from "./use-playback";
import { useOutputs } from "./use-outputs";

const iconButton =
  "flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-current/10 disabled:opacity-40 [&>svg]:size-[22px]";
const toggleButton = `${iconButton} aria-pressed:bg-neutral-900 aria-pressed:text-white dark:aria-pressed:bg-white dark:aria-pressed:text-neutral-800`;
const modeButton =
  "flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-white/40 text-xs transition-colors hover:bg-black/10 dark:bg-black/20 dark:hover:bg-white/15 aria-pressed:bg-black aria-pressed:text-white aria-pressed:mix-blend-multiply aria-pressed:hover:bg-black dark:aria-pressed:bg-white dark:aria-pressed:text-black dark:aria-pressed:mix-blend-screen dark:aria-pressed:hover:bg-white max-md:size-10 md:px-3";
type Panel = "lyrics" | "queue" | null;

export function PlayerControls({
  fullscreen,
  setFullscreen,
  panelHost,
}: {
  fullscreen: boolean;
  setFullscreen: (open: boolean) => void;
  panelHost: HTMLDivElement | null;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const [sidebar, setSidebar] = useState<Panel>(null);
  const panelProgress = useMotionValue(0);
  const [popover, setPopover] = useState<"volume" | "output" | null>(null);
  const outputs = useOutputs();
  const {
    order,
    track,
    index,
    nextTrack,
    suggestions,
    editQueue,
    reorder,
    reorderSuggestions,
    outputPlayback,
    controlOutput,
    regroup,
    play,
    time,
    position: elapsed,
    setTime,
    playing,
    setPlaying,
    shuffled,
    shuffle,
    autoplay,
    setAutoplay,
    crossfade,
    setCrossfade,
    repeat,
    setRepeat,
  } = usePlayback(
    outputs.groups.map((group) => group[0]),
    outputs.devices[0],
  );
  const [favorites, setFavorites] = useState<number[]>([]);
  const opener = useRef<HTMLButtonElement>(null);
  const mobile = useMediaQuery("(width < 48rem)");
  const compact = useMediaQuery("(width < 64rem)");
  const reduced = useReducedMotion();
  const transition = {
    duration: reduced ? 0 : 0.5,
    ease: [0.32, 0, 0.16, 1] as const,
  };
  const favorite = favorites.includes(track.id);
  const trackFade = {
    initial: { opacity: reduced ? 1 : 0 },
    animate: { opacity: 1 },
    transition: { duration: reduced ? 0 : 0.25, ease: "easeOut" as const },
  };

  function setGroups(groups: string[][]) {
    regroup(outputs.groups, groups);
    outputs.setGroups(groups);
  }

  const visiblePanel = fullscreen ? panel : mobile ? null : sidebar;
  function togglePanel(view: NonNullable<Panel>) {
    const next = visiblePanel === view ? null : view;
    setPopover(null);
    if (fullscreen) open(next);
    else setSidebar(next);
  }

  function open(view: Panel = mobile ? null : sidebar) {
    if (!fullscreen) opener.current?.focus({ preventScroll: true });
    animate(panelProgress, view ? 1 : 0, transition);
    setPopover(null);
    setPanel(view);
    setFullscreen(true);
  }

  function close() {
    setPopover(null);
    if (!mobile) setSidebar(panel);
    setPanel(null);
    setFullscreen(false);
    opener.current?.focus({ preventScroll: true });
  }

  const { bar, progress } = usePlayerDrag(
    mobile,
    fullscreen,
    !!reduced,
    (expanded) => (expanded ? open() : close()),
  );
  useEffect(() => {
    if (fullscreen) return;
    if (progress.get() === 0) panelProgress.jump(0);
    return progress.on("change", (value) => {
      if (value === 0) panelProgress.jump(0);
    });
  }, [fullscreen, progress, panelProgress]);
  const header = useTransform(() => progress.get() * panelProgress.get());
  const fullscreenOpacity = useTransform(progress, [0.25, 1], [0, 1]);
  const position = mobile ? false : "position";
  const layoutDependency = `${fullscreen}:${panel ?? "closed"}`;

  function artwork() {
    return (
      <div
        className={`player-track ${fullscreen ? "shrink-0 md:w-(--art-size)" : "flex min-w-0 items-center gap-3"}`}
      >
        <motion.button
          ref={opener}
          layout={!mobile}
          layoutDependency={layoutDependency}
          onClick={fullscreen ? close : () => open()}
          aria-label={fullscreen ? "Collapse player" : "Open fullscreen player"}
          className="player-cover group/cover relative block aspect-square shrink-0 overflow-hidden"
        >
          <motion.img
            key={track.id}
            {...trackFade}
            src={track.cover}
            alt={`${track.album} album cover`}
            draggable={false}
            className="aspect-square w-full object-cover"
          />
          {!fullscreen && (
            <span className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-black/50 text-white opacity-0 transition-opacity duration-200 group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100 motion-reduce:transition-none md:flex">
              <Maximize2 size={26} aria-hidden />
            </span>
          )}
        </motion.button>
        <motion.div
          layout={position}
          layoutDependency={layoutDependency}
          className={`player-details flex min-w-0 flex-col ${fullscreen ? `w-full md:mt-4 md:px-1 ${panel ? "items-start" : "items-center"}` : "items-start"}`}
        >
          <motion.div
            layout={position}
            layoutDependency={layoutDependency}
            className="flex w-fit max-w-full items-center gap-1.5"
          >
            <motion.span key={track.id} {...trackFade} className="truncate">
              {track.title}
            </motion.span>
            <motion.button
              aria-label="Favorite"
              aria-pressed={favorite}
              whileTap={reduced ? undefined : { scale: 0.8 }}
              animate={{ scale: favorite && !reduced ? [1, 1.25, 1] : 1 }}
              transition={{ duration: reduced ? 0 : 0.28, ease: "easeOut" }}
              onClick={() =>
                setFavorites(
                  favorite
                    ? favorites.filter((id) => id !== track.id)
                    : [...favorites, track.id],
                )
              }
              inert={mobile && !fullscreen}
              style={{ opacity: mobile ? progress : 1 }}
              className="shrink-0"
            >
              <Heart size={16} fill={favorite ? "currentColor" : "none"} />
            </motion.button>
          </motion.div>
          <motion.p
            layout={position}
            layoutDependency={layoutDependency}
            className="w-fit max-w-full truncate opacity-75"
          >
            <motion.span key={track.id} {...trackFade}>
              {track.artist}
            </motion.span>
          </motion.p>
        </motion.div>
      </div>
    );
  }

  function transport() {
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
          layout={position}
          layoutDependency={layoutDependency}
          aria-label="Shuffle"
          aria-pressed={shuffled}
          onClick={shuffle}
          {...extra}
        >
          <Shuffle />
        </motion.button>
        <motion.button
          layout={position}
          layoutDependency={layoutDependency}
          aria-label="Rewind"
          onClick={() => setTime(Math.max(0, time - 10))}
          {...extra}
        >
          <StepBack />
        </motion.button>
        <motion.button
          layout={position}
          layoutDependency={layoutDependency}
          aria-label="Previous track"
          onClick={() => play(order[index - 1] ?? track)}
          {...reveal(mobile)}
        >
          <SkipBack />
        </motion.button>
        <motion.button
          layout={position}
          layoutDependency={layoutDependency}
          aria-label={playing ? "Pause" : "Play"}
          onClick={() =>
            time >= track.duration ? play(track) : setPlaying(!playing)
          }
          className="player-play mx-1 flex size-13 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white transition-colors duration-500 hover:opacity-90 md:mx-3 dark:bg-white dark:text-neutral-800"
        >
          <PlayIcon size={25} fill="currentColor" />
        </motion.button>
        <motion.button
          layout={position}
          layoutDependency={layoutDependency}
          aria-label="Next track"
          disabled={!nextTrack}
          onClick={() => nextTrack && play(nextTrack)}
          className={iconButton}
        >
          <SkipForward />
        </motion.button>
        <motion.button
          layout={position}
          layoutDependency={layoutDependency}
          aria-label="Fast forward"
          onClick={() => setTime(Math.min(track.duration, time + 10))}
          {...extra}
        >
          <StepForward />
        </motion.button>
        <motion.button
          layout={position}
          layoutDependency={layoutDependency}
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

  function tools() {
    const hidden = mobile && !fullscreen;
    return (
      <motion.div
        layout={position}
        layoutDependency={layoutDependency}
        inert={hidden}
        style={{ opacity: mobile ? progress : 1 }}
        className={`player-tools absolute flex w-fit items-center gap-1 md:bottom-7.5 ${fullscreen ? "md:right-7.5" : "md:right-3"}`}
      >
        <AudioControls
          outputs={{ ...outputs, setGroups, outputPlayback, controlOutput }}
          popup={popover}
          setPopup={setPopover}
          buttonClass={iconButton}
        />
        <button
          aria-label="Lyrics"
          aria-pressed={visiblePanel === "lyrics"}
          onClick={() => togglePanel("lyrics")}
          className={toggleButton}
        >
          <Mic2 />
        </button>
        <button
          aria-label="Queue"
          aria-pressed={visiblePanel === "queue"}
          onClick={() => togglePanel("queue")}
          className={toggleButton}
        >
          <ListMusic />
        </button>
      </motion.div>
    );
  }

  function panelContent(view: Panel) {
    return view === "lyrics" ? (
      <Lyrics key={track.title} track={track} time={elapsed} seek={setTime} />
    ) : (
      <Queue
        key={outputs.devices[0]}
        track={track}
        order={order}
        play={play}
        editQueue={editQueue}
        reorder={reorder}
        suggestions={autoplay ? suggestions : []}
        reorderSuggestions={reorderSuggestions}
      />
    );
  }

  const [lastSidebar, setLastSidebar] = useState<Panel>(null);
  if (sidebar && sidebar !== lastSidebar) setLastSidebar(sidebar);
  const sidebarOpen = !fullscreen && !!sidebar;

  return (
    <MotionConfig transition={transition} reducedMotion="user">
      {panelHost &&
        !mobile &&
        createPortal(
          <div
            inert={!sidebarOpen}
            style={{ width: sidebarOpen ? "clamp(20rem,32vw,29rem)" : 0 }}
            className="relative shrink-0 transition-[width] duration-500 ease-[cubic-bezier(0.32,0,0.16,1)] motion-reduce:transition-none"
          >
            {lastSidebar && (
              <aside
                aria-label={lastSidebar === "lyrics" ? "Lyrics" : "Queue"}
                className="@container absolute inset-y-0 left-0 flex w-[clamp(20rem,32vw,29rem)] flex-col bg-white p-4 text-neutral-950 dark:bg-black dark:text-white"
              >
                <header className="mb-2 flex items-center justify-between">
                  <h2 className="text-xl font-medium">
                    {lastSidebar === "lyrics" ? "Lyrics" : "Queue"}
                  </h2>
                  <button
                    className={iconButton}
                    aria-label="Close sidebar"
                    onClick={() => setSidebar(null)}
                  >
                    <X />
                  </button>
                </header>
                <div className="min-h-0 flex-1">
                  {panelContent(lastSidebar)}
                </div>
              </aside>
            )}
          </div>,
          panelHost,
        )}
      <div ref={bar} className="relative h-(--bar-height) shrink-0">
        <motion.div
          style={
            {
              "--progress": progress,
              "--panel-position": header,
            } as MotionStyle
          }
          role={fullscreen ? "dialog" : "region"}
          aria-modal={fullscreen || undefined}
          aria-label="Now playing"
          className={`player absolute inset-x-0 bottom-0 z-30 transition-colors duration-500 motion-reduce:transition-none ${
            fullscreen
              ? "flex h-dvh flex-col px-(--player-inset) text-neutral-950 md:pb-(--tools-space) dark:text-white"
              : "flex h-(--bar-height) touch-pan-x items-center gap-3 px-3 text-neutral-950 md:grid md:grid-cols-[1fr_auto_1fr] dark:text-white"
          }`}
          onClick={(event) => {
            if (!mobile || fullscreen) return;
            if (
              event.target instanceof Element &&
              event.target.closest("button, input")
            )
              return;
            open();
          }}
          onKeyDown={(event) => {
            if (
              fullscreen &&
              event.key === "Escape" &&
              !event.defaultPrevented &&
              event.currentTarget.contains(event.target as Node)
            )
              close();
          }}
        >
          <div
            className={`player-backdrop pointer-events-none absolute inset-x-0 bottom-0 -z-10 overflow-hidden bg-neutral-800 transition-[height] duration-500 ease-[cubic-bezier(0.32,0,0.16,1)] motion-reduce:transition-none ${
              fullscreen ? "md:h-dvh" : "md:h-(--bar-height)"
            }`}
          >
            <motion.div
              key={track.id}
              {...trackFade}
              className="absolute -inset-12 bg-cover bg-center blur-xl"
              style={{ backgroundImage: `url("${track.cover}")` }}
            />
            <div className="absolute inset-0 bg-white/60 dark:bg-black/65" />
          </div>
          <motion.button
            layout={position}
            layoutDependency={layoutDependency}
            inert={!fullscreen}
            style={{ opacity: fullscreenOpacity }}
            aria-label="Close fullscreen player"
            onClick={close}
            className={`${iconButton} player-close absolute top-2 left-3 z-10`}
          >
            <ChevronDown />
          </motion.button>
          <motion.div
            layout={position}
            layoutDependency={layoutDependency}
            inert={!fullscreen}
            style={{ opacity: fullscreenOpacity }}
            className="player-modes absolute top-2 right-3 z-10 flex h-10 items-center gap-2"
          >
            <button
              className={modeButton}
              title="Autoplay"
              aria-pressed={autoplay}
              onClick={() => setAutoplay(!autoplay)}
            >
              <Disc3 size={18} />
              <span className="max-md:sr-only">Autoplay</span>
            </button>
            <button
              className={modeButton}
              title="Crossfade"
              aria-pressed={crossfade}
              onClick={() => setCrossfade(!crossfade)}
            >
              <Spline size={18} />
              <span className="max-md:sr-only">Crossfade</span>
            </button>
          </motion.div>
          <div
            className={`player-content ${fullscreen ? "flex min-h-0 flex-1 items-center justify-center pt-10 md:pt-0" : "min-w-0"}`}
          >
            {artwork()}
            <AnimatePresence mode="popLayout">
              {fullscreen && panel && (
                <motion.div
                  key={panel}
                  data-scroll-panel
                  className="@container flex h-[94%] w-full items-center md:mt-8 md:ml-[6vw] md:h-[calc(100%-5rem)] md:w-[49vw]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {panelContent(panel)}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <motion.div
            layout={!mobile}
            layoutDependency={layoutDependency}
            inert={mobile && !fullscreen}
            style={{ opacity: mobile ? fullscreenOpacity : 1 }}
            className={`player-waveform ${fullscreen ? "" : "absolute inset-x-(--player-inset) bottom-0"}`}
          >
            <Waveform
              track={track}
              time={elapsed}
              seek={setTime}
              playing={playing && (!mobile || fullscreen)}
              layoutDependency={layoutDependency}
            />
          </motion.div>
          {transport()}
          {tools()}
        </motion.div>
      </div>
    </MotionConfig>
  );
}
