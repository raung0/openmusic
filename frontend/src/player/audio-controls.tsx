import { Popover } from "@base-ui/react/popover";
import { Slider } from "@base-ui/react/slider";
import {
  GripVertical,
  Group,
  Speaker,
  Volume2,
  VolumeX,
  Play,
  Pause,
  SkipForward,
} from "lucide-react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useDragControls,
} from "motion/react";
import { useId, useRef, useState } from "react";
import { useReducedMotion } from "@/components/reduced-motion";

import { peakVolume, type Levels, type SetVolume } from "./use-outputs";

import type { Track } from "./player-data";

type OutputPlayback = { track: Track; playing: boolean; canSkip: boolean };

type Popup = "volume" | "output" | null;

function VolumeSlider({
  devices,
  levels,
  setVolume,
  vertical = false,
}: {
  devices: string[];
  levels: Levels;
  setVolume: SetVolume;
  vertical?: boolean;
}) {
  const value = Math.round(peakVolume(devices, levels));
  const label = vertical ? "Master" : devices.length > 1 ? "Group" : devices[0];
  const button =
    "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-current/15 active:bg-current/25";
  return (
    <div
      className={`flex items-center gap-1 ${vertical ? "h-full flex-col-reverse" : "min-w-0 flex-1"}`}
    >
      <button
        className={button}
        aria-label={`${value ? "Mute" : "Unmute"} ${label}`}
        onClick={() => setVolume(devices, "mute")}
      >
        <VolumeX size={25} />
      </button>
      <Slider.Root
        data-volume-slider
        value={value}
        onValueChange={(next) => setVolume(devices, next)}
        orientation={vertical ? "vertical" : "horizontal"}
        className="min-h-0 min-w-0 flex-1"
      >
        <Slider.Control
          className={`group flex touch-none items-center justify-center select-none ${vertical ? "h-full w-9" : "h-8 w-full"}`}
        >
          <Slider.Track
            className={`relative rounded-full bg-current/35 ${vertical ? "h-full w-1.5" : "h-1.5 w-full"}`}
          >
            <Slider.Indicator className="rounded-full bg-current" />
            <Slider.Thumb
              aria-label={`${label} volume`}
              aria-valuetext={`${value}%`}
              className="size-3.5 rounded-full bg-current shadow-sm transition-[scale] group-hover:scale-115 focus-within:ring-2 focus-within:ring-current/60 data-dragging:scale-125 motion-reduce:transition-none"
            />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <button
        className={button}
        aria-label={`Maximize ${label} volume`}
        onClick={() => setVolume(devices, 100)}
      >
        <Volume2 size={25} />
      </button>
    </div>
  );
}

type SpeakerRowProps = {
  name: string;
  levels: Levels;
  setVolume: SetVolume;
  selected: boolean;
  active: boolean;
  select: () => void;
  pick: () => void;
  drag: (x: number, y: number, drop: boolean) => void;
  setGroupDragging: (dragging: boolean) => void;
};

function SpeakerRow({
  name,
  levels,
  setVolume,
  selected,
  active,
  select,
  pick,
  drag,
  setGroupDragging,
}: SpeakerRowProps) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  return (
    <motion.div
      layout="position"
      layoutId={name}
      drag
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragSnapToOrigin
      onDragStart={() => {
        setDragging(true);
        setGroupDragging(true);
      }}
      onDrag={(_, info) => drag(info.point.x, info.point.y, false)}
      onDragEnd={(event, info) => {
        setDragging(false);
        setGroupDragging(false);
        if (event.type === "pointercancel") drag(-1, -1, true);
        else drag(info.point.x, info.point.y, true);
      }}
      whileDrag={{ scale: 1.025, boxShadow: "0 8px 26px #0003" }}
      className={`relative flex items-center gap-1 rounded-xl ${dragging ? "pointer-events-none z-20 bg-neutral-100 dark:bg-neutral-800" : ""}`}
    >
      <button
        aria-label={`Group ${name}`}
        aria-pressed={selected}
        title="Drag onto another speaker to group, or outside all groups to separate"
        className="flex h-11 w-8 shrink-0 touch-none items-center justify-center rounded-lg hover:bg-current/10 aria-pressed:bg-current/25 enabled:cursor-grab active:cursor-grabbing"
        onPointerDown={(event) => controls.start(event)}
        onClick={(event) => {
          if (event.detail === 0) pick();
        }}
      >
        <GripVertical size={23} strokeWidth={1.6} />
      </button>
      <div className="min-w-0 flex-1">
        <button
          aria-pressed={active}
          onClick={select}
          className="block w-full cursor-pointer truncate text-left"
        >
          {name}
        </button>
        <VolumeSlider devices={[name]} levels={levels} setVolume={setVolume} />
      </div>
    </motion.div>
  );
}

