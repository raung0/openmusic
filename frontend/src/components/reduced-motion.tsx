import { useReducedMotion as useSystemReducedMotion } from "motion/react";
import { useSettings } from "@/settings/settings-context";

export function useReducedMotion() {
  const { settings } = useSettings();
  const systemReduced = useSystemReducedMotion();
  return settings.reduceMotion || !!systemReduced;
}
