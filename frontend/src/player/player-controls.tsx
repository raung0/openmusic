import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "@/components/reduced-motion";
import {
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  Spline,
  X,
} from "lucide-react";
import {
  animate,
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useTransform,
  type MotionStyle,
} from "motion/react";
import { usePlayerDrag } from "./use-player-drag";
import "./player.css";
import { useMediaQuery } from "usehooks-ts";
import { Lyrics } from "./lyrics";
import { Queue } from "./queue";
import { QueueMenu } from "./queue-menu";
import { Waveform } from "./waveform";
import { AudioControls } from "./audio-controls";
import { usePlayback } from "./use-playback";
import { useOutputs } from "./use-outputs";

import { iconButton } from "./button-styles";
import { ModeButton } from "./mode-button";
import { Transport } from "./transport";
const toggleButton = `${iconButton} aria-pressed:bg-neutral-900 aria-pressed:text-white dark:aria-pressed:bg-white dark:aria-pressed:text-neutral-800`;

type Panel = "lyrics" | "queue" | null;

// Keep the moving text inside its own clip; the heart and the rest of the
// player layout never participate in the translation.
function PlayerMarquee({ text, enabled }: { text: string; enabled: boolean }) {
  const viewport = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const clip = viewport.current;
    const content = label.current;
    if (!enabled || !clip || !content) return;

    let animation: Animation | undefined;
    let maskAnimation: Animation | undefined;
    let lastWidth = -1;
    let lastTextWidth = -1;
    const measure = () => {
      const width = clip.clientWidth;
      const textWidth = content.scrollWidth;
      if (width === lastWidth && textWidth === lastTextWidth) return;
      lastWidth = width;
      lastTextWidth = textWidth;
      animation?.cancel();
      maskAnimation?.cancel();
      animation = undefined;
      maskAnimation = undefined;
      const distance = textWidth - width;
      if (width === 0 || distance <= 1) {
        delete content.dataset.scrolling;
        delete clip.dataset.scrolling;
        clip.style.removeProperty("--player-marquee-fade");
        return;
      }

      content.dataset.scrolling = "";
      clip.dataset.scrolling = "";
      const fade = Math.min(16, width / 4, distance / 2);
      clip.style.setProperty("--player-marquee-fade", `${fade}px`);
      const startPause = 2000;
      const endPause = 1000;
      const travel = Math.max(400, (distance / 32) * 1000);
      const duration = startPause + travel * 2 + endPause;
      const end = `translateX(${-distance}px)`;
      animation = content.animate(
        [
          { transform: "translateX(0)", offset: 0 },
          { transform: "translateX(0)", offset: startPause / duration },
          { transform: end, offset: (startPause + travel) / duration },
          {
            transform: end,
            offset: (startPause + travel + endPause) / duration,
          },
          { transform: "translateX(0)", offset: 1 },
        ],
        { duration, iterations: Infinity, easing: "linear" },
      );

      // A single mask covers the clip, including the artist's translucent
      // text. Extend it beyond the edge that has no hidden content.
      const extended = `calc(100% + ${fade}px) 100%`;
      const full = "100% 100%";
      const startMask = { maskSize: extended, maskPosition: `${-fade}px 0px` };
      const middleMask = { maskSize: full, maskPosition: "0px 0px" };
      const endMask = { maskSize: extended, maskPosition: "0px 0px" };
      const edgeTravel = (fade / distance) * travel;
      const outwardEnd = startPause + travel;
      const returnStart = outwardEnd + endPause;
      maskAnimation = clip.animate(
        [
          { ...startMask, offset: 0 },
          { ...startMask, offset: startPause / duration },
          { ...middleMask, offset: (startPause + edgeTravel) / duration },
          { ...middleMask, offset: (outwardEnd - edgeTravel) / duration },
          { ...endMask, offset: outwardEnd / duration },
          { ...endMask, offset: returnStart / duration },
          { ...middleMask, offset: (returnStart + edgeTravel) / duration },
          { ...middleMask, offset: (duration - edgeTravel) / duration },
          { ...startMask, offset: 1 },
        ],
        { duration, iterations: Infinity, easing: "linear" },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(clip);
    observer.observe(content);
    // A font swap can change the text's scroll width without changing the clip.
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
      animation?.cancel();
      maskAnimation?.cancel();
      delete content.dataset.scrolling;
      delete clip.dataset.scrolling;
      clip.style.removeProperty("--player-marquee-fade");
    };
  }, [text, enabled]);

  if (!enabled) return text;
  return (
    <span ref={viewport} className="player-marquee">
      <span ref={label} className="player-marquee-text">
        {text}
      </span>
    </span>
  );
}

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

  const playback = usePlayback(
    outputs.groups.map((group) => group[0]),
    outputs.devices[0],
  );

  const {
    order,
    track,

    suggestions,
    editQueue,
    reorder,
    reorderQueue,
    reorderSuggestions,
    clearSection,
    outputPlayback,
    controlOutput,
    regroup,
    play,

    position: elapsed,
    setTime,
    playing,

    autoplay,
    setAutoplay,
    crossfade,
    setCrossfade,
  } = playback;
  const [favorites, setFavorites] = useState<number[]>([]);
  const opener = useRef<HTMLButtonElement>(null);
  const mobile = useMediaQuery("(width < 48rem)");

  const reduced = useReducedMotion();
  const transition = {
    duration: reduced ? 0 : 0.5,
    ease: [0.32, 0, 0.16, 1] as const,
  };
  const favorite = favorites.includes(track.id);
  const marquee = (!mobile || fullscreen) && !reduced;
  const trackFade = {
    initial: { opacity: reduced ? 1 : 0 },
    animate: { opacity: 1 },
    transition: { duration: reduced ? 0 : 0.5, ease: "easeOut" as const },
  };

  function setGroups(groups: string[][]) {
    regroup(outputs.groups, groups);
    outputs.setGroups(groups);
  }

  const visiblePanel = fullscreen ? panel : mobile ? null : sidebar;
  const mobilePanelOpen = mobile && fullscreen && panel !== null;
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
  const coverHoverOpacity = useTransform(progress, [0, 0.001], [1, 0]);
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
          disabled={fullscreen && !mobilePanelOpen}
          onClick={mobilePanelOpen ? () => open(null) : () => open()}
          aria-label={
            mobilePanelOpen
              ? panel === "queue"
                ? "Close queue"
                : "Close lyrics"
              : "Open fullscreen player"
          }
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
            <motion.span
              style={{ opacity: coverHoverOpacity }}
              className="pointer-events-none absolute inset-0 hidden md:block"
            >
              <span className="flex h-full items-center justify-center bg-black/50 text-white opacity-0 transition-opacity duration-200 group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100 motion-reduce:transition-none">
                <Maximize2 size={26} aria-hidden />
              </span>
            </motion.span>
          )}
        </motion.button>
        <motion.div
          layout={position}
          layoutDependency={layoutDependency}
          onClick={
            mobilePanelOpen
              ? (event) => {
                  // The favorite button still only toggles the favorite.
                  if (
                    event.target instanceof Element &&
                    event.target.closest("button")
                  )
                    return;
                  open(null);
                }
              : undefined
          }
          className={`player-details flex min-w-0 flex-col ${fullscreen ? `w-full md:mt-4 md:px-1 ${panel ? "items-start" : "items-center"}` : "items-start"}`}
        >
          <motion.div
            layout={position}
            layoutDependency={layoutDependency}
            className="flex w-fit min-w-0 max-w-full items-center gap-1.5"
          >
            <motion.span
              key={track.id}
              {...trackFade}
              className="block min-w-0 flex-1 truncate"
            >
              <PlayerMarquee text={track.title} enabled={marquee} />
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
            className={`w-fit min-w-0 max-w-full opacity-75 ${marquee ? "" : "truncate"}`}
          >
            <motion.span
              key={track.id}
              {...trackFade}
              className={marquee ? "block min-w-0 max-w-full" : undefined}
            >
              <PlayerMarquee text={track.artist} enabled={marquee} />
            </motion.span>
          </motion.p>
        </motion.div>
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
        reorderQueue={reorderQueue}
        suggestions={autoplay ? suggestions : []}
        reorderSuggestions={reorderSuggestions}
        clearSection={clearSection}
      />
    );
  }

  const [lastSidebar, setLastSidebar] = useState<Panel>(null);
  if (sidebar && sidebar !== lastSidebar) setLastSidebar(sidebar);
  const sidebarOpen = !fullscreen && !!sidebar;

  return (
    <MotionConfig
      transition={transition}
      reducedMotion={reduced ? "always" : "user"}
    >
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
          onContextMenu={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest(
                ".player-transport button, .player-tools button, .player-modes button, .player-close",
              )
            )
              event.preventDefault();
          }}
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
            <ModeButton
              label="Autoplay"
              icon={Disc3}
              active={autoplay}
              onChange={setAutoplay}
            />
            <ModeButton
              label="Crossfade"
              icon={Spline}
              active={crossfade}
              onChange={setCrossfade}
            />
            <QueueMenu groups={outputs.groups} />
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
          <Transport
            playback={playback}
            fullscreen={fullscreen}
            mobile={mobile}
            progress={progress}
            layoutDependency={layoutDependency}
          />
          {tools()}
        </motion.div>
      </div>
    </MotionConfig>
  );
}
