import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ContextMenu } from "@/components/ui/context-menu";
import {
  ArrowDownToLine,
  GripVertical,
  Infinity as InfinityIcon,
  Music2,
  Play,
  Repeat1,
  SkipForward,
  Trash2,
} from "lucide-react";
import {
  LayoutGroup,
  motion,
  Reorder,
  useDragControls,
  useReducedMotion,
} from "motion/react";

import type { Track } from "./player-data";
type Timeline = { track: Track; time: number; seek: (time: number) => void };

function timestamp(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function waveformImage(count: number, scalable: boolean) {
  const bars = Array.from({ length: count }, (_, i) => {
    const x = i / count;
    const envelope = 0.62 + 0.22 * Math.sin(x * 21) + 0.12 * Math.cos(x * 75);
    const height =
      2 +
      34 *
        envelope *
        (0.76 + 0.24 * Math.sin(i ** 2)) *
        Math.min(1, x * 50, (1 - x) * 20);
    return `M${i * 5 + 2.5} ${(20 - height / 2).toFixed(2)}v${height.toFixed(2)}`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count * 5} 40" preserveAspectRatio="none"><path d="${bars}" stroke="white" stroke-width="3" stroke-linecap="round" ${scalable ? "" : 'vector-effect="non-scaling-stroke"'}/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function Waveform({
  track,
  time,
  seek,
  playing,
  layoutDependency,
}: Timeline & { playing: boolean; layoutDependency?: string }) {
  const waveform = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);
  const [count, setCount] = useState(200);
  const [scalable, setScalable] = useState(false);
  const image = useMemo(
    () => waveformImage(count, scalable),
    [count, scalable],
  );
  useEffect(() => {
    const desktop = window.matchMedia("(width >= 48rem)");
    const updateViewport = () => {
      setScalable(desktop.matches);
      if (desktop.matches) {
        setCount(Math.max(2, Math.floor((window.innerWidth * 0.89) / 5)));
      } else if (waveform.current) {
        setCount(Math.max(2, Math.floor(waveform.current.clientWidth / 5)));
      }
    };
    const observer = new ResizeObserver(([entry]) => {
      if (!desktop.matches) {
        setCount(Math.max(2, Math.floor(entry.contentRect.width / 5)));
      }
    });
    updateViewport();
    window.addEventListener("resize", updateViewport);
    if (waveform.current) observer.observe(waveform.current);
    return () => {
      window.removeEventListener("resize", updateViewport);
      observer.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const fill = active.current?.animate(
      [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }],
      { duration: track.duration * 1000, fill: "both" },
    );
    if (!fill) return;
    animation.current = fill;
    return () => fill.cancel();
  }, [track.duration]);

  useLayoutEffect(() => {
    const fill = animation.current;
    if (!fill) return;
    fill.currentTime = time * 1000;
    if (playing && time < track.duration) fill.play();
    else fill.pause();
  }, [playing, time, track.duration]);

  return (
    <div className="seek-timeline relative select-none">
      <div
        ref={waveform}
        className="seek-track relative h-(--wave-bars) invert dark:invert-0"
      >
        <img
          src={image}
          alt=""
          draggable={false}
          className="seek-wave-image size-full opacity-50"
        />
        <div aria-hidden="true" className="seek-simple-line opacity-40" />
        <div ref={active} className="absolute inset-0">
          <img
            src={image}
            alt=""
            draggable={false}
            className="seek-wave-image size-full"
          />
          <div aria-hidden="true" className="seek-simple-line" />
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={track.duration}
        step="any"
        value={time}
        aria-label="Seek"
        aria-valuetext={timestamp(time)}
        onChange={(event) => seek(event.target.valueAsNumber)}
        className="seek-input absolute inset-0 size-full cursor-pointer opacity-0 outline-none"
      />
      <div className="seek-times mt-1 flex justify-between text-base tabular-nums opacity-90">
        <motion.span
          layout={scalable ? "position" : false}
          layoutDependency={layoutDependency}
        >
          {timestamp(time)}
        </motion.span>
        <motion.span
          layout={scalable ? "position" : false}
          layoutDependency={layoutDependency}
        >
          {timestamp(track.duration)}
        </motion.span>
      </div>
    </div>
  );
}

