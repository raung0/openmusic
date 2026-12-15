import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { ContextMenu } from "@/components/ui/context-menu";
import {
  ArrowDownToLine,
  Infinity as InfinityIcon,
  Music2,
  Play,
  Repeat1,
  SkipForward,
  Trash2,
} from "lucide-react";
import { useReducedMotion } from "@/components/reduced-motion";
import type { Track } from "./player-data";
import {
  boundary,
  clamp,
  dragOrder,
  headingAt,
  paintHeading,
  paintRow,
  queueLayout,
  queueMetrics,
  rowAt,
  rowIsVisible,
  viewportRows,
  type QueueEntry,
  type SectionKey,
} from "./queue-canvas";

type QueueProps = {
  track: Track;
  order: Track[];
  play: (track: Track) => void;
  editQueue: (track: Track, action: "next" | "end" | "remove") => void;
  reorder: (items: Track[]) => void;
  reorderQueue: (upcoming: Track[], suggestions: Track[]) => void;
  suggestions: Track[];
  reorderSuggestions: (items: Track[]) => void;
  clearSection: (section: "history" | "upcoming" | "suggestions") => void;
};

type Drag = {
  item: Track;
  pointer: number;
  offset: number;
  clientY: number;
  startsInUpcoming: boolean;
  entries: QueueEntry[];
  trackId: number;
};
type Tween = { from: number; to: number; start: number; duration: number };
function tweenAt(tween: Tween, now: number) {
  const t = clamp((now - tween.start) / tween.duration, 0, 1);
  return tween.from + (tween.to - tween.from) * (1 - (1 - t) ** 3);
}
function splitEntries(entries: QueueEntry[]) {
  const split = entries.indexOf(boundary);
  return {
    upcoming: (split < 0 ? entries : entries.slice(0, split)) as Track[],
    suggestions: (split < 0 ? [] : entries.slice(split + 1)) as Track[],
  };
}
function actionsForRow(
  item: Track,
  track: Track,
  order: Track[],
  next: Track | undefined,
  play: QueueProps["play"],
  editQueue: QueueProps["editQueue"],
) {
  const current = item === track;
  return [
    { label: "Play now", icon: Play, run: () => play(item) },
    {
      label: current ? "Replay" : "Play next",
      icon: current ? Repeat1 : SkipForward,
      run: () => editQueue(item, "next"),
      disabled: item === next,
    },
    { label: "View endless mix", icon: InfinityIcon, run: () => {} },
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
    { label: "Show track page", icon: Music2, run: () => {} },
  ] as const;
}

