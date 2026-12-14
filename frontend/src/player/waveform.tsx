import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { motion } from "motion/react";
import { timestamp, type Timeline } from "./timeline";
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
  const [seekPointer, setSeekPointer] = useState<number | null>(null);
  const seekPointerRef = useRef<number | null>(null);
  const [previewTime, setPreviewTime] = useState<number | null>(null);
  const previewRef = useRef<number | null>(null);
  useEffect(() => {
    if (seekPointer === null) return;
    const reset = () => {
      previewRef.current = null;
      seekPointerRef.current = null;
      setPreviewTime(null);
      setSeekPointer(null);
    };
    const finish = (event: PointerEvent) => {
      if (event.pointerId !== seekPointer) return;
      if (event.type === "pointerup" && previewRef.current !== null)
        seek(previewRef.current);
      reset();
    };
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", finish, true);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", finish, true);
      window.removeEventListener("blur", reset);
    };
  }, [seekPointer, seek]);
  const displayTime = previewTime ?? time;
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
    fill.currentTime = displayTime * 1000;
    if (previewTime === null && playing && displayTime < track.duration)
      fill.play();
    else fill.pause();
  }, [playing, displayTime, previewTime, track.duration]);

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
        value={displayTime}
        aria-label="Seek"
        aria-valuetext={timestamp(displayTime)}
        data-seeking={seekPointer !== null || undefined}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          seekPointerRef.current = event.pointerId;
          setSeekPointer(event.pointerId);
        }}
        onChange={(event) => {
          const value = event.target.valueAsNumber;
          if (seekPointerRef.current === null) seek(value);
          else {
            previewRef.current = value;
            setPreviewTime(value);
          }
        }}
        className="seek-input absolute inset-0 size-full cursor-pointer opacity-0 outline-none"
      />
      <div className="seek-times mt-1 flex justify-between text-base tabular-nums opacity-90">
        <motion.span
          layout={scalable ? "position" : false}
          layoutDependency={layoutDependency}
        >
          {timestamp(displayTime)}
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
