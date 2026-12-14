import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Timeline } from "./timeline";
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
      className="relative h-full w-full overflow-y-auto overscroll-contain mask-[linear-gradient(transparent,black_18%,black_82%,transparent)] select-none motion-safe:scroll-smooth before:block before:h-1/2 after:block after:h-1/2 [scrollbar-width:none]"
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
