import type { LucideIcon } from "lucide-react";
const modeButton =
  "flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-white/40 text-xs transition-colors hover:bg-black/10 dark:bg-black/20 dark:hover:bg-white/15 aria-pressed:bg-black aria-pressed:text-white aria-pressed:mix-blend-multiply aria-pressed:hover:bg-black dark:aria-pressed:bg-white dark:aria-pressed:text-black dark:aria-pressed:mix-blend-screen dark:aria-pressed:hover:bg-white max-md:size-10 md:px-3";

export function ModeButton({
  label,
  icon: Icon,
  active,
  onChange,
}: {
  label: string;
  icon: LucideIcon;
  active: boolean;
  onChange: (active: boolean) => void;
}) {
  return (
    <button
      className={modeButton}
      title={label}
      aria-pressed={active}
      onClick={() => onChange(!active)}
    >
      <Icon size={18} />
      <span className="max-md:sr-only">{label}</span>
    </button>
  );
}
