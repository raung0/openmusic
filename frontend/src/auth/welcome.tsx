import { useViewportHeight } from "@/hooks/use-viewport-height";
import { InstanceForm } from "./instance-form";
import { AuthForm } from "./auth-form";

const images = [
  "photo-1470225620780-dba8ba36b745",
  "photo-1500530855697-b586d89ba3ee",
  "photo-1470252649378-9c29740c9fa8",
  "photo-1500534623283-312aade485b7",
  "photo-1519681393784-d120267933ba",
  "photo-1500534314209-a25ddb2bd429",
  "photo-1470071459604-3b5ec3a7fe05",
];
const image = images[Math.floor(Date.now() / 86400000) % images.length];

export function Welcome() {
  const viewportHeight = useViewportHeight();

  return (
    <main
      className="relative flex h-dvh justify-center overflow-y-auto bg-neutral-900 bg-cover bg-center p-5 text-white"
      style={{
        height: viewportHeight,
        backgroundImage: `linear-gradient(135deg, rgba(0,0,0,.72), rgba(0,0,0,.48)), url("https://images.unsplash.com/${image}?auto=format&fit=crop&w=2200&q=85")`,
      }}
    >
      <section className="my-auto w-full max-w-md shrink-0 rounded-3xl border border-white/15 bg-neutral-950 p-8 shadow-2xl">
        <InstanceForm />
        <AuthForm />
      </section>
    </main>
  );
}
