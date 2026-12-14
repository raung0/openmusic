import type { ReactNode } from "react";

export function SettingsCard({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-5 rounded-2xl bg-white p-5 dark:bg-neutral-950">
      {title && <h2 className="text-xl font-semibold">{title}</h2>}
      {children}
    </section>
  );
}
