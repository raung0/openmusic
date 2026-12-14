import { useState, useRef, useEffect, type FormEvent } from "react";
import { useSession } from "@/auth/session";
import { apiError } from "@/lib/api";
import { FormButton, SelectField, TextField } from "@/components/form-controls";
import { useFormAction } from "@/hooks/use-form-action";
import { PictureEditor } from "./picture-editor";
import { PasswordForm } from "./password-form";
import { SettingsCard } from "./settings-card";

export type ProfileActions = {
  busy: boolean;
  save: (action: () => Promise<void>) => Promise<void>;
  request: (
    field: "account" | "password" | "profile-picture",
    body: Record<string, string> | FormData,
  ) => Promise<void>;
};

function useEditableField(value = "") {
  const [draft, setDraft] = useState(value);
  const previous = useRef(value);
  useEffect(() => {
    const saved = previous.current;
    setDraft((current) => (current === saved ? value : current));
    previous.current = value;
  }, [value]);
  return [draft, setDraft] as const;
}

export function ProfileSettings() {
  const { session, notify, updateAccount, authenticatedFetch } = useSession();

  const [name, setName] = useEditableField(session?.user.display_name);
  const [username, setUsername] = useEditableField(session?.user.username);

  const { busy, run: save } = useFormAction();

  if (!session) return null;
  const account = session;
  async function request(
    field: string,
    body: Record<string, string> | FormData,
  ) {
    const response = await authenticatedFetch(
      account,
      `/users/${account.user.id}/${field}`,
      {
        method: "PUT",
        headers:
          body instanceof FormData
            ? undefined
            : { "Content-Type": "application/json" },
        body: body instanceof FormData ? body : JSON.stringify(body),
      },
    );
    if (!response.ok) throw new Error(await apiError(response));
  }
  function saveAccount(event: FormEvent) {
    event.preventDefault();
    return save(async () => {
      await request("account", { username, display_name: name });
      updateAccount(username, name, account);
      notify("Account settings updated.");
    });
  }

  const actions = { busy, request, save };
  return (
    <div className="space-y-4">
      <SettingsCard title="Account settings">
        <form className="flow-root space-y-4" onSubmit={saveAccount}>
          <PictureEditor {...actions} />
          <TextField
            label="Display name"
            value={name}
            onValueChange={setName}
            required
            maxLength={255}
          />
          <TextField
            label="Username"
            autoComplete="username"
            value={username}
            onValueChange={setUsername}
            required
            maxLength={255}
          />
          <SelectField
            label="Role"
            value={account.user.account_type ?? ""}
            disabled
          >
            <option value="">Loading…</option>
            <option value="Admin">Admin</option>
            <option value="User">User</option>
            <option value="Guest">Guest</option>
          </SelectField>

          <FormButton
            disabled={
              busy ||
              (name === account.user.display_name &&
                username === account.user.username)
            }
          >
            Save
          </FormButton>
        </form>
      </SettingsCard>
      <PasswordForm {...actions} />
    </div>
  );
}
