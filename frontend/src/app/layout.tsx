import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useState } from "react";
import { matchPath, useLocation } from "react-router";
import { PlayerControls } from "@/player/player-controls";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTouchFeedback } from "@/hooks/use-touch-feedback";
import { useViewportHeight } from "@/hooks/use-viewport-height";
import { pages } from "./navigation";
import { AppSidebar } from "./app-sidebar";
import { PageContent } from "./page-content";
import { MobileNavigation } from "./mobile-navigation";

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
    pages.find((page) => matchPath(page.path, pathname))?.kind ===
      "dedicated" || !!matchPath("/settings/:section", pathname);
  const hideDock = isMobile && dedicated && !fullscreen;

  useTouchFeedback();
  const viewportHeight = useViewportHeight();

  return (
    <div
      className="flex h-dvh w-full flex-col overflow-hidden"
      style={{ height: viewportHeight }}
    >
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

          <MobileNavigation fullscreen={fullscreen} />
        </div>
      </SidebarProvider>
    </div>
  );
}