type Line = { start: number; text: string };

function timedLyrics(source: string, duration: number) {
  const lines = source
    .split("\n")
    .flatMap((line) => {
      const match = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
      if (!match) return [];
      const start = Number(match[1]) * 60 + Number(match[2]);
      const text = match[3].trim();
      const instrumental =
        /^(?:[♪♫♬….\s]+|\[?instrumental(?: break)?\]?)$/i.test(text);
      return [{ start, text: instrumental ? "" : text }];
    })
    .sort((a, b) => a.start - b.start);
  const result: Line[] = [];
  if (lines[0]?.start > 0) result.push({ start: 0, text: "" });
  lines.forEach((line, index) => {
    const next = lines[index + 1];
    if (line.start === next?.start && !line.text) return;
    result.push(line);
    if (
      line.text &&
      next?.text !== "" &&
      (next?.start ?? duration) - line.start >= 8
    ) {
      result.push({ start: line.start + 5, text: "" });
    }
  });
  return result;
}

export function Lyrics({ track, time, seek }: Timeline) {
  const [lines, setLines] = useState<Line[]>();
  const container = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const active = lines?.findLastIndex((line) => line.start <= time) ?? -1;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      artist_name: track.artist,
      album_name: track.album,
      track_name: track.title,
      duration: String(track.duration),
    });
    fetch(`https://lrclib.net/api/get?${params}`, { signal: controller.signal })
      .then((response) => response.json())
      .then(
        ({
          syncedLyrics,
          instrumental,
        }: {
          syncedLyrics?: string;
          instrumental?: boolean;
        }) => {
          if (controller.signal.aborted) return;
          setLines(
            instrumental
              ? [{ start: 0, text: "" }]
              : timedLyrics(syncedLyrics ?? "", track.duration),
          );
        },
      )
      .catch(() => {
        if (!controller.signal.aborted) setLines([]);
      });
    return () => controller.abort();
  }, [track]);

  const centeredLines = useRef<Line[] | undefined>(undefined);
  useLayoutEffect(() => {
    const list = container.current;
    const line = current.current;
    if (!list || !line) return;
    const initial = centeredLines.current !== lines;
    centeredLines.current = lines;
    list.scrollTo({
      top: line.offsetTop - (list.clientHeight - line.clientHeight) / 2,
      behavior: initial ? "instant" : "auto",
    });
  }, [active, lines]);

  useLayoutEffect(() => {
    const list = container.current;
    if (!list) return;
    const observer = new ResizeObserver(() => {
      const line = current.current;
      if (!line) return;
      list.scrollTo({
        top: line.offsetTop - (list.clientHeight - line.clientHeight) / 2,
        behavior: "instant",
      });
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [lines]);

  if (!lines?.length)
    return (
      <p className="text-xl opacity-75">
        {lines ? "Synced lyrics unavailable" : "Loading lyrics…"}
      </p>
    );
  return (
    <div
      ref={container}
      className="relative h-full w-full overflow-y-auto overscroll-contain mask-[linear-gradient(transparent,black_18%,black_82%,transparent)] motion-safe:scroll-smooth before:block before:h-1/2 after:block after:h-1/2 [scrollbar-width:none]"
    >
      {lines.map(({ start, text }, index) =>
        !text && active !== index ? null : (
          <button
            key={`${start}-${index}`}
            ref={active === index ? current : undefined}
            onClick={() => seek(start)}
            className={`block w-full py-2 text-left text-[clamp(24px,6.75cqw,54px)] leading-tight transition-opacity ${active === index ? "opacity-100" : "opacity-55 hover:opacity-90"}`}
          >
            {text || (
              <span
                aria-label="Instrumental"
                className="flex h-[1.25em] items-center gap-[0.18em]"
              >
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    className="size-[0.24em] rounded-full bg-current motion-safe:animate-pulse"
                    style={{
                      animationDelay: `${dot * 180}ms`,
                      animationDuration: "1.2s",
                    }}
                  />
                ))}
              </span>
            )}
          </button>
        ),
      )}
    </div>
  );
}

