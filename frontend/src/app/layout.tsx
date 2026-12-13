import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { AppSidebar } from "../components/app-sidebar";
import { PlayerControls } from "../components/player-controls";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { Link, matchPath, useLocation, useNavigate } from "react-router";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { useSwipeable, type SwipeEventData } from "react-swipeable";
import { useLayoutEffect, useRef, useState } from "react";
import { pages, tabs as mobileLinks } from "./navigation";

const mobileButtonClass = "h-16 flex-col gap-1 text-xs [&>svg]:size-6";

function PageContent({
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

export default function Layout({
  renderPage,
}: {
  renderPage: (path?: string) => React.ReactNode;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  const [panelHost, setPanelHost] = useState<HTMLDivElement | null>(null);
  const { pathname } = useLocation();
  const isMobile = useIsMobile();
  const dedicated =
    pages.find((page) => matchPath(page.path, pathname))?.kind === "dedicated";
  const hideDock = isMobile && dedicated && !fullscreen;
  const reduceMotion = useReducedMotion();
  const base_container = (
    <SidebarProvider className="min-h-0 flex-1 flex-col">
      <div inert={fullscreen} className="relative flex min-h-0 flex-1">
        <AppSidebar />
        <SidebarInset className="min-h-0 min-w-0">
          <PageContent renderPage={renderPage} />
        </SidebarInset>
        <div ref={setPanelHost} className="hidden shrink-0 md:flex" />
      </div>
      <div
        inert={hideDock}
        className={`player-dock flex w-full shrink-0 flex-col transition-[margin-bottom] duration-300 ease-in-out motion-reduce:transition-none ${hideDock ? "mb-[calc(-1*(var(--bar-height)+var(--nav-height)))]" : "mb-0"}`}
      >
        <PlayerControls
          fullscreen={fullscreen}
          setFullscreen={setFullscreen}
          panelHost={panelHost}
        />
        <nav
          inert={fullscreen}
          aria-label="Mobile navigation"
          className="isolate grid box-border h-(--nav-height) shrink-0 grid-cols-4 bg-white p-2 text-neutral-950 dark:bg-black dark:text-neutral-50 md:hidden"
        >
          <SidebarTrigger
            className={`${mobileButtonClass} w-full`}
            aria-label="Open sidebar"
          >
            <span>Menu</span>
          </SidebarTrigger>
          {mobileLinks.map(({ title, path, icon: Icon }) => {
            const isActive = !!matchPath(path, pathname);
            return (
              <Button
                key={path}
                variant="ghost"
                className={`${mobileButtonClass} relative !bg-transparent transition-colors hover:!bg-transparent active:not-aria-[haspopup]:translate-none`}
                render={
                  <Link
                    to={path}
                    aria-current={isActive ? "page" : undefined}
                  />
                }
              >
                {isActive && (
                  <motion.div
                    layoutId="mobile-navigation-indicator"
                    transition={{ duration: reduceMotion ? 0 : 0.2 }}
                    className="pointer-events-none absolute inset-0 z-10 rounded-lg bg-white mix-blend-difference"
                  />
                )}
                <Icon />
                <span>{title}</span>
              </Button>
            );
          })}
        </nav>
      </div>
    </SidebarProvider>
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden">
      {base_container}
    </div>
  );
}
