import { useEffect, useRef, useState } from "react";
import {
  initialHistory,
  initialQueue,
  tracks,
  type Track,
} from "./player-data";

type Session = {
  order: Track[];
  suggestions: Track[];
  cursor: number;
  original: Track[] | null;
  index: number;
  position: number;
  playing: boolean;
  autoplay: boolean;
  repeat: boolean;
  crossfade: boolean;
};

function suggestionsFrom(cursor: number) {
  return Array.from({ length: 7 }, (_, offset) => ({
    ...tracks[(cursor + offset) % tracks.length],
    queueId: -(cursor + offset + 1),
  }));
}

function initialSession(playing: boolean): Session {
  const suggestions = suggestionsFrom(initialQueue.length);
  return {
    order: [...initialHistory, ...initialQueue],
    original: null,
    index: initialHistory.length,
    position: 0,
    suggestions,
    cursor: initialQueue.length + suggestions.length,
    playing,
    autoplay: true,
    repeat: false,
    crossfade: false,
  };
}

function consume(session: Session, item: Track) {
  const suggestions = session.suggestions.filter((other) => other !== item);
  if (suggestions.length) return { suggestions, cursor: session.cursor };
  const next = suggestionsFrom(session.cursor);
  return { suggestions: next, cursor: session.cursor + next.length };
}

function advance(session: Session, elapsed: number): Session {
  if (!session.playing) return session;
  const { repeat, autoplay } = session;
  let { order } = session;
  let index = session.index;
  let position = session.position + elapsed;
  while (position >= order[index].duration) {
    const duration = order[index].duration;
    if (repeat) {
      position %= duration;
      break;
    }
    if (index === order.length - 1) {
      if (!autoplay || session.suggestions.length === 0)
        return { ...session, index, position: duration, playing: false };
      const next = session.suggestions[0];
      order = [...order, next];
      session = { ...session, ...consume(session, next), order };
    }
    position -= duration;
    index++;
  }
  return { ...session, index, position };
}

function shuffleQueue(session: Session) {
  const { order, original, index } = session;
  const remaining = order.slice(index + 1);
  const history = order.slice(0, index + 1);
  if (original) {
    const restored = original.filter((item) => remaining.includes(item));
    return { order: [...history, ...restored], original: null };
  }
  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
  }
  return { order: [...history, ...remaining], original: order };
}

