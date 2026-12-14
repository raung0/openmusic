import { useEffect } from "react";
export function useTouchFeedback() {
  useEffect(() => {
    const pressed = new Map<number, { target: HTMLElement; started: number }>();
    const timers = new Map<HTMLElement, number>();
    const clear = (id: number) => {
      const entry = pressed.get(id);
      if (!entry) return;
      pressed.delete(id);
      const { target, started } = entry;
      if ([...pressed.values()].some((item) => item.target === target)) return;
      const timer = window.setTimeout(
        () => {
          timers.delete(target);
          delete target.dataset.touchPressed;
        },
        Math.max(0, 180 - (performance.now() - started)),
      );
      timers.set(target, timer);
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch" || !(event.target instanceof Element))
        return;
      const target = event.target.closest<HTMLElement>(
        ".mobile-navigation > button, .mobile-navigation > a, .player-transport > button, .player-tools button, .player-modes button, .player-close",
      );
      if (!target || target.matches(":disabled")) return;
      window.clearTimeout(timers.get(target));
      timers.delete(target);
      pressed.set(event.pointerId, { target, started: performance.now() });
      target.dataset.touchPressed = "";
    };
    const onUp = (event: PointerEvent) => clear(event.pointerId);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      for (const { target } of pressed.values())
        delete target.dataset.touchPressed;
      for (const [target, timer] of timers) {
        window.clearTimeout(timer);
        delete target.dataset.touchPressed;
      }
    };
  }, []);
}
