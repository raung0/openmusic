import {
  Blocks,
  ChevronRight,
  Info,
  Palette,
  Speaker,
  User,
  UserPen,
} from "lucide-react";
import { Link, useParams } from "react-router";
import { useSidebar } from "@/components/ui/sidebar";
import { Switch } from "../components/switch";
import { version } from "../../package.json";
import { ProfileSettings } from "./profile-settings";
import { SettingsCard } from "./settings-card";
import { settingsTitles } from "./settings-sections";

export function Settings() {
  const { open, setOpen } = useSidebar();
  const { section } = useParams();
  const sections = [
    {
      id: "users",
      title: settingsTitles.users,
      icon: User,
      description: "Manage users.",
      content: "User management is not available yet.",
    },
    {
      id: "profile",
      title: settingsTitles.profile,
      icon: UserPen,
      description: "Manage your personal account settings and preferences.",
      content: <ProfileSettings />,
    },
    {
      id: "players",
      title: settingsTitles.players,
      icon: Speaker,
      description: "Manage registered players and their settings.",
      content: "This browser · Default audio output",
    },
    {
      id: "plugins",
      title: settingsTitles.plugins,
      icon: Blocks,
      description: "Manage enabled plugins and their settings.",
      content: "No plugins enabled.",
    },
    {
      id: "interface",
      title: settingsTitles.interface,
      icon: Palette,
      description: "Customize the look & feel of the interface.",
      content: (
        <label className="flex items-center gap-3">
          <Switch
            checked={open}
            onChange={(event) => setOpen(event.target.checked)}
          />
          Expand desktop sidebar
        </label>
      ),
    },
    {
      id: "about",
      title: settingsTitles.about,
      icon: Info,
      description: "Version information and more.",
      content: `OpenMusic · Version ${version}`,
    },
  ];
  const selected = sections.find((item) => item.id === section);
  if (selected?.id === "profile") return selected.content;
  if (selected) return <SettingsCard>{selected.content}</SettingsCard>;
  return (
    <div className="grid gap-3.5">
      {sections.map(({ id, title, icon: Icon, description }) => (
        <Link
          key={id}
          className="flex min-h-15 w-full items-center gap-4 rounded-2xl bg-white px-4 py-3 text-left hover:bg-neutral-200 dark:bg-neutral-950 dark:hover:bg-neutral-800"
          to={`/settings/${id}`}
        >
          <Icon size={28} strokeWidth={1.5} className="shrink-0" />
          <span className="flex flex-1 flex-col gap-1 text-lg md:flex-row md:items-baseline md:gap-5 md:text-xl">
            <span className="shrink-0">{title}</span>
            <span className="text-sm font-light text-neutral-500 md:text-lg dark:text-neutral-400">
              {description}
            </span>
          </span>
          <ChevronRight className="shrink-0" size={20} />
        </Link>
      ))}
    </div>
  );
}
