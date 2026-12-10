import { Home, Library, Search, Settings } from "lucide-react"

export const navigation = {
  home: { title: "Home", path: "/", icon: Home },
  search: { title: "Search", path: "/search", icon: Search },
  library: { title: "Library", path: "/library", icon: Library },
  settings: { title: "Settings", path: "/settings", icon: Settings },
} as const
