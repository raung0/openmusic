import { useSidebar } from "@/components/ui/sidebar";
import { matchPath, useLocation, useNavigate } from "react-router";
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import { useReducedMotion } from "@/components/reduced-motion";
import { useSwipeable, type SwipeEventData } from "react-swipeable";

import { useRef, useLayoutEffect } from "react";
import { tabs as mobileLinks } from "./navigation";
export function PageContent({
  renderPage,
}: {
  renderPage: (path?: string) => React.ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isMobile, openMobile } = useSidebar();
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const mainRef = useRef<HTMLElement | null>(null);
  const swipeAllowed = useRef(false);
  const index = mobileLinks.findIndex(({ path }) =>
    matchPath(path, location.pathname),
  );
  const previousIndex = useRef(index);

  useLayoutEffect(() => {
    swipeAllowed.current = false;
    const from = previousIndex.current;
    previousIndex.current = index;
    const width = mainRef.current?.clientWidth ?? 0;
    if (
      !isMobile ||
      reduceMotion ||
      from === -1 ||
      index === -1 ||
      from === index
    ) {
      x.jump(0);
      return;
    }
    x.jump(x.get() + (index - from) * width);
    animate(x, 0, { duration: 0.2, ease: "easeOut" });
  }, [index, isMobile, reduceMotion, x]);

  const canSwipe = (data: SwipeEventData) => {
    const target = data.event.target;
    return (
      isMobile &&
      !openMobile &&
      index !== -1 &&
      data.initial[0] > 24 &&
      !(
        target instanceof Element &&
        target.closest(
          "a, button, input, textarea, select, [contenteditable], [data-no-page-swipe]",
        )
      )
    );
  };

  const handlers = useSwipeable({
    delta: 10,
    onSwipeStart: (data) => {
      swipeAllowed.current = canSwipe(data) && data.absX > data.absY;
      if (swipeAllowed.current) x.stop();
    },
    onSwiping: (data) => {
      if (!swipeAllowed.current) return;
      const direction = data.deltaX < 0 ? 1 : -1;
      x.set(mobileLinks[index + direction] ? data.deltaX : data.deltaX * 0.15);
    },
    onSwiped: (data) => {
      if (!swipeAllowed.current) return;
      swipeAllowed.current = false;
      const direction = data.deltaX < 0 ? 1 : -1;
      const next = mobileLinks[index + direction];
      if (next && data.absX > 80 && data.absX > data.absY) navigate(next.path);
      else animate(x, 0, { duration: reduceMotion ? 0 : 0.2 });
    },
  });

  return (
    <main
      {...handlers}
      ref={(node) => {
        mainRef.current = node;
        handlers.ref(node);
      }}
      className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-neutral-100 text-black dark:bg-[#151515] dark:text-white"
      style={{ touchAction: "pan-y" }}
    >
      {isMobile && index !== -1 ? (
        <motion.div style={{ x }} className="relative h-full">
          {mobileLinks.map((page, pageIndex) => {
            const offset = pageIndex - index;
            return (
              <div
                key={page.path}
                className={
                  offset === 0
                    ? "min-h-full p-6 pb-24"
                    : "absolute inset-0 p-6 pb-24"
                }
                style={{ left: `${offset * 100}%`, right: `${-offset * 100}%` }}
                aria-hidden={offset !== 0 ? true : undefined}
                inert={offset !== 0}
              >
                {offset === 0 ? renderPage() : renderPage(page.path)}
              </div>
            );
          })}
        </motion.div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={isMobile || reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: isMobile || reduceMotion ? 1 : 0 }}
            transition={{ duration: isMobile || reduceMotion ? 0 : 0.15 }}
            className="p-6"
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      )}
    </main>
  );
}