type QueueProps = {
  track: Track;
  order: Track[];
  play: (track: Track) => void;
  editQueue: (track: Track, action: "next" | "end" | "remove") => void;
  reorder: (items: Track[]) => void;
  suggestions: Track[];
  reorderSuggestions: (items: Track[]) => void;
};

function QueueRow({
  item,
  track,
  order,
  play,
  editQueue,
  reorder,
  items,
  next,
  animateRows,
}: Pick<QueueProps, "track" | "order" | "play" | "editQueue"> & {
  item: Track;
  animateRows: boolean;
  items?: Track[];
  next?: Track;
  reorder?: QueueProps["reorder"];
}) {
  const controls = useDragControls();
  const current = item === track;
  const actions = [
    { label: "Play now", icon: Play, run: () => play(item) },
    {
      label: current ? "Replay" : "Play next",
      icon: current ? Repeat1 : SkipForward,
      run: () => editQueue(item, "next"),
      disabled: item === next,
    },
    {
      label: "View endless mix",
      icon: InfinityIcon,
      run: () => {},
    },
    {
      label: "Move to end",
      icon: ArrowDownToLine,
      run: () => editQueue(item, "end"),
      disabled: item === order.at(-1),
    },
    {
      label: "Remove",
      icon: Trash2,
      run: () => editQueue(item, "remove"),
      disabled: order.length === 1,
    },
    {
      label: "Show track page",
      icon: Music2,
      run: () => {},
    },
  ];

  const row = (
    <motion.div
      initial={false}
      layoutId={`track-${item.queueId}`}
      layout="position"
      transition={{
        layout: { duration: animateRows ? 0.32 : 0, ease: "easeOut" },
      }}
      className="flex items-center rounded-lg transition-colors duration-200 hover:bg-current/10 motion-reduce:transition-none"
    >
      <button
        onClick={() => play(item)}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <img
          src={item.cover}
          alt=""
          draggable={false}
          className="size-[clamp(3rem,calc(1.5rem+6.25cqw),3.5rem)] shrink-0 rounded-lg"
        />
        <span className="truncate">
          {item.title}
          <span className="block truncate text-sm opacity-70">
            {item.artist}
          </span>
        </span>
      </button>
      <span className="ml-2 text-sm tabular-nums opacity-75">
        {timestamp(item.duration)}
      </span>
      <button
        aria-label={`Reorder ${item.title}`}
        disabled={!items || items.length < 2}
        className="flex size-10 touch-none items-center justify-center rounded-full enabled:cursor-grab enabled:hover:bg-current/10 enabled:active:cursor-grabbing disabled:opacity-30"
        onPointerDown={(event) => controls.start(event)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          if (!items || !reorder) return;
          const index = items.indexOf(item);
          const target = index + (event.key === "ArrowUp" ? -1 : 1);
          if (!items[target]) return;
          reorder(items.toSpliced(index, 1).toSpliced(target, 0, item));
        }}
      >
        <GripVertical size={19} />
      </button>
      <ContextMenu label={`Options for ${item.title}`} actions={actions} />
    </motion.div>
  );

  return !items ? (
    row
  ) : (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controls}
      dragMomentum={false}
      initial={false}
      transition={{
        layout: { duration: animateRows ? 0.25 : 0, ease: "easeOut" },
      }}
      className="relative rounded-lg"
    >
      {row}
    </Reorder.Item>
  );
}

