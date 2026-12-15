import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { motion } from "motion/react";
import { useReducedMotion } from "@/components/reduced-motion";
import { Link, matchPath, useLocation } from "react-router";
import { tabs as mobileLinks } from "./navigation";
const mobileButtonClass = "h-16 flex-col gap-1 text-xs [&>svg]:size-6";

export function MobileNavigation({ fullscreen }: { fullscreen: boolean }) {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();

  return (
    <nav
      inert={fullscreen}
      aria-label="Mobile navigation"
      onContextMenu={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest("button, a")
        )
          event.preventDefault();
      }}
      className="mobile-navigation isolate grid box-border h-(--nav-height) shrink-0 grid-cols-4 bg-white p-2 text-neutral-950 dark:bg-black dark:text-neutral-50 md:hidden"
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
            className={`${mobileButtonClass} relative !bg-transparent transition-colors hover:!bg-transparent active:not-aria-[haspopup]:translate-none ${isActive ? "text-white dark:text-black" : ""}`}
            render={
              <Link to={path} aria-current={isActive ? "page" : undefined} />
            }
          >
            {isActive && (
              <motion.div
                layoutId="mobile-navigation-indicator"
                transition={{ duration: reduceMotion ? 0 : 0.2 }}
                className="pointer-events-none absolute inset-0 rounded-lg bg-black dark:bg-white"
              />
            )}
            <Icon className="relative" />
            <span className="relative">{title}</span>
          </Button>
        );
      })}
    </nav>
  );
}
