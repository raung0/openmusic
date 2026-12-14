import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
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

import { timestamp } from "./timeline";
type QueueProps = {
  track: Track;
  order: Track[];
  play: (track: Track) => void;
  editQueue: (track: Track, action: "next" | "end" | "remove") => void;
  reorder: (items: Track[]) => void;
  suggestions: Track[];
  reorderSuggestions: (items: Track[]) => void;
  clearSection: (section: "history" | "upcoming" | "suggestions") => void;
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
  animateReorder,
  onReorderStart,
  onReorderEnd,
}: Pick<QueueProps, "track" | "order" | "play" | "editQueue"> & {
  item: Track;
  animateRows: boolean;
  animateReorder: boolean;
  items?: Track[];
  next?: Track;
  reorder?: QueueProps["reorder"];
  onReorderStart?: () => void;
  onReorderEnd?: () => void;
}) {
  const controls = useDragControls();
  const [menuOpen, setMenuOpen] = useState(false);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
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
      onContextMenu={(event) => {
        event.preventDefault();
        setMenuOpen(true);
      }}
      onPointerDown={(event) => {
        if (event.pointerType !== "touch") return;
        touchStart.current = { x: event.clientX, y: event.clientY };
        longPress.current = setTimeout(() => {
          suppressClick.current = true;
          setMenuOpen(true);
          touchStart.current = null;
        }, 500);
      }}
      onPointerMove={(event) => {
        if (!touchStart.current) return;
        if (
          Math.abs(event.clientX - touchStart.current.x) > 10 ||
          Math.abs(event.clientY - touchStart.current.y) > 10
        ) {
          if (longPress.current) clearTimeout(longPress.current);
          longPress.current = null;
          touchStart.current = null;
        }
      }}
      onPointerUp={() => {
        if (longPress.current) clearTimeout(longPress.current);
        longPress.current = null;
        touchStart.current = null;
      }}
      onPointerCancel={() => {
        if (longPress.current) clearTimeout(longPress.current);
        longPress.current = null;
        touchStart.current = null;
      }}
      className="flex items-center rounded-lg transition-colors duration-200 hover:bg-current/10 motion-reduce:transition-none"
    >
      <button
        onClick={(event) => {
          if (suppressClick.current) {
            suppressClick.current = false;
            event.preventDefault();
            return;
          }
          play(item);
        }}
        className="flex min-w-0 flex-1 touch-pan-y items-center gap-2 text-left"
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
      <ContextMenu
        label={`Options for ${item.title}`}
        actions={actions}
        open={menuOpen}
        onOpenChange={setMenuOpen}
      />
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
      onDragStart={onReorderStart}
      onDragEnd={onReorderEnd}
      initial={false}
      transition={{
        layout: { duration: animateReorder ? 0.25 : 0, ease: "easeOut" },
      }}
      className="relative rounded-lg"
    >
      {row}
    </Reorder.Item>
  );
}

function ReorderQueue({
  items,
  reorder,
  row,
}: {
  items: Track[];
  reorder: QueueProps["reorder"];
  row: Omit<Parameters<typeof QueueRow>[0], "item">;
}) {
  const [draft, setDraft] = useState<Track[] | null>(null);
  const draftRef = useRef<Track[] | null>(null);
  const latest = useRef({ items, reorder });
  useLayoutEffect(() => {
    latest.current = { items, reorder };
  });

  function startReorder() {
    draftRef.current = latest.current.items;
    setDraft(latest.current.items);
  }

  function previewReorder(next: Track[]) {
    if (!draftRef.current) return;
    draftRef.current = next;
    setDraft(next);
  }

  function finishReorder() {
    const current = draftRef.current;
    if (!current) return;
    draftRef.current = null;
    setDraft(null);
    const available = latest.current.items;
    const next = [
      ...current.filter((item) => available.includes(item)),
      ...available.filter((item) => !current.includes(item)),
    ];
    if (!next.every((item, index) => item === available[index]))
      latest.current.reorder(next);
  }

  const displayed = draft ?? items;
  return (
    <Reorder.Group
      axis="y"
      values={displayed}
      onReorder={previewReorder}
      className="grid grid-cols-1 gap-2"
    >
      {displayed.map((item) => (
        <QueueRow
          key={item.queueId}
          {...row}
          item={item}
          items={displayed}
          reorder={reorder}
          onReorderStart={startReorder}
          onReorderEnd={finishReorder}
        />
      ))}
    </Reorder.Group>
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
    clearSection,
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
    animateReorder: !reduced,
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
        className="relative h-full w-full touch-pan-y overflow-y-auto overscroll-contain [container-type:size] [overflow-anchor:none] @md:pl-6"
      >
        {history.length > 0 && (
          <section className="grid grid-cols-1 gap-2 pb-5">
            <h2
              data-queue-snap
              className="flex items-center justify-between border-b border-current/40 pb-1 text-xl"
            >
              History
              <AlertDialog.Root>
                <AlertDialog.Trigger className="rounded px-2 py-1 text-sm opacity-75 hover:bg-current/10 hover:opacity-100">
                  Clear
                </AlertDialog.Trigger>
                <AlertDialog.Portal>
                  <AlertDialog.Backdrop className="fixed inset-0 z-[60] bg-black/50" />
                  <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-[61] w-96 max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-5 text-neutral-950 shadow-xl dark:bg-neutral-900 dark:text-white">
                    <AlertDialog.Title className="text-lg font-medium">
                      Clear history?
                    </AlertDialog.Title>
                    <AlertDialog.Description className="mt-2 text-sm opacity-70">
                      This removes all tracks from your playback history.
                    </AlertDialog.Description>
                    <div className="mt-5 flex justify-end gap-2">
                      <AlertDialog.Close className="rounded-lg px-3 py-2 text-sm hover:bg-current/10">
                        Cancel
                      </AlertDialog.Close>
                      <AlertDialog.Close
                        onClick={() => clearSection("history")}
                        className="rounded-lg bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700"
                      >
                        Clear history
                      </AlertDialog.Close>
                    </div>
                  </AlertDialog.Popup>
                </AlertDialog.Portal>
              </AlertDialog.Root>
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
                className="flex items-center justify-between border-b border-current/40 pb-1 text-xl"
              >
                Next Up
                <button
                  onClick={() => clearSection("upcoming")}
                  className="rounded px-2 py-1 text-sm opacity-75 hover:bg-current/10 hover:opacity-100"
                >
                  Clear
                </button>
              </h2>
              <ReorderQueue items={upcoming} reorder={reorder} row={row} />
            </section>
          )}
          {suggestions.length > 0 && (
            <section className="grid grid-cols-1 gap-2">
              <h2
                data-queue-snap
                className="flex items-center justify-between border-b border-current/40 pb-1 text-xl"
              >
                Autoplay
                <button
                  onClick={() => clearSection("suggestions")}
                  className="rounded px-2 py-1 text-sm opacity-75 hover:bg-current/10 hover:opacity-100"
                >
                  Clear
                </button>
              </h2>
              <ReorderQueue
                items={suggestions}
                reorder={reorderSuggestions}
                row={row}
              />
            </section>
          )}
        </div>
      </motion.div>
    </LayoutGroup>
  );
}
