import { Home, Library, Search, Settings as SettingsIcon } from "lucide-react";
import { Settings } from "@/settings/settings";

export const navigation = {
  home: { kind: "tab", title: "Home", path: "/", icon: Home },
  search: { kind: "tab", title: "Search", path: "/search", icon: Search },
  library: { kind: "tab", title: "Library", path: "/library", icon: Library },
  settings: {
    kind: "dedicated",
    title: "Settings",
    path: "/settings",
    icon: SettingsIcon,
    content: Settings,
  },
} as const;

export const pages = Object.values(navigation);
export const tabs = pages.filter((page) => page.kind === "tab");
