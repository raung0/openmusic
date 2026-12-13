import { PanelLeft } from "lucide-react";
import { Link, matchPath, useLocation } from "react-router";
import { motion, useReducedMotion } from "motion/react";
import { navigation, tabs } from "../app/navigation";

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
  const reduceMotion = useReducedMotion();
  const { setOpenMobile, isMobile, state, toggleSidebar } = useSidebar();
  const toggleLabel =
    state === "expanded" ? "Collapse sidebar" : "Expand sidebar";

  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" className="md:absolute md:h-full">
      <SidebarContent className="!overflow-visible">
        <SidebarGroup>
          <SidebarMenu>
            {tabs.map(({ title: name, path, icon: Icon }) => (
              <SidebarMenuItem key={name}>
                <SidebarMenuButton
                  size="lg"
                  className={menuButtonClass}
                  isActive={!!matchPath(path, pathname)}
                  tooltip={name}
                  render={
                    <Link
                      to={path}
                      aria-current={
                        matchPath(path, pathname) ? "page" : undefined
                      }
                    />
                  }
                  onClick={closeMobile}
                >
                  {matchPath(path, pathname) && (
                    <motion.div
                      layoutId="sidebar-navigation-indicator"
                      transition={{ duration: reduceMotion ? 0 : 0.2 }}
                      className="pointer-events-none absolute inset-0 z-10 rounded-md bg-white mix-blend-difference"
                    />
                  )}
                  <Icon />
                  <span>{name}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className={menuButtonClass}
              isActive={!!matchPath(navigation.settings.path, pathname)}
              tooltip={navigation.settings.title}
              render={
                <Link
                  to={navigation.settings.path}
                  aria-current={
                    matchPath(navigation.settings.path, pathname)
                      ? "page"
                      : undefined
                  }
                />
              }
              onClick={closeMobile}
            >
              {matchPath(navigation.settings.path, pathname) && (
                <motion.div
                  layoutId="sidebar-navigation-indicator"
                  transition={{ duration: reduceMotion ? 0 : 0.2 }}
                  className="pointer-events-none absolute inset-0 z-10 rounded-md bg-white mix-blend-difference"
                />
              )}
              <navigation.settings.icon />
              <span>{navigation.settings.title}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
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
      </SidebarFooter>
    </Sidebar>
  );
}
