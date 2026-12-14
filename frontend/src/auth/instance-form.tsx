import { useEffect, useState } from "react";
import { health } from "@/lib/api";
import { FormButton, TextField } from "@/components/form-controls";
import { useSession } from "./session";
import { useFormAction } from "@/hooks/use-form-action";

export function InstanceForm() {
  const { base, setBase, notify } = useSession();
  const [detected, setDetected] = useState(false);
  const [url, setUrl] = useState("");

  const { busy, run } = useFormAction(
    "Unable to connect.",
    "Unable to reach that instance. Check the URL and connection.",
  );

  useEffect(() => {
    let active = true;
    health("")
      .then(() => {
        if (active) setDetected(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function connect(value: string) {
    return run(async () => {
      let target = value.trim();
      if (target) {
        const parsed = new URL(target);
        if (
          !["http:", "https:"].includes(parsed.protocol) ||
          parsed.username ||
          parsed.password ||
          parsed.search ||
          parsed.hash
        )
          throw new Error("Enter a valid HTTP or HTTPS base URL.");
        target = parsed.href.replace(/\/+$/, "");
      }
      await health(target);
      setBase(target);
      notify("Connected to instance.");
    });
  }

  if (base !== null) return null;
  return (
    <>
      <h1 className="text-3xl font-semibold">Choose an instance</h1>
      <p className="mt-2 mb-7 text-sm text-white/60">
        Connect to your music server to get started.
      </p>
      {detected && (
        <FormButton
          variant="welcome"
          type="button"
          disabled={busy}
          onClick={() => connect("")}
        >
          Connect to this instance
        </FormButton>
      )}

      <form
        className="mt-5 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (url.trim()) void connect(url);
        }}
      >
        <TextField
          variant="welcome"
          label="Instance base URL"
          labelClassName="text-white/75"
          id="instance"
          type="url"
          placeholder="https://music.example.com"
          value={url}
          onValueChange={setUrl}
          required
        />
        <FormButton variant="welcome" disabled={busy}>
          Connect
        </FormButton>
      </form>
    </>
  );
}
