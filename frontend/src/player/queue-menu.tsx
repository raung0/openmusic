import { Menu } from "@base-ui/react/menu";
import {
  ArrowRightLeft,
  AudioLines,
  ChevronRight,
  Ellipsis,
  ListPlus,
  Speaker,
  Square,
} from "lucide-react";

const popup =
  "animated-popup max-h-[var(--available-height)] min-w-48 overflow-y-auto rounded-xl border border-current/10 bg-white/95 p-1 text-sm text-neutral-950 shadow-xl backdrop-blur-xl dark:bg-neutral-900/95 dark:text-white";
const item =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left outline-none data-highlighted:bg-current/15";

export function QueueMenu({ groups }: { groups: string[][] }) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Queue options"
        className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-current/10 data-popup-open:bg-current/15"
      >
        <Ellipsis size={22} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className={popup}>
            <Menu.Item className={item}>
              <Square size={17} aria-hidden />
              Stop playback
            </Menu.Item>
            <Menu.SubmenuRoot>
              <Menu.SubmenuTrigger className={item}>
                <ArrowRightLeft size={17} aria-hidden /> Transfer queue{" "}
                <ChevronRight className="ml-auto" size={16} aria-hidden />
              </Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner
                  side="left"
                  align="start"
                  sideOffset={4}
                  className="z-50"
                >
                  <Menu.Popup className={popup}>
                    {groups.map((group) => (
                      <Menu.Item key={group[0]} className={item}>
                        {group.length > 1 ? (
                          <AudioLines size={17} aria-hidden />
                        ) : (
                          <Speaker size={17} aria-hidden />
                        )}
                        {group.join(", ")}
                      </Menu.Item>
                    ))}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
            <Menu.Item className={item}>
              <ListPlus size={17} aria-hidden />
              Save queue as playlist
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
