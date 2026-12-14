import type { Track } from "./player-data";
import { timestamp } from "./timeline";

export const boundary = "autoplay-boundary" as const;
export type QueueEntry = Track | typeof boundary;
export type SectionKey = "history" | "now-playing" | "upcoming" | "suggestions";
export type Metrics = ReturnType<typeof queueMetrics>;

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function queueMetrics(width: number, rem: number) {
  const cover = clamp(1.5 * rem + width * 0.0625, 3 * rem, 3.5 * rem);
  return {
    rem,
    cover,
    row: cover,
    heading: 2.5 * rem,
    gap: rem / 2,
    button: 2.5 * rem,
    radius: rem / 2,
  };
}

export function queueLayout(
  history: Track[],
  track: Track,
  upcoming: Track[],
  suggestions: Track[],
  showAutoplay: boolean,
  metrics: Metrics,
) {
  const sections: {
    key: SectionKey;
    title: string;
    clearable: boolean;
    rows: Track[];
    top: number;
    end: number;
  }[] = [];
  let top = 0;
  function add(
    key: SectionKey,
    title: string,
    rows: Track[],
    clearable: boolean,
  ) {
    const end =
      top + metrics.heading + rows.length * (metrics.row + metrics.gap);
    sections.push({ key, title, rows, clearable, top, end });
    top = end + (key === "history" ? 1.25 * metrics.rem : metrics.gap);
  }
  if (history.length) add("history", "History", history, true);
  add("now-playing", "Now Playing", [track], false);
  if (upcoming.length || showAutoplay)
    add("upcoming", "Next Up", upcoming, upcoming.length > 0);
  if (showAutoplay) add("suggestions", "Autoplay", suggestions, true);
  const total = sections.at(-1)!.end;
  const rows = sections.flatMap((section) =>
    section.rows.map((item, index) => ({
      item,
      section: section.key,
      top:
        section.top +
        metrics.heading +
        metrics.gap +
        index * (metrics.row + metrics.gap),
      draggable:
        section.key === "suggestions" ||
        (section.key === "upcoming" && upcoming.length > 1),
    })),
  );
  const rowIndices = new Map(rows.map((row, i) => [row.item.queueId, i]));
  return {
    sections,
    rows,
    rowIndices,
    total,
    lastTop: sections.at(-1)!.top,
    nowTop: sections.find((section) => section.key === "now-playing")!.top,
  };
}

export type Layout = ReturnType<typeof queueLayout>;
export type PositionRow = Layout["rows"][number];

// Layout rows are sorted by their content-coordinate top. Find the visible
// interval without walking the entire queue on every scroll frame. Include
// moving rows separately: a tween or captured drag may be visible even when
// its destination is far outside the viewport.
export function viewportRows(
  layout: Layout,
  metrics: Metrics,
  scroll: number,
  height: number,
  movingIds: Iterable<number> = [],
): PositionRow[] {
  const { rows, rowIndices } = layout;
  let low = 0,
    high = rows.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (rows[mid].top + metrics.row <= scroll) low = mid + 1;
    else high = mid;
  }
  const indices = new Set<number>();
  if (height > 0) {
    for (let i = low; i < rows.length && rows[i].top < scroll + height; i++)
      indices.add(i);
  }
  for (const id of movingIds) {
    const i = rowIndices.get(id);
    if (i !== undefined) indices.add(i);
  }
  return [...indices].sort((a, b) => a - b).map((i) => rows[i]);
}

// A heading is pushed out by the next section, and fades over its final height.
// This is a function of scroll position, so reversing scroll reverses the fade.
export function headingAt(
  layout: Layout,
  index: number,
  scroll: number,
  metrics: Metrics,
  height: number,
) {
  const section = layout.sections[index];
  const end =
    layout.sections[index + 1]?.top ??
    Math.max(layout.total, layout.lastTop + height);
  const top = Math.min(
    Math.max(0, section.top - scroll),
    end - scroll - metrics.heading,
  );
  const opacity = clamp((end - scroll) / metrics.heading, 0, 1);
  return { ...section, top, opacity, end: end - scroll };
}

export type PaintRow = PositionRow & {
  y: number;
  clipTop: number;
  clipBottom: number;
  dragging: boolean;
};

export function rowAt(
  row: PositionRow,
  layout: Layout,
  metrics: Metrics,
  scroll: number,
  height: number,
  y: number,
  dragging: boolean,
): PaintRow {
  const index = layout.sections.findIndex(
    (section) => section.key === row.section,
  );
  const heading = headingAt(layout, index, scroll, metrics, height);
  return {
    ...row,
    y,
    dragging,
    clipTop: dragging ? 0 : Math.max(0, heading.top + metrics.heading),
    clipBottom: dragging ? height : Math.min(height, heading.end),
  };
}

export function rowIsVisible(row: PaintRow, metrics: Metrics) {
  return (
    row.clipBottom > row.clipTop &&
    row.y + metrics.row > row.clipTop &&
    row.y < row.clipBottom
  );
}

