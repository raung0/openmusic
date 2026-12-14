import { Menu } from "@base-ui/react/menu";
import { Ellipsis, type LucideIcon } from "lucide-react";

export type ContextAction = {
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  run: () => void;
};

export function ContextMenu({
  label,
  actions,
  children,
  open,
  onOpenChange,
}: {
  label: string;
  actions: readonly ContextAction[];
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Menu.Root open={open} onOpenChange={onOpenChange}>
      <Menu.Trigger
        aria-label={label}
        className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-current/10 data-popup-open:bg-current/15"
      >
        {children ?? <Ellipsis size={22} />}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className="animated-popup max-h-[var(--available-height)] min-w-48 overflow-y-auto rounded-xl border border-current/10 bg-white/95 p-1 text-sm text-neutral-950 shadow-xl backdrop-blur-xl dark:bg-neutral-900/95 dark:text-white">
            {actions.map(({ label, icon: Icon, run, disabled }, index) => (
              <Menu.Item
                key={label}
                disabled={disabled}
                onClick={run}
                style={{ transitionDelay: `${index * 24}ms` }}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 outline-none data-disabled:cursor-default data-disabled:opacity-40 data-highlighted:bg-current/15"
              >
                {Icon && <Icon size={17} aria-hidden />}
                {label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