function ClearHistory({ clear }: { clear: () => void }) {
  return (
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
              onClick={clear}
              className="rounded-lg bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700"
            >
              Clear history
            </AlertDialog.Close>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function Queue({
  track,
  order,
  play,
  reorder,
  reorderQueue,
  suggestions,
  reorderSuggestions,
  editQueue,
  clearSection,
}: QueueProps) {
  const reduced = useReducedMotion();
  const list = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new Map<string, HTMLImageElement>());
  const [viewport, setViewport] = useState({
    width: 0,
    height: 0,
    rem: 16,
    dpr: 1,
  });
  const [scroll, setScroll] = useState(0);
  const [draft, setDraft] = useState<QueueEntry[] | null>(null);
  const drag = useRef<Drag | null>(null);
  const [dragY, setDragY] = useState<number | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [frame, setFrame] = useState(0);
  const [, refresh] = useState(0);
  const positions = useRef(new Map<number, number>());
  const tweens = useRef(new Map<number, Tween>());
  const hoverTweens = useRef(new Map<number, Tween>());
  const previousHover = useRef<number | null>(null);
  const previousMetrics = useRef(0);
  const wasDragging = useRef(false);
  const lastScrollTarget = useRef<{ id: number; top: number } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef<{ x: number; y: number; id: number } | null>(null);
  const suppressClick = useRef<number | null>(null);

  const index = order.indexOf(track);
  const history = useMemo(() => order.slice(0, index), [order, index]);
  const upcoming = useMemo(() => order.slice(index + 1), [order, index]);
  const metrics = useMemo(
    () => queueMetrics(viewport.width, viewport.rem),
    [viewport.width, viewport.rem],
  );
  const entries = useMemo<QueueEntry[]>(
    () =>
      draft ??
      (suggestions.length ? [...upcoming, boundary, ...suggestions] : upcoming),
    [draft, upcoming, suggestions],
  );
  const layout = useMemo(() => {
    const split = splitEntries(entries);
    return queueLayout(
      history,
      track,
      split.upcoming,
      split.suggestions,
      entries.includes(boundary),
      metrics,
    );
  }, [history, track, entries, metrics]);
  const contentHeight = Math.max(
    layout.total,
    layout.lastTop + viewport.height,
  );
  const activeDrag = draft !== null;

  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;
    const measure = () => {
      const style = getComputedStyle(node);
      const width = Math.max(
        0,
        node.clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight),
      );
      const height = node.clientHeight;
      const rem =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const dpr = window.devicePixelRatio || 1;
      setViewport((old) =>
        old.width === width &&
        old.height === height &&
        old.rem === rem &&
        old.dpr === dpr
          ? old
          : { width, height, rem, dpr },
      );
      setScroll(node.scrollTop);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(document.documentElement);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // On mount, jump before the first paint. Only subsequent track changes animate.
  useLayoutEffect(() => {
    const node = list.current;
    if (!node || !viewport.width || !viewport.height) return;
    const previous = lastScrollTarget.current;
    lastScrollTarget.current = { id: track.queueId, top: layout.nowTop };
    if (
      !previous ||
      (previous.id === track.queueId &&
        Math.abs(node.scrollTop - previous.top) < 2)
    ) {
      node.scrollTo({ top: layout.nowTop, behavior: "instant" });
      setScroll(node.scrollTop);
    } else if (previous.id !== track.queueId) {
      node.scrollTo({
        top: layout.nowTop,
        behavior: reduced ? "instant" : "smooth",
      });
      setScroll(node.scrollTop);
    }
  }, [track.queueId, layout.nowTop, viewport.width, viewport.height, reduced]);

  useEffect(() => {
    let mounted = true;
    const redraw = () => {
      if (mounted) refresh((value) => value + 1);
    };
    void document.fonts.ready.then(redraw);
    const theme = new MutationObserver(redraw);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", redraw);
    return () => {
      mounted = false;
      theme.disconnect();
      media.removeEventListener("change", redraw);
      if (longPress.current) clearTimeout(longPress.current);
    };
  }, []);

  useEffect(() => {
    const pending = new Set<HTMLImageElement>();
    for (const { item } of layout.rows) {
      let image = cache.current.get(item.cover);
      if (!image) {
        image = new Image();
        image.decoding = "async";
        cache.current.set(item.cover, image);
        image.src = item.cover;
      }
      if (!image.complete) {
        image.onload = () => refresh((value) => value + 1);
        pending.add(image);
      }
    }
    return () => {
      for (const image of pending) image.onload = null;
    };
  }, [layout.rows]);

  // Animate content-coordinate changes, never viewport/scroll-coordinate changes.
  // There is no initial FLIP animation and no animation on responsive resizing.
  useLayoutEffect(() => {
    const now = performance.now();
    const resize = previousMetrics.current !== metrics.row;
    const old = positions.current;
    const next = new Map(layout.rows.map((row) => [row.item.queueId, row.top]));
    let changed = false;
    for (const [id, top] of next) {
      const previous = old.get(id);
      const running = tweens.current.get(id);
      if (resize || reduced || previous == null) {
        tweens.current.delete(id);
      } else if (previous !== top) {
        tweens.current.set(id, {
          from: running ? tweenAt(running, now) : previous,
          to: top,
          start: now,
          duration: activeDrag || wasDragging.current ? 250 : 320,
        });
        changed = true;
      }
    }
    for (const id of tweens.current.keys())
      if (!next.has(id)) tweens.current.delete(id);
    positions.current = next;
    previousMetrics.current = metrics.row;
    wasDragging.current = activeDrag;
    if (changed) setFrame(now);
  }, [layout.rows, metrics.row, activeDrag, reduced]);

  useLayoutEffect(() => {
    const now = performance.now();
    const previous = previousHover.current;
    if (previous === hover) return;
    for (const id of [previous, hover]) {
      if (id == null) continue;
      const running = hoverTweens.current.get(id);
      const to = id === hover ? 1 : 0;
      hoverTweens.current.set(id, {
        from: running ? tweenAt(running, now) : 1 - to,
        to,
        start: now,
        duration: reduced ? 1 : 200,
      });
    }
    previousHover.current = hover;
    setFrame(now);
  }, [hover, reduced]);

  useEffect(() => {
    // Completed tweens must not keep old rows in the viewport candidate set.
    let running = false;
    for (const map of [tweens.current, hoverTweens.current]) {
      for (const [id, tween] of map) {
        if (frame >= tween.start + tween.duration) map.delete(id);
        else running = true;
      }
    }
    if (!running) return;
    const request = requestAnimationFrame(setFrame);
    return () => cancelAnimationFrame(request);
  }, [frame, layout.rows, hover]);

  const headings = layout.sections.map((_, i) =>
    headingAt(layout, i, scroll, metrics, viewport.height),
  );
  const draggedId = activeDrag ? drag.current?.item.queueId : undefined;
  const movingIds = new Set(tweens.current.keys());
  if (draggedId !== undefined) movingIds.add(draggedId);
  const painted = viewportRows(
    layout,
    metrics,
    scroll,
    viewport.height,
    movingIds,
  )
    .map((row) => {
      const id = row.item.queueId;
      const dragging = id === draggedId;
      const tween = tweens.current.get(id);
      const top = tween ? tweenAt(tween, frame) : row.top;
      return rowAt(
        row,
        layout,
        metrics,
        scroll,
        viewport.height,
        dragging && dragY != null ? dragY - scroll : top - scroll,
        dragging,
      );
    })
    .filter((row) => rowIsVisible(row, metrics) || row.dragging);
  // Keep the captured grip mounted, even if it leaves the viewport, and keep
  // its relative DOM order stable throughout a drag. All other offscreen rows
  // have neither canvas draw calls nor mounted HTML controls/menus.
  const originalIndices = useMemo(
    () =>
      new Map([...order, ...suggestions].map((item, i) => [item.queueId, i])),
    [order, suggestions],
  );
  const controls = activeDrag
    ? [...painted].sort(
        (a, b) =>
          (originalIndices.get(a.item.queueId) ?? 0) -
          (originalIndices.get(b.item.queueId) ?? 0),
      )
    : painted;

  // Unmounting an offscreen hit target does not dispatch pointerleave. Clear
  // stale hover/menu state so it cannot reappear when the row scrolls back.
  useEffect(() => {
    if (
      hover !== null &&
      !painted.some(
        (row) => row.item.queueId === hover && rowIsVisible(row, metrics),
      )
    )
      setHover(null);
    if (
      menu !== null &&
      !painted.some(
        (row) => row.item.queueId === menu && rowIsVisible(row, metrics),
      )
    )
      setMenu(null);
  });

  useLayoutEffect(() => {
    const node = canvas.current;
    if (!node || !list.current || !viewport.width || !viewport.height) return;
    const w = Math.round(viewport.width * viewport.dpr);
    const h = Math.round(viewport.height * viewport.dpr);
    // Do not reallocate the backing store on each scroll or animation frame.
    if (node.width !== w) node.width = w;
    if (node.height !== h) node.height = h;
    const ctx = node.getContext("2d", { alpha: true });
    if (!ctx) return;
    ctx.setTransform(w / viewport.width, 0, 0, h / viewport.height, 0, 0);
    ctx.clearRect(0, 0, viewport.width, viewport.height);
    const style = getComputedStyle(list.current);
    for (const row of [...painted].sort(
      (a, b) => Number(a.dragging) - Number(b.dragging),
    )) {
      if (!rowIsVisible(row, metrics)) continue;
      const tween = hoverTweens.current.get(row.item.queueId);
      const opacity = tween
        ? tweenAt(tween, frame)
        : Number(row.item.queueId === hover);
      paintRow(
        ctx,
        row,
        viewport.width,
        metrics,
        style.fontFamily,
        style.color,
        cache.current.get(row.item.cover),
        opacity,
      );
    }
    for (const heading of headings)
      paintHeading(
        ctx,
        heading,
        viewport.width,
        metrics,
        style.fontFamily,
        style.color,
      );
  });

  function clearLongPress() {
    if (longPress.current) clearTimeout(longPress.current);
    longPress.current = null;
    touchStart.current = null;
  }

  function startDrag(
    event: ReactPointerEvent<HTMLButtonElement>,
    row: (typeof painted)[number],
  ) {
    if (
      event.button !== 0 ||
      !row.draggable ||
      !list.current ||
      !stage.current ||
      drag.current
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    clearLongPress();
    setMenu(null);
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const clientY = event.clientY;
    const top = row.y + list.current.scrollTop;
    drag.current = {
      item: row.item,
      pointer: event.pointerId,
      offset: clientY - stage.current.getBoundingClientRect().top - row.y,
      clientY,
      startsInUpcoming: upcoming.includes(row.item),
      entries: entries.slice(),
      trackId: track.queueId,
    };
    list.current.dataset.dragging = "";
    setDraft(drag.current.entries);
    setDragY(top);
  }

  function updateDrag(clientY: number) {
    const state = drag.current;
    const node = list.current;
    const surface = stage.current;
    if (!state || !node || !surface) return;
    state.clientY = clientY;
    const y =
      clientY -
      surface.getBoundingClientRect().top +
      node.scrollTop -
      state.offset;
    const split = splitEntries(state.entries);
    const current = queueLayout(
      history,
      track,
      split.upcoming,
      split.suggestions,
      state.entries.includes(boundary),
      metrics,
    );
    const next = dragOrder(
      state.entries,
      state.item,
      y + metrics.row / 2,
      current,
      metrics,
      state.startsInUpcoming,
    );
    if (next !== state.entries) {
      state.entries = next;
      setDraft(next);
    }
    setDragY(y);
  }

  function finishDrag(commit: boolean) {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    if (list.current) delete list.current.dataset.dragging;
    // Settle the dragged item from its actual position rather than snapping it.
    if (dragY != null && !reduced) {
      positions.current.set(state.item.queueId, dragY);
      tweens.current.delete(state.item.queueId);
    }
    setDraft(null);
    setDragY(null);
    if (!commit || state.trackId !== track.queueId) return;
    const next = splitEntries(state.entries);
    if (
      next.upcoming.length !== upcoming.length ||
      next.suggestions.length !== suggestions.length ||
      next.upcoming.some((item, i) => item !== upcoming[i]) ||
      next.suggestions.some((item, i) => item !== suggestions[i])
    )
      reorderQueue(next.upcoming, next.suggestions);
  }

  // Native scrolling cannot steal the grip gesture. Only deliberately hovering
  // near a viewport edge scrolls, so long queues remain reorderable.
  useEffect(() => {
    if (!activeDrag) return;
    let request = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const state = drag.current;
      const node = list.current;
      const surface = stage.current;
      if (!state || !node || !surface) return;
      const edge = Math.min(48, viewport.height / 4);
      const y = state.clientY - surface.getBoundingClientRect().top;
      const speed =
        y < edge
          ? -clamp((edge - y) / edge, 0, 1)
          : y > viewport.height - edge
            ? clamp((y - viewport.height + edge) / edge, 0, 1)
            : 0;
      if (speed) {
        const before = node.scrollTop;
        node.scrollTop += speed * 0.6 * Math.min(now - last, 32);
        if (before !== node.scrollTop) {
          setScroll(node.scrollTop);
          updateDrag(state.clientY);
        }
      }
      last = now;
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [activeDrag, viewport.height, metrics, history, track]);

  useEffect(() => {
    if (drag.current && drag.current.trackId !== track.queueId)
      finishDrag(false);
  }, [track.queueId]);

  function keyboardMove(item: Track, direction: -1 | 1, section: SectionKey) {
    const items = section === "upcoming" ? upcoming : suggestions;
    const i = items.indexOf(item);
    if (i < 0 || !items[i + direction]) return;
    const next = items.toSpliced(i, 1).toSpliced(i + direction, 0, item);
    (section === "upcoming" ? reorder : reorderSuggestions)(next);
  }

  return (
    <div
      ref={list}
      data-queue
      onScroll={(event) => {
        setScroll(event.currentTarget.scrollTop);
        if (touchStart.current) clearLongPress();
      }}
      className="queue-canvas relative h-full w-full touch-pan-y overflow-y-auto overscroll-contain [container-type:size] [overflow-anchor:none] @md:pl-6"
    >
      <div
        ref={stage}
        className="queue-canvas-stage"
        style={{ height: viewport.height, marginBottom: -viewport.height }}
      >
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="queue-canvas-surface"
        />
        {controls.map((row) => {
          const id = row.item.queueId;
          const clipTop = clamp(row.clipTop - row.y, 0, metrics.row);
          const clipBottom = clamp(
            row.y + metrics.row - row.clipBottom,
            0,
            metrics.row,
          );
          const visible =
            clipTop + clipBottom < metrics.row && viewport.height > 0;
          return (
            <div
              key={id}
              inert={!visible && !row.dragging}
              className="pointer-events-none absolute inset-x-0"
              style={{
                top: row.y,
                height: metrics.row,
                visibility: visible || row.dragging ? "visible" : "hidden",
                clipPath: `inset(${clipTop}px 0 ${clipBottom}px 0)`,
                zIndex: row.dragging ? 2 : 1,
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setHover(id);
              }}
              onPointerLeave={() =>
                setHover((old) => (old === id ? null : old))
              }
              onContextMenu={(event) => {
                event.preventDefault();
                setMenu(id);
              }}
            >
              <button
                aria-label={`Play ${row.item.title} by ${row.item.artist}`}
                className="pointer-events-auto absolute inset-y-0 left-0 touch-pan-y rounded-lg"
                style={{ right: metrics.button * 2 }}
                onClick={(event) => {
                  if (suppressClick.current === id) {
                    suppressClick.current = null;
                    event.preventDefault();
                    return;
                  }
                  play(row.item);
                }}
                onPointerDown={(event) => {
                  if (event.pointerType !== "touch") return;
                  clearLongPress();
                  suppressClick.current = null;
                  touchStart.current = {
                    x: event.clientX,
                    y: event.clientY,
                    id,
                  };
                  longPress.current = setTimeout(() => {
                    suppressClick.current = id;
                    setMenu(id);
                    clearLongPress();
                  }, 500);
                }}
                onPointerMove={(event) => {
                  const start = touchStart.current;
                  if (
                    start?.id === id &&
                    (Math.abs(event.clientX - start.x) > 10 ||
                      Math.abs(event.clientY - start.y) > 10)
                  )
                    clearLongPress();
                }}
                onPointerUp={clearLongPress}
                onPointerCancel={clearLongPress}
              />
              <button
                aria-label={`Reorder ${row.item.title}`}
                disabled={!row.draggable && !row.dragging}
                className="queue-canvas-grip pointer-events-auto absolute after:pointer-events-none after:absolute after:top-1/2 after:left-[calc(50%+0.375rem)] after:h-8 after:w-6 after:-translate-x-1/2 after:-translate-y-1/2 after:rounded-md enabled:cursor-grab enabled:hover:after:bg-current/10 enabled:active:cursor-grabbing"
                style={{
                  right: metrics.button,
                  top: (metrics.row - metrics.button) / 2,
                  width: metrics.button,
                  height: metrics.button,
                }}
                onPointerDown={(event) => startDrag(event, row)}
                onPointerMove={(event) => {
                  if (drag.current?.pointer === event.pointerId) {
                    event.preventDefault();
                    updateDrag(event.clientY);
                  }
                }}
                onPointerUp={(event) => {
                  if (drag.current?.pointer === event.pointerId)
                    finishDrag(true);
                }}
                onPointerCancel={(event) => {
                  if (drag.current?.pointer === event.pointerId)
                    finishDrag(false);
                }}
                onLostPointerCapture={(event) => {
                  if (drag.current?.pointer === event.pointerId)
                    finishDrag(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                    event.preventDefault();
                    keyboardMove(
                      row.item,
                      event.key === "ArrowUp" ? -1 : 1,
                      row.section,
                    );
                  }
                }}
              />
              <div
                className="pointer-events-auto absolute right-0"
                style={{
                  top: (metrics.row - metrics.button) / 2,
                  width: metrics.button,
                  height: metrics.button,
                }}
              >
                <ContextMenu
                  label={`Options for ${row.item.title}`}
                  actions={actionsForRow(
                    row.item,
                    track,
                    order,
                    upcoming[0],
                    play,
                    editQueue,
                  )}
                  open={menu === id && visible}
                  onOpenChange={(open) =>
                    setMenu((old) => (open ? id : old === id ? null : old))
                  }
                >
                  <span className="sr-only">Options</span>
                </ContextMenu>
              </div>
            </div>
          );
        })}
        {headings.map(
          (heading) =>
            heading.clearable && (
              <div
                key={heading.key}
                inert={heading.opacity === 0 || heading.top >= viewport.height}
                className="pointer-events-none absolute inset-x-0 z-[3] flex items-center justify-end border-b border-transparent pb-1"
                style={{
                  top: heading.top,
                  height: metrics.heading,
                  opacity: heading.opacity,
                  visibility:
                    heading.opacity > 0 && heading.top < viewport.height
                      ? "visible"
                      : "hidden",
                }}
              >
                <div className="pointer-events-auto">
                  {heading.key === "history" ? (
                    <ClearHistory clear={() => clearSection("history")} />
                  ) : (
                    <button
                      onClick={() =>
                        clearSection(
                          heading.key === "upcoming"
                            ? "upcoming"
                            : "suggestions",
                        )
                      }
                      className="rounded px-2 py-1 text-sm opacity-75 hover:bg-current/10 hover:opacity-100"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            ),
        )}
      </div>
      <div className="relative" style={{ height: contentHeight }}>
        {layout.sections.map((section, i) => (
          <div
            key={section.key}
            aria-hidden="true"
            className="queue-snap-anchor"
            style={{
              top: section.top,
              height:
                (layout.sections[i + 1]?.top ?? layout.total) - section.top,
            }}
          />
        ))}
      </div>
    </div>
  );
}
