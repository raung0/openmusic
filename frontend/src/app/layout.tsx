import { SidebarProvider, SidebarInset, SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { AppSidebar } from "../components/app-sidebar"
import { Button } from "@/components/ui/button"
import { Link, matchPath, useLocation, useNavigate } from "react-router"
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react"
import { useSwipeable, type SwipeEventData } from "react-swipeable"
import { useLayoutEffect, useRef } from "react"
import { navigation } from "./navigation"

const mobileLinks = [navigation.home, navigation.search, navigation.library]
const mobileButtonClass = "h-16 flex-col gap-1 text-xs [&>svg]:size-6"
const swipePages = Object.values(navigation)

function PageContent({ renderPage }: { renderPage: (path?: string) => React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { isMobile, openMobile } = useSidebar()
  const reduceMotion = useReducedMotion()
  const x = useMotionValue(0)
  const mainRef = useRef<HTMLElement | null>(null)
  const swipeAllowed = useRef(false)
  const index = swipePages.findIndex(({ path }) => matchPath(path, location.pathname))

  useLayoutEffect(() => {
    x.stop()
    x.set(0)
  }, [location.pathname, x])

  const canSwipe = (data: SwipeEventData) => {
    const target = data.event.target
    return isMobile && !openMobile && index !== -1 && data.initial[0] > 24 &&
      !(target instanceof Element && target.closest("a, button, input, textarea, select, [contenteditable], [data-no-page-swipe]"))
  }

  const handlers = useSwipeable({
    delta: 10,
    onSwipeStart: (data) => {
      swipeAllowed.current = canSwipe(data) && data.absX > data.absY
      if (swipeAllowed.current) x.stop()
    },
    onSwiping: (data) => {
      if (!swipeAllowed.current) return
      const direction = data.deltaX < 0 ? 1 : -1
      x.set(swipePages[index + direction] ? data.deltaX : data.deltaX * 0.15)
    },
    onSwiped: (data) => {
      if (!swipeAllowed.current) return
      swipeAllowed.current = false
      const direction = data.deltaX < 0 ? 1 : -1
      const next = swipePages[index + direction]
      const width = mainRef.current?.clientWidth ?? 0
      const shouldNavigate = next && width > 0 && data.absX > 80 && data.absX > data.absY
      animate(x, shouldNavigate ? -direction * width : 0, {
        duration: reduceMotion ? 0 : 0.2,
        onComplete: () => { if (shouldNavigate) navigate(next.path) },
      })
    },
  })

  return (
    <main
      {...handlers}
      ref={(node) => { mainRef.current = node; handlers.ref(node) }}
      className="relative flex-1 overflow-hidden bg-white text-black dark:bg-black dark:text-white"
      style={{ touchAction: "pan-y" }}
    >
      {isMobile ? (
        <motion.div style={{ x }} className="relative h-full">
          {[-1, 0, 1].map((offset) => {
            const page = swipePages[index + offset]
            if (!page && offset !== 0) return null
            return (
              <div
                key={offset}
                className={offset === 0 ? "min-h-full p-6 pb-24" : "absolute inset-0 p-6 pb-24"}
                style={{ left: `${offset * 100}%`, right: `${-offset * 100}%` }}
                aria-hidden={offset !== 0 ? true : undefined}
                inert={offset !== 0}
              >
                {offset === 0 ? renderPage() : renderPage(page.path)}
              </div>
            )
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
  )
}

export default function Layout({ renderPage }: { renderPage: (path?: string) => React.ReactNode }) {
  const { pathname } = useLocation()
  const reduceMotion = useReducedMotion()
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PageContent renderPage={renderPage} />
      </SidebarInset>
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t bg-neutral-100 p-2 text-neutral-950 dark:bg-neutral-900 dark:text-neutral-50 md:hidden">
        <SidebarTrigger className={`${mobileButtonClass} w-full`} aria-label="Open sidebar">
          <span>Menu</span>
        </SidebarTrigger>
        {mobileLinks.map(({ title, path, icon: Icon }) => {
          const isActive = !!matchPath(path, pathname)
          return (
            <Button
              key={path}
              variant="ghost"
              className={`${mobileButtonClass} relative isolate !bg-transparent hover:!bg-transparent ${isActive ? "!text-white dark:!text-neutral-950" : ""}`}
              render={<Link to={path} aria-current={isActive ? "page" : undefined} />}
            >
              {isActive && (
                <motion.div
                  layoutId="mobile-navigation-indicator"
                  transition={{ duration: reduceMotion ? 0 : 0.2 }}
                  className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-black dark:bg-white"
                />
              )}
              <Icon />
              <span>{title}</span>
            </Button>
          )
        })}
      </nav>
    </SidebarProvider>
  )
}
