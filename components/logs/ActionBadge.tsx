const styles: Record<string, string> = {
  create:
    "bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100",
  update: "bg-primary/15 text-primary",
  delete: "bg-destructive/15 text-destructive",
  view: "bg-secondary text-secondary-foreground",
};

export function ActionBadge({ action }: { action: string }) {
  const label = action.charAt(0).toUpperCase() + action.slice(1);
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${styles[action] ?? "bg-muted text-foreground"}`}
    >
      {label}
    </span>
  );
}
