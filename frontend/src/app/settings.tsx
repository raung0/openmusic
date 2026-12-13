import { Blocks, Info, Palette, Speaker, User, UserPen } from "lucide-react";
import { useState } from "react";
import { useSidebar } from "@/components/ui/sidebar";
import { version } from "../../package.json";

export function Settings() {
  const { open, setOpen } = useSidebar();
  const [expanded, setExpanded] = useState("");
  const sections = [
    {
      title: "Users",
      icon: User,
      description: "Manage users.",
      content: "User management requires a server connection.",
    },
    {
      title: "Profile",
      icon: UserPen,
      description: "Manage your personal account settings and preferences.",
      content: "You’re not signed in.",
    },
    {
      title: "Players",
      icon: Speaker,
      description: "Manage registered players and their settings.",
      content: "This browser · Default audio output",
    },
    {
      title: "Plugins",
      icon: Blocks,
      description: "Manage enabled plugins and their settings.",
      content: "No plugins enabled.",
    },
    {
      title: "User Interface",
      icon: Palette,
      description: "Customize the look & feel of the interface.",
      content: (
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={open}
            onChange={(event) => setOpen(event.target.checked)}
          />
          Expand desktop sidebar
        </label>
      ),
    },
    {
      title: "About",
      icon: Info,
      description: "Version information and more.",
      content: `OpenMusic · Version ${version}`,
    },
  ];

  return (
    <div className="grid gap-3.5">
      {sections.map(({ title, icon: Icon, description, content }) => (
        <div key={title} className="rounded-2xl bg-white dark:bg-neutral-950">
          <button
            className="flex min-h-15 w-full items-center gap-4 rounded-2xl px-4 py-3 text-left hover:bg-current/5"
            aria-expanded={expanded === title}
            onClick={() => setExpanded(expanded === title ? "" : title)}
          >
            <Icon size={28} strokeWidth={1.5} className="shrink-0" />
            <span className="flex flex-col gap-1 text-lg md:flex-row md:items-baseline md:gap-5 md:text-xl">
              <span className="shrink-0">{title}</span>
              <span className="text-sm font-light text-neutral-500 md:text-lg dark:text-neutral-400">
                {description}
              </span>
            </span>
          </button>
          {expanded === title && (
            <div className="pr-4 pb-4 pl-15">{content}</div>
          )}
        </div>
      ))}
    </div>
  );
}
