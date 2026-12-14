import { useState } from "react";
import { useSession } from "@/auth/session";

export function useFormAction(
  fallback = "Something went wrong.",
  offline = "Unable to reach the instance.",
) {
  const { notify } = useSession();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      if (error instanceof TypeError) notify(offline);
      else notify(error instanceof Error ? error.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  return { busy, run };
}