// Use insertion slots AFTER removing the dragged row. Never move an upcoming
// track into autoplay, but allow an autoplay track to be promoted to Next Up.
export function dragOrder(
  entries: QueueEntry[],
  item: Track,
  center: number,
  layout: Layout,
  metrics: Metrics,
  startsInUpcoming: boolean,
): QueueEntry[] {
  const old = entries.indexOf(item);
  if (old < 0) return entries;
  let target = old;
  const position = (entry: QueueEntry) =>
    entry === boundary
      ? (layout.sections.find((section) => section.key === "suggestions")
          ?.top ?? Infinity) +
        metrics.heading / 2
      : (layout.rows.find((row) => row.item === entry)?.top ?? Infinity) +
        metrics.row / 2;
  while (target > 0 && center < position(entries[target - 1])) target--;
  while (target < entries.length - 1 && center > position(entries[target + 1]))
    target++;
  if (startsInUpcoming && entries.includes(boundary))
    target = Math.min(target, entries.indexOf(boundary) - 1);
  if (target === old) return entries;
  const next = entries.slice();
  next.splice(old, 1);
  next.splice(target, 0, item);
  return next;
}

function ellipsize(
  ctx: CanvasRenderingContext2D,
  value: string,
  width: number,
) {
  if (width <= 0) return "";
  if (ctx.measureText(value).width <= width) return value;
  if (ctx.measureText("…").width > width) return "";
  const chars = Array.from(value);
  let low = 0,
    high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(chars.slice(0, mid).join("") + "…").width <= width)
      low = mid;
    else high = mid - 1;
  }
  return chars.slice(0, low).join("") + "…";
}

export function textBounds(
  ctx: CanvasRenderingContext2D,
  item: Track,
  width: number,
  m: Metrics,
  family: string,
) {
  ctx.font = `${0.875 * m.rem}px ${family}`;
  const duration = timestamp(item.duration);
  const durationRight = width - 2 * m.button;
  const durationLeft = durationRight - ctx.measureText(duration).width;
  const textLeft = m.cover + m.gap;
  const textWidth = Math.max(0, durationLeft - m.gap - textLeft);
  return { duration, durationLeft, durationRight, textLeft, textWidth };
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  center: number,
  size: number,
  family: string,
  opacity: number,
) {
  ctx.font = `${size}px ${family}`;
  ctx.textBaseline = "middle";
  ctx.globalAlpha = opacity;
  ctx.fillText(value, x, center);
  ctx.globalAlpha = 1;
}

function dots(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  grip: boolean,
  opacity: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.globalAlpha = opacity;
  ctx.lineWidth = 2;
  for (const dx of grip ? [-3, 3] : [-7, 0, 7]) {
    for (const dy of grip ? [-7, 0, 7] : [0]) {
      ctx.beginPath();
      ctx.arc(dx, dy, 1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function paintRow(
  ctx: CanvasRenderingContext2D,
  row: PaintRow,
  width: number,
  m: Metrics,
  family: string,
  color: string,
  image: HTMLImageElement | undefined,
  hover: number,
) {
  const { y, clipTop, clipBottom, item } = row;
  if (!rowIsVisible(row, m)) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, clipTop, width, clipBottom - clipTop);
  ctx.clip();
  ctx.fillStyle = ctx.strokeStyle = color;
  if (hover > 0) {
    ctx.globalAlpha = 0.1 * hover;
    ctx.beginPath();
    ctx.roundRect(0, y, width, m.row, m.radius);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (image?.complete && image.naturalWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, y, m.cover, m.cover, m.radius);
    ctx.clip();
    ctx.drawImage(image, 0, y, m.cover, m.cover);
    ctx.restore();
  }
  const bounds = textBounds(ctx, item, width, m, family);
  const center = y + m.row / 2;
  // Match the original 24px/20px line boxes, and clip both lines before the duration.
  ctx.save();
  ctx.beginPath();
  ctx.rect(bounds.textLeft, y, bounds.textWidth, m.row);
  ctx.clip();
  ctx.font = `${m.rem}px ${family}`;
  text(
    ctx,
    ellipsize(ctx, item.title, bounds.textWidth),
    bounds.textLeft,
    center - 0.625 * m.rem,
    m.rem,
    family,
    1,
  );
  ctx.font = `${0.875 * m.rem}px ${family}`;
  text(
    ctx,
    ellipsize(ctx, item.artist, bounds.textWidth),
    bounds.textLeft,
    center + 0.75 * m.rem,
    0.875 * m.rem,
    family,
    0.7,
  );
  ctx.restore();
  text(
    ctx,
    bounds.duration,
    bounds.durationLeft,
    center,
    0.875 * m.rem,
    family,
    0.75,
  );
  dots(
    ctx,
    width - 1.5 * m.button + 0.375 * m.rem,
    center,
    19,
    true,
    row.draggable ? 1 : 0.3,
  );
  dots(ctx, width - 0.5 * m.button, center, 22, false, 1);
  ctx.restore();
}

export function paintHeading(
  ctx: CanvasRenderingContext2D,
  heading: ReturnType<typeof headingAt>,
  width: number,
  m: Metrics,
  family: string,
  color: string,
) {
  if (heading.opacity <= 0) return;
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = color;
  text(
    ctx,
    heading.title,
    0,
    heading.top + (m.heading - m.rem / 4 - 1) / 2,
    1.25 * m.rem,
    family,
    heading.opacity,
  );
  ctx.globalAlpha = 0.4 * heading.opacity;
  ctx.fillRect(0, heading.top + m.heading - 1, width, 1);
  ctx.restore();
}
