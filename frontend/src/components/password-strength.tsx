export function PasswordStrength({ password }: { password: string }) {
  const score = [
    password.length >= 8,
    password.length >= 12,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length;
  const level =
    password.length === 0 ? 0 : password.length < 8 ? 1 : Math.min(score, 4);
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  const colors = [
    "bg-neutral-300 dark:bg-neutral-700",
    "bg-red-500",
    "bg-orange-500",
    "bg-yellow-500",
    "bg-green-600",
  ];

  return (
    <div className="space-y-2 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="text-neutral-500 dark:text-neutral-400">
          At least 8 characters required.
        </span>
        {level > 0 && <span aria-live="polite">{labels[level]}</span>}
      </div>
      <div
        role="meter"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={level}
        aria-valuetext={labels[level] || "No password entered"}
        className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700"
      >
        <div
          className={`h-full rounded-full transition-[width] motion-reduce:transition-none ${colors[level]}`}
          style={{ width: `${level * 25}%` }}
        />
      </div>
      <p className="text-neutral-500 dark:text-neutral-400">
        Longer passwords with a mix of uppercase, lowercase, numbers, and
        symbols are stronger.
      </p>
    </div>
  );
}
