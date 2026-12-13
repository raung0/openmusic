import {
  Heart,
  ListMusic,
  Mic2,
  Pause,
  SkipBack,
  SkipForward,
  Speaker,
  StepBack,
  StepForward,
  Volume2,
} from "lucide-react"

const cover =
  "https://upload.wikimedia.org/wikipedia/en/2/2a/Linkin_Park_Hybrid_Theory_Album_Cover.jpg?utm_source=en.wikipedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled"
const iconButton =
  "flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:hover:bg-white/15 dark:focus-visible:outline-white"

export function PlayerControls({ className }: { className: string }) {
  return (
    <div
      className={`shrink-0 overflow-hidden bg-neutral-200 bg-cover bg-center text-neutral-950 dark:bg-neutral-800 dark:text-white ${className}`}
      style={{ backgroundImage: `url("${cover}")` }}
    >
      <div className="flex min-h-18 items-center gap-3 bg-white/75 px-3 py-2 backdrop-blur-xl dark:bg-black/65 md:grid md:min-h-25 md:grid-cols-[1fr_auto_1fr] md:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={cover}
            alt="Hybrid Theory album cover"
            className="size-14 shrink-0 rounded-md object-cover md:size-21"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold md:text-base">In the End</span>
              <button
                type="button"
                aria-label="Add In the End to favorites"
                className="hidden shrink-0 text-neutral-700 hover:text-black dark:text-white/90 dark:hover:text-white md:block"
              >
                <Heart size={18} />
              </button>
            </div>
            <p className="truncate text-sm text-neutral-700 dark:text-white/70 md:text-base">Linkin Park</p>
          </div>
        </div>

        <div
          className="ml-auto flex items-center gap-1 md:ml-0 md:gap-3"
          aria-label="Playback controls"
        >
          <button type="button" aria-label="Rewind" className={`${iconButton} hidden md:flex`}>
            <StepBack size={22} />
          </button>
          <button type="button" aria-label="Previous track" className={`${iconButton} hidden md:flex`}>
            <SkipBack size={22} />
          </button>
          <button
            type="button"
            aria-label="Pause"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:bg-white dark:text-neutral-800 dark:hover:bg-white/90 dark:focus-visible:outline-white md:size-11"
          >
            <Pause size={21} fill="currentColor" />
          </button>
          <button type="button" aria-label="Next track" className={iconButton}>
            <SkipForward size={22} />
          </button>
          <button type="button" aria-label="Fast forward" className={`${iconButton} hidden md:flex`}>
            <StepForward size={22} />
          </button>
        </div>

        <div className="hidden items-center justify-end gap-1 md:flex">
          <button type="button" aria-label="Volume" className={iconButton}>
            <Volume2 size={22} />
          </button>
          <button type="button" aria-label="Audio output" className={iconButton}>
            <Speaker size={22} />
          </button>
          <button type="button" aria-label="Lyrics" className={iconButton}>
            <Mic2 size={22} />
          </button>
          <button type="button" aria-label="Queue" className={iconButton}>
            <ListMusic size={22} />
          </button>
        </div>
      </div>
    </div>
  )
}