type SpeakerListProps = {
  outputPlayback: Record<string, OutputPlayback>;
  controlOutput: (name: string, action: "toggle" | "next") => void;
  groups: string[][];
  setGroups: (groups: string[][]) => void;
  active: string;
  setActive: (name: string) => void;
  levels: Levels;
  setVolume: SetVolume;
};

function SpeakerList({
  groups,
  setGroups,
  active,
  setActive,
  levels,
  setVolume,
  outputPlayback,
  controlOutput,
}: SpeakerListProps) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [target, setTarget] = useState<string>();
  const [insertAt, setInsertAt] = useState<number>();
  const [separating, setSeparating] = useState<string>();
  const [draggingGroup, setDraggingGroup] = useState<string>();
  const reduced = useReducedMotion();

  function move(name: string, destination: string[]) {
    setPicked(null);
    if (destination.includes(name)) return;
    setGroups(
      groups
        .map((group) =>
          group === destination
            ? [...group, name]
            : group.filter((device) => device !== name),
        )
        .filter((group) => group.length),
    );
  }

  function ungroup(group: string[]) {
    setPicked(null);
    setGroups(
      groups.flatMap((other) =>
        other === group ? group.map((name) => [name]) : [other],
      ),
    );
  }

  function dragSpeaker(
    name: string,
    group: string[],
    x: number,
    y: number,
    drop: boolean,
  ) {
    const hit = document.elementFromPoint(x, y);
    const container = list.current;
    const cards = container
      ? Array.from(
          container.querySelectorAll<HTMLElement>("[data-speaker-group]"),
        )
      : [];
    let slot: number | undefined;
    if (hit && container?.contains(hit)) {
      for (const [index, card] of cards.entries()) {
        const bounds = card.getBoundingClientRect();
        if (y <= bounds.top + 14) {
          slot = index;
          break;
        }
        if (y < bounds.bottom - 14) break;
        if (index === cards.length - 1) slot = cards.length;
      }
    }
    const key =
      slot === undefined
        ? hit?.closest<HTMLElement>("[data-speaker-group]")?.dataset
            .speakerGroup
        : undefined;
    const destination = groups.find(
      (other) => other[0] === key && other !== group,
    );
    const separate = hit && !key && slot === undefined && group.length > 1;
    setTarget(drop ? undefined : destination?.[0]);
    setInsertAt(drop ? undefined : slot);
    setSeparating(!drop && separate ? name : undefined);
    if (!drop) return;
    if (destination) move(name, destination);
    else if (slot !== undefined || separate) {
      setPicked(null);
      const next = groups.map((other) =>
        other.filter((device) => device !== name),
      );
      next.splice(slot ?? groups.indexOf(group) + 1, 0, [name]);
      setGroups(next.filter((other) => other.length));
    }
  }

  return (
    <LayoutGroup id={id}>
      <motion.div
        ref={list}
        layoutScroll
        className="grid max-h-[min(75dvh,var(--available-height))] gap-2.5 overflow-y-auto overscroll-contain p-3 sm:p-4"
      >
        {groups.map((group, index) => {
          const playback = outputPlayback[group[0]];
          const label = group.join(", ");
          return (
            <motion.div
              key={group[0]}
              data-speaker-group={group[0]}
              layout
              onClick={(event) => {
                if (
                  event.target instanceof Element &&
                  event.target.closest("button, [data-volume-slider]")
                )
                  return;
                setActive(group[0]);
              }}
              initial={{ opacity: 0, y: reduced ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: reduced ? 0 : 0.22,
                delay: reduced ? 0 : index * 0.035,
                layout: { duration: reduced ? 0 : 0.28 },
              }}
              className={`relative isolate grid cursor-pointer gap-3 rounded-xl bg-neutral-100 px-2 py-3 text-neutral-950 ring-inset sm:px-3 dark:bg-neutral-800 dark:text-white ${draggingGroup === group[0] ? "z-20" : group.includes(active) ? "z-10" : ""} ${
                target === group[0] ? "ring-2 ring-current" : ""
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-xl"
              >
                <img
                  src={playback.track.cover}
                  alt=""
                  className="size-full scale-125 object-cover blur-xl"
                />
                <div className="absolute inset-0 bg-white/85 dark:bg-black/60" />
              </div>
              <div className="flex min-w-0 items-center gap-2 pl-1">
                <img
                  src={playback.track.cover}
                  alt=""
                  className="size-10 shrink-0 rounded-md object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{playback.track.title}</div>
                  <div className="truncate text-xs opacity-80">
                    {playback.track.artist}
                  </div>
                </div>
                <button
                  aria-label={`${playback.playing ? "Pause" : "Play"} ${label}`}
                  onClick={() => controlOutput(group[0], "toggle")}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-current/10 dark:hover:bg-white/20"
                >
                  {playback.playing ? <Pause size={22} /> : <Play size={22} />}
                </button>
                <button
                  aria-label={`Next track on ${label}`}
                  disabled={!playback.canSkip}
                  onClick={() => controlOutput(group[0], "next")}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full enabled:hover:bg-current/10 disabled:opacity-40 dark:enabled:hover:bg-white/20"
                >
                  <SkipForward size={22} />
                </button>
              </div>
              {group.includes(active) && (
                <motion.div
                  layoutId="active-output"
                  transition={{ duration: reduced ? 0 : 0.22, ease: "easeOut" }}
                  className="pointer-events-none absolute inset-0 z-30 rounded-xl border border-current"
                />
              )}
              {(insertAt === index ||
                (insertAt === groups.length &&
                  index === groups.length - 1)) && (
                <motion.div
                  layoutId="insert-line"
                  transition={{ duration: reduced ? 0 : 0.12 }}
                  className={`pointer-events-none absolute inset-x-1 z-30 h-0.5 rounded-full bg-current ${insertAt === index ? "-top-1.5" : "-bottom-1.5"}`}
                />
              )}
              {group.length > 1 && (
                <motion.div
                  layout="position"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-center gap-1"
                >
                  <button
                    aria-label={`Ungroup ${group.join(", ")}`}
                    title="Ungroup speakers"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-current/10"
                    onClick={() => ungroup(group)}
                  >
                    <Group size={24} />
                  </button>
                  <VolumeSlider
                    devices={group}
                    levels={levels}
                    setVolume={setVolume}
                  />
                </motion.div>
              )}
              {group.map((name) => (
                <SpeakerRow
                  key={name}
                  name={name}
                  levels={levels}
                  setVolume={setVolume}
                  selected={picked === name}
                  active={group.includes(active)}
                  select={() => setActive(name)}
                  pick={() => (picked ? move(picked, group) : setPicked(name))}
                  drag={(x, y, drop) => dragSpeaker(name, group, x, y, drop)}
                  setGroupDragging={(dragging) =>
                    setDraggingGroup(dragging ? group[0] : undefined)
                  }
                />
              ))}
            </motion.div>
          );
        })}
      </motion.div>
      <AnimatePresence>
        {separating && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.14 }}
            className="pointer-events-none absolute inset-x-4 bottom-3 z-30 rounded-xl bg-white px-3 py-2 text-center text-sm text-neutral-950 shadow-sm"
          >
            Release to separate {separating}
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}

export function AudioControls({
  popup,
  setPopup,
  buttonClass,
  outputs,
}: {
  outputs: SpeakerListProps & { devices: string[] };
  popup: Popup;
  setPopup: (popup: Popup) => void;
  buttonClass: string;
}) {
  const { devices, levels, setVolume } = outputs;

  return (["volume", "output"] as const).map((type) => {
    const vertical = type === "volume";
    const label = vertical ? "Volume" : "Audio output";
    return (
      <Popover.Root
        key={type}
        open={popup === type}
        onOpenChange={(open) => {
          if (open || popup === type) setPopup(open ? type : null);
        }}
      >
        <Popover.Trigger
          aria-label={label}
          className={`${buttonClass} data-popup-open:bg-current/20`}
        >
          {vertical ? (
            peakVolume(devices, levels) ? (
              <Volume2 />
            ) : (
              <VolumeX />
            )
          ) : (
            <Speaker />
          )}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner
            side="top"
            sideOffset={10}
            align={vertical ? "center" : "end"}
            collisionPadding={10}
            className="z-50"
          >
            <Popover.Popup
              aria-label={label}
              className={`animated-popup rounded-3xl bg-white text-neutral-950 shadow-[0_3px_12px_#0003] outline-none dark:bg-neutral-950 dark:text-white ${
                vertical
                  ? "h-[min(16rem,var(--available-height))] w-14 p-2.5"
                  : "w-[min(28rem,calc(100vw-1.5rem))] select-none"
              }`}
            >
              {vertical ? (
                <VolumeSlider
                  vertical
                  devices={devices}
                  levels={levels}
                  setVolume={setVolume}
                />
              ) : (
                <SpeakerList {...outputs} />
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    );
  });
}
