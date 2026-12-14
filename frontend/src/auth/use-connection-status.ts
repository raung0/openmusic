import { useEffect } from "react";
import { health } from "@/lib/api";
export function useConnectionStatus(
  base: string | null,
  notify: (message: string) => void,
) {
  useEffect(() => {
    if (base === null) return;
    let active = true;
    let disconnected = false;
    let timer: number;
    const check = async () => {
      try {
        await health(base);
        if (active && disconnected) {
          disconnected = false;
          notify("Connection restored.");
        }
      } catch {
        if (active && !disconnected) {
          disconnected = true;
          notify("Connection lost. Trying to reconnect…");
        }
      }
      if (active) timer = window.setTimeout(check, disconnected ? 5000 : 15000);
    };
    timer = window.setTimeout(check, 15000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [base, notify]);
}