export function Queue(props: QueueProps) {
  const {
    track,
    order,
    play,
    reorder,
    suggestions,
    reorderSuggestions,
    editQueue,
  } = props;
  const id = useId();
  const reduced = useReducedMotion();
  const list = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [ready] = useState(false);
  const index = order.indexOf(track);
  const history = order.slice(0, index);
  const upcoming = order.slice(index + 1);
  const row = {
    track,
    order,
    play,
    editQueue,
    next: upcoming[0],
    animateRows: ready && !reduced,
  };
  useLayoutEffect(() => {
    if (!list.current || !heading.current) return;
    list.current.scrollTo({
      top: heading.current.offsetTop,
      behavior: ready && !reduced ? "smooth" : "instant",
    });
  }, [track.queueId, reduced, ready]);

  useEffect(() => {
    const container = list.current;
    if (!container) return;

    const scroller = container;
    const snapDistance = 40;
    let timer: ReturnType<typeof setTimeout>;
    let userScrolling = false;
    function markUserScroll() {
      userScrolling = true;
    }

    function snapHeader() {
      if (!userScrolling) return;
      userScrolling = false;
      const current = scroller.scrollTop;
      let target = current;
      let distance = snapDistance;
      for (const header of scroller.querySelectorAll<HTMLElement>(
        "[data-queue-snap]",
      )) {
        const offset = header.offsetTop - current;
        if (Math.abs(offset) <= distance) {
          distance = Math.abs(offset);
          target = header.offsetTop;
        }
      }
      if (Math.abs(target - current) > 1)
        scroller.scrollTo({
          top: target,
          behavior: reduced ? "instant" : "smooth",
        });
    }

    function scheduleSnap() {
      if (!userScrolling) return;
      clearTimeout(timer);
      timer = setTimeout(snapHeader, 150);
    }
    const inputEvents = [
      "wheel",
      "touchmove",
      "pointerdown",
      "keydown",
    ] as const;
    for (const event of inputEvents)
      container.addEventListener(event, markUserScroll, { passive: true });
    container.addEventListener("scroll", scheduleSnap, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const event of inputEvents)
        container.removeEventListener(event, markUserScroll);
      container.removeEventListener("scroll", scheduleSnap);
    };
  }, [reduced]);

  return (
    <LayoutGroup id={id}>
      <motion.div
        ref={list}
        data-queue
        layoutScroll
        className="relative h-full w-full overflow-y-auto overscroll-contain [container-type:size] [overflow-anchor:none] @md:pl-6"
      >
        {history.length > 0 && (
          <section className="grid grid-cols-1 gap-2 pb-5">
            <h2
              data-queue-snap
              className="border-b border-current/40 pb-1 text-xl"
            >
              History
            </h2>
            {history.map((item) => (
              <QueueRow key={item.queueId} {...row} item={item} />
            ))}
          </section>
        )}
        <div className="grid grid-cols-1 content-start gap-2 [&>section:last-child]:min-h-[100cqh] [&>section:last-child]:content-start">
          <section className="grid grid-cols-1 gap-2">
            <h2
              ref={heading}
              data-queue-snap
              className="flex items-center justify-between border-b border-current/40 pb-1 text-xl"
            >
              Now Playing
              {history.length > 0 && (
                <button
                  className="flex items-center gap-1 text-sm opacity-75 hover:opacity-100"
                  onClick={() =>
                    list.current?.scrollTo({
                      top: 0,
                      behavior: reduced ? "instant" : "smooth",
                    })
                  }
                ></button>
              )}
            </h2>
            <QueueRow key={track.queueId} {...row} item={track} />
          </section>
          {upcoming.length > 0 && (
            <section className="grid grid-cols-1 gap-2">
              <h2
                data-queue-snap
                className="border-b border-current/40 pb-1 text-xl"
              >
                Next Up
              </h2>
              <Reorder.Group
                axis="y"
                values={upcoming}
                onReorder={reorder}
                className="grid grid-cols-1 gap-2"
              >
                {upcoming.map((item) => (
                  <QueueRow
                    key={item.queueId}
                    {...row}
                    item={item}
                    items={upcoming}
                    reorder={reorder}
                  />
                ))}
              </Reorder.Group>
            </section>
          )}
          {suggestions.length > 0 && (
            <section className="grid grid-cols-1 gap-2">
              <h2
                data-queue-snap
                className="border-b border-current/40 pb-1 text-xl"
              >
                Autoplay
              </h2>
              <Reorder.Group
                axis="y"
                values={suggestions}
                onReorder={reorderSuggestions}
                className="grid grid-cols-1 gap-2"
              >
                {suggestions.map((item) => (
                  <QueueRow
                    key={item.queueId}
                    {...row}
                    item={item}
                    items={suggestions}
                    reorder={reorderSuggestions}
                  />
                ))}
              </Reorder.Group>
            </section>
          )}
        </div>
      </motion.div>
    </LayoutGroup>
  );
}
