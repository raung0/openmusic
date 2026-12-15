import { LogOut, PanelLeft, UserPen } from "lucide-react";
import { Link, matchPath, useLocation, useNavigate } from "react-router";
import { motion } from "motion/react";
import { useReducedMotion } from "@/components/reduced-motion";
import { Menu } from "@base-ui/react/menu";
import { navigation, tabs } from "./navigation";
import { useSession } from "@/auth/session";
import { ProfilePicture } from "@/components/profile-picture";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const menuButtonClass = [
  "relative !overflow-visible !justify-start !px-3.5 text-base transition-colors",
  "hover:!bg-black/5 hover:!text-sidebar-foreground dark:hover:!bg-white/10",
  "data-active:!bg-transparent data-active:!text-sidebar-foreground",
  "data-active:hover:!bg-transparent data-active:hover:!text-sidebar-foreground",
  "[&_svg]:size-5 [&>span]:whitespace-nowrap [&>span]:transition-opacity [&>span]:duration-150",
  "group-data-[collapsible=icon]:[&>span]:opacity-0",
  "motion-reduce:transition-none motion-reduce:[&>span]:transition-none",
].join(" ");

export function AppSidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session, signOut } = useSession();
  const reduceMotion = useReducedMotion();
  const { setOpenMobile, isMobile, state, toggleSidebar } = useSidebar();
  const toggleLabel =
    state === "expanded" ? "Collapse sidebar" : "Expand sidebar";

  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  function renderLink({
    title,
    path,
    icon: Icon,
    kind,
  }: (typeof navigation)[keyof typeof navigation]) {
    const active = !!matchPath(
      kind === "dedicated" ? `${path}/*` : path,
      pathname,
    );
    return (
      <SidebarMenuItem key={path}>
        <SidebarMenuButton
          size="lg"
          className={menuButtonClass}
          isActive={active}
          tooltip={title}
          render={<Link to={path} aria-current={active ? "page" : undefined} />}
          onClick={closeMobile}
        >
          {active && (
            <motion.div
              layoutId="sidebar-navigation-indicator"
              transition={{ duration: reduceMotion ? 0 : 0.2 }}
              className="pointer-events-none absolute inset-0 z-10 rounded-md bg-white mix-blend-difference"
            />
          )}
          <Icon />
          <span>{title}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  return (
    <Sidebar collapsible="icon" className="md:absolute md:h-full">
      <SidebarContent className="!overflow-visible">
        <SidebarGroup>
          <SidebarMenu>{tabs.map(renderLink)}</SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>{renderLink(navigation.settings)}</SidebarMenu>
        <SidebarMenu className="hidden md:flex">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className={menuButtonClass}
              aria-label={toggleLabel}
              tooltip={toggleLabel}
              onClick={toggleSidebar}
            >
              <PanelLeft />
              <span>Collapse sidebar</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {session && (
          <Menu.Root>
            <Menu.Trigger
              aria-label={`Account: ${session.user.display_name}`}
              className="flex h-12 w-full items-center gap-3 overflow-hidden rounded-md p-2 text-left hover:bg-black/5 dark:hover:bg-white/10"
            >
              <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-700 text-sm font-semibold text-white">
                <ProfilePicture size={64} />
              </span>
              <span className="truncate group-data-[collapsible=icon]:hidden">
                {session.user.display_name}
              </span>
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner
                side="top"
                align="start"
                sideOffset={6}
                className="z-50"
              >
                <Menu.Popup className="animated-popup min-w-48 rounded-xl border border-current/10 bg-white p-1 text-sm text-neutral-950 shadow-xl dark:bg-neutral-900 dark:text-white">
                  <Menu.Item
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 outline-none data-highlighted:bg-current/15"
                    onClick={() => {
                      closeMobile();
                      navigate("/settings/profile");
                    }}
                  >
                    <UserPen size={17} />
                    Edit profile
                  </Menu.Item>
                  <Menu.Item
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 outline-none data-highlighted:bg-current/15"
                    onClick={() => {
                      closeMobile();
                      signOut();
                      navigate("/");
                    }}
                  >
                    <LogOut size={17} />
                    Log out
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