export function usePlayback(outputs: string[], active: string) {
  const [sessions, setSessions] = useState<Record<string, Session>>(() =>
    Object.fromEntries(
      outputs.map((name, i) => [name, initialSession(i === 0)]),
    ),
  );
  const nextId = useRef(tracks.length);
  const lastTick = useRef<number | null>(null);

  function sync() {
    const now = performance.now();
    const elapsed = (now - (lastTick.current ?? now)) / 1000;
    lastTick.current = now;
    setSessions((previous) =>
      Object.fromEntries(
        Object.entries(previous).map(([name, state]) => [
          name,
          advance(state, elapsed),
        ]),
      ),
    );
  }

  useEffect(() => {
    lastTick.current = performance.now();
    const timer = window.setInterval(sync, 1000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  function regroup(before: string[][], after: string[][]) {
    sync();
    setSessions((previous) =>
      Object.fromEntries(
        after.map(([leader]) => {
          const source = before.find((group) => group.includes(leader))![0];
          return [leader, previous[source]];
        }),
      ),
    );
  }

  const session = sessions[active];
  const { order, index, original } = session;
  const track = order[index];
  const upcoming = order.slice(index + 1);
  const nextTrack =
    upcoming[0] ?? (session.autoplay ? session.suggestions[0] : undefined);
  function update(patch: Partial<Session>) {
    sync();
    setSessions((previous) => ({
      ...previous,
      [active]: { ...previous[active], ...patch },
    }));
  }

  function play(item: Track) {
    if (session.suggestions.includes(item)) {
      const next = order.toSpliced(index + 1, 0, item);
      update({
        ...consume(session, item),
        order: next,
        index: index + 1,
        position: 0,
        playing: true,
        original: original && [...original, item],
      });
      return;
    }
    const target = order.indexOf(item);
    if (target < 0) return;
    const next =
      target > index + 1
        ? [
            ...order.slice(0, index + 1),
            item,
            ...upcoming.filter((other) => other !== item),
          ]
        : order;
    update({
      order: next,
      index: next.indexOf(item),
      position: 0,
      playing: true,
    });
  }

  function editQueue(item: Track, action: "next" | "end" | "remove") {
    const replay = item === track && action === "next";
    const entry = replay ? { ...track, queueId: nextId.current++ } : item;
    const current = item === track && !replay;
    const replacement = current ? (nextTrack ?? order[index - 1]) : track;
    if (!replacement) return;
    const suggested = session.suggestions.includes(item)
      ? item
      : session.suggestions.includes(replacement)
        ? replacement
        : null;
    function edit(items: Track[]) {
      const next = items.filter((other) => other !== entry);
      if (replacement && replacement === suggested) next.push(replacement);
      if (action === "next") next.splice(next.indexOf(track) + 1, 0, entry);
      if (action === "end") next.push(entry);
      return next;
    }
    const next = edit(order);
    update({
      ...(suggested && consume(session, suggested)),
      order: next,
      original: original && edit(original),
      index: next.indexOf(replacement),
      ...(current && { position: 0 }),
    });
  }

  function reorder(items: Track[]) {
    const next = [...order.slice(0, index + 1), ...items];
    update({ order: next, original: original && next });
  }

  function reorderQueue(upcoming: Track[], suggestions: Track[]) {
    sync();
    setSessions((previous) => {
      const state = previous[active];
      const available = state.order.slice(state.index + 1);
      const moved = upcoming.filter((item) => state.suggestions.includes(item));
      const next = [
        ...upcoming.filter(
          (item) => available.includes(item) || moved.includes(item),
        ),
        ...available.filter((item) => !upcoming.includes(item)),
      ];
      const remaining = [
        ...suggestions.filter(
          (item) => state.suggestions.includes(item) && !moved.includes(item),
        ),
        ...state.suggestions.filter(
          (item) => !suggestions.includes(item) && !moved.includes(item),
        ),
      ];
      const replenished =
        moved.length && !remaining.length
          ? suggestionsFrom(state.cursor)
          : remaining;
      const order = [...state.order.slice(0, state.index + 1), ...next];
      const upcomingChanged =
        next.length !== available.length ||
        next.some((item, index) => item !== available[index]);
      return {
        ...previous,
        [active]: {
          ...state,
          order,
          original:
            state.original && (upcomingChanged ? order : state.original),
          suggestions: replenished,
          cursor:
            state.cursor + (replenished !== remaining ? replenished.length : 0),
        },
      };
    });
  }

  function clearSection(section: "history" | "upcoming" | "suggestions") {
    sync();
    setSessions((previous) => {
      const state = previous[active];
      if (section === "suggestions")
        return { ...previous, [active]: { ...state, suggestions: [] } };
      const order =
        section === "history"
          ? state.order.slice(state.index)
          : state.order.slice(0, state.index + 1);
      const original =
        state.original?.filter((item) => order.includes(item)) ?? null;
      return {
        ...previous,
        [active]: {
          ...state,
          order,
          original,
          index: section === "history" ? 0 : state.index,
        },
      };
    });
  }

  function controlOutput(name: string, action: "toggle" | "next") {
    sync();
    setSessions((previous) => {
      const state = previous[name];
      if (!state) return previous;
      if (action === "toggle") {
        return { ...previous, [name]: { ...state, playing: !state.playing } };
      }
      if (state.index + 1 < state.order.length) {
        return {
          ...previous,
          [name]: {
            ...state,
            index: state.index + 1,
            position: 0,
            playing: true,
          },
        };
      }
      const next = state.autoplay ? state.suggestions[0] : undefined;
      if (!next) return previous;
      return {
        ...previous,
        [name]: {
          ...state,
          ...consume(state, next),
          order: [...state.order, next],
          original: state.original && [...state.original, next],
          index: state.index + 1,
          position: 0,
          playing: true,
        },
      };
    });
  }

  const outputPlayback = Object.fromEntries(
    Object.entries(sessions).map(([name, state]) => [
      name,
      {
        track: state.order[state.index],
        playing: state.playing,
        canSkip:
          state.index + 1 < state.order.length ||
          (state.autoplay && state.suggestions.length > 0),
      },
    ]),
  );

  return {
    ...session,
    outputPlayback,
    controlOutput,
    track,
    upcoming,
    nextTrack,
    time: Math.floor(session.position),
    play,
    editQueue,
    reorder,
    reorderQueue,
    clearSection,
    regroup,
    reorderSuggestions: (suggestions: Track[]) => update({ suggestions }),
    shuffled: !!original,
    shuffle: () => update(shuffleQueue(session)),
    setTime: (position: number) => update({ position }),
    setPlaying: (playing: boolean) => update({ playing }),
    setRepeat: (repeat: boolean) => update({ repeat }),
    setAutoplay: (autoplay: boolean) => update({ autoplay }),
    setCrossfade: (crossfade: boolean) => update({ crossfade }),
  };
}
