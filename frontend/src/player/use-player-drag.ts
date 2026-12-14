import { useEffect, useEffectEvent, useRef } from "react";
import { animate, useMotionValue } from "motion/react";

export function usePlayerDrag(
  mobile: boolean,
  fullscreen: boolean,
  reduced: boolean,
  change: (open: boolean) => void,
) {
  const bar = useRef<HTMLDivElement>(null);
  const progress = useMotionValue(fullscreen ? 1 : 0);
  const commit = useEffectEvent(change);

  useEffect(() => {
    const node = bar.current;
    const target = fullscreen ? 1 : 0;
    if (!node) return;

    function settle() {
      animate(progress, target, {
        duration: reduced ? 0 : mobile ? 0.4 : 0.5,
        ease: mobile ? [0.22, 1, 0.36, 1] : [0.32, 0, 0.16, 1],
      });
    }

    settle();
    if (!mobile) return () => progress.stop();
    let start: Touch | undefined;
    let dragging = false;
    let initial = 0;
    let travel = 1;
    let lastY = 0;
    let lastTime = 0;
    let velocity = 0;

    function cancel() {
      if (dragging) settle();
      start = undefined;
      dragging = false;
    }

    function begin(event: TouchEvent) {
      if (!window.matchMedia("(pointer: coarse)").matches) return;
      if (event.touches.length !== 1) return cancel();
      if (
        event.target instanceof Element &&
        event.target.closest("[data-scroll-panel], input")
      )
        return;
      start = event.touches[0];
      travel = Math.max(1, node!.getBoundingClientRect().top);
      lastY = start.clientY;
      lastTime = event.timeStamp;
      velocity = 0;
    }

    function move(event: TouchEvent) {
      if (!start) return;
      const touch = event.touches[0];
      const distance = start.clientY - touch.clientY;
      if (!dragging) {
        if (Math.abs(distance) < 5) return;
        if (Math.abs(touch.clientX - start.clientX) > Math.abs(distance))
          return cancel();
        progress.stop();
        initial = progress.get();
        dragging = true;
      }
      if (event.cancelable) event.preventDefault();
      progress.set(Math.min(1, Math.max(0, initial + distance / travel)));
      const elapsed = event.timeStamp - lastTime;
      if (elapsed >= 12) {
        velocity = (lastY - touch.clientY) / elapsed;
        lastY = touch.clientY;
        lastTime = event.timeStamp;
      }
    }

    function end(event: TouchEvent) {
      start = undefined;
      if (!dragging) return;
      dragging = false;
      const flick =
        event.timeStamp - lastTime < 90 && Math.abs(velocity) > 0.45;
      const open = flick ? velocity > 0 : progress.get() > 0.5;
      if (open === fullscreen) settle();
      else commit(open);
    }

    node.addEventListener("touchstart", begin, { passive: true });
    node.addEventListener("touchmove", move, { passive: false });
    node.addEventListener("touchend", end);
    node.addEventListener("touchcancel", cancel);
    return () => {
      progress.stop();
      node.removeEventListener("touchstart", begin);
      node.removeEventListener("touchmove", move);
      node.removeEventListener("touchend", end);
      node.removeEventListener("touchcancel", cancel);
    };
  }, [fullscreen, mobile, progress, reduced]);

  return { bar, progress };
}
