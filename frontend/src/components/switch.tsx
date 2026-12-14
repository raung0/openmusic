import type { ComponentProps } from "react";

export function Switch(props: Omit<ComponentProps<"input">, "type" | "role">) {
  return (
    <span className="relative inline-flex h-6 w-11 shrink-0">
      <input
        {...props}
        type="checkbox"
        role="switch"
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0"
      />
      <span
        aria-hidden
        className="h-full w-full rounded-full bg-neutral-300 transition-colors duration-300 ease-in-out peer-checked:bg-neutral-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neutral-500 peer-disabled:opacity-50 dark:bg-neutral-700 dark:peer-checked:bg-white dark:peer-focus-visible:outline-neutral-400 motion-reduce:transition-none"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1 left-1 size-4 rounded-full bg-white shadow transition-[translate,background-color] duration-300 ease-in-out peer-checked:translate-x-5 dark:peer-checked:bg-neutral-900 motion-reduce:transition-none"
      />
    </span>
  );
}
