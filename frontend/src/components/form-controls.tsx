import type { ComponentProps } from "react";
import { PasswordStrength } from "./password-strength";

const buttonStyles = {
  primary:
    "h-11 shrink-0 rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200",
  secondary:
    "h-11 rounded-lg px-4 text-sm hover:bg-black/5 dark:hover:bg-white/10",
  welcome:
    "w-full rounded-xl bg-white px-4 py-3 font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50",
  link: "underline hover:text-white disabled:pointer-events-none disabled:opacity-50",
};

export function FormButton({
  variant = "primary",
  type = variant === "link" ? "button" : "submit",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles }) {
  return <button type={type} className={buttonStyles[variant]} {...props} />;
}

const fieldStyles = {
  default:
    "h-11 w-full min-w-0 rounded-lg border border-neutral-300 bg-transparent px-3 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:focus:border-neutral-400",
  welcome:
    "w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-white outline-none placeholder:text-white/40 focus:border-white/70",
};

type FieldProps = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  variant?: keyof typeof fieldStyles;
};

export function TextField({
  label,
  labelClassName = "",
  variant = "default",
  onValueChange,
  ...props
}: FieldProps &
  Omit<ComponentProps<"input">, "onChange"> & { labelClassName?: string }) {
  return (
    <label
      className={`space-y-2 text-sm ${variant === "welcome" ? "block" : "flow-root font-medium"} ${labelClassName}`}
    >
      <span className="block">{label}</span>
      <input
        className={fieldStyles[variant]}
        onChange={(event) => onValueChange(event.target.value)}
        {...props}
      />
    </label>
  );
}

export function SelectField({
  label,
  ...props
}: ComponentProps<"select"> & { label: string }) {
  return (
    <label className="flow-root space-y-2 text-sm font-medium">
      <span className="block">{label}</span>
      <select
        className={`${fieldStyles.default} disabled:opacity-60`}
        {...props}
      />
    </label>
  );
}

export function PasswordField({
  purpose = "current",
  ...props
}: FieldProps & { purpose?: "current" | "new" | "repeat" }) {
  return (
    <>
      <TextField
        {...props}
        type="password"
        autoComplete={
          purpose === "current" ? "current-password" : "new-password"
        }
        required
        minLength={purpose === "new" ? 8 : undefined}
        maxLength={1024}
      />
      {purpose === "new" && (
        <div
          className={
            props.variant === "welcome"
              ? "[&_p]:text-white/60 [&_span]:text-white/60"
              : undefined
          }
        >
          <PasswordStrength password={props.value} />
        </div>
      )}
    </>
  );
}
