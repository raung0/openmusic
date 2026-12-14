import { useState, type FormEvent } from "react";
import {
  FormButton,
  TextField,
  PasswordField,
} from "@/components/form-controls";
import { Switch } from "@/components/switch";
import { postJson } from "@/lib/api";
import { useFormAction } from "@/hooks/use-form-action";
import { useSession } from "./session";

export function AuthForm() {
  const { base, setBase, signIn, notify } = useSession();
  const [register, setRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const { busy, run } = useFormAction("Authentication failed.");

  function authenticate(event: FormEvent) {
    event.preventDefault();
    if (base === null) return;
    return run(async () => {
      if (register) {
        await postJson(base, "/register", {
          username,
          password,
          display_name: displayName,
        });
        setRegister(false);
        notify("Account created. Signing in…");
      }

      const response = await postJson(base, "/login", {
        username,
        password,
        remember_me: remember,
      });
      const result = await response.json();
      signIn({ base, token: result.token, user: result.user }, remember);
      setPassword("");
      notify(
        register ? "Account created. Welcome to OpenMusic." : "Welcome back.",
      );
    });
  }

  if (base === null) return null;
  return (
    <>
      <h1 className="text-3xl font-semibold">
        {register ? "Create an account" : "Welcome back"}
      </h1>
      <p className="mt-2 mb-7 text-sm text-white/60">
        {register ? "Register to start listening." : "Sign in to your account."}
      </p>
      <form className="space-y-4" onSubmit={authenticate}>
        <TextField
          variant="welcome"
          label="Username"
          autoComplete="username"
          value={username}
          onValueChange={setUsername}
          required
        />
        {register && (
          <TextField
            variant="welcome"
            label="Display name"
            autoComplete="name"
            value={displayName}
            onValueChange={setDisplayName}
            required
          />
        )}
        <PasswordField
          variant="welcome"
          label="Password"
          value={password}
          onValueChange={setPassword}
          purpose={register ? "new" : "current"}
        />
        <label className="flex items-center gap-3 text-sm text-white/75">
          <Switch
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          Remember me for 30 days
        </label>

        <FormButton variant="welcome" disabled={busy}>
          {busy ? "Please wait…" : register ? "Register" : "Log in"}
        </FormButton>
      </form>
      <div className="mt-6 flex flex-col items-center gap-3 text-sm text-white/70">
        <FormButton
          variant="link"
          disabled={busy}
          onClick={() => {
            setRegister(!register);
            setPassword("");
          }}
        >
          {register
            ? "Already have an account? Log in"
            : "Need an account? Register"}
        </FormButton>
        <FormButton
          variant="link"
          disabled={busy}
          onClick={() => {
            setPassword("");
            setBase(null);
          }}
        >
          Back to instance selection
        </FormButton>
      </div>
    </>
  );
}
