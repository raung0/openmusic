import { useState, type FormEvent } from "react";
import { useSession } from "@/auth/session";
import { FormButton, PasswordField } from "@/components/form-controls";
import { SettingsCard } from "./settings-card";
import type { ProfileActions } from "./profile-settings";

export function PasswordForm({ busy, request, save }: ProfileActions) {
  const { notify } = useSession();
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");

  function changePassword(event: FormEvent) {
    event.preventDefault();
    if (password !== repeatPassword) {
      notify("New passwords do not match.");
      return;
    }
    return save(async () => {
      await request("password", {
        current_password: currentPassword,
        new_password: password,
      });
      setPassword("");
      setCurrentPassword("");
      setRepeatPassword("");
      notify("Password updated.");
    });
  }

  return (
    <SettingsCard title="Change password">
      <form className="space-y-4" onSubmit={changePassword}>
        <PasswordField
          label="Current password"
          value={currentPassword}
          onValueChange={setCurrentPassword}
        />
        <PasswordField
          label="New password"
          value={password}
          onValueChange={setPassword}
          purpose="new"
        />
        <PasswordField
          label="Repeat new password"
          value={repeatPassword}
          onValueChange={setRepeatPassword}
          purpose="repeat"
        />
        <FormButton disabled={busy}>{busy ? "Saving…" : "Save"}</FormButton>
      </form>
    </SettingsCard>
  );
}
