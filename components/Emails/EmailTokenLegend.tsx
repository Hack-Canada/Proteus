const TOKENS = [
  { token: "{name}", means: "full name" },
  { token: "{firstName}", means: "first word of the name" },
  { token: "{userId}", means: "user id" },
] as const;

export function EmailTokenLegend() {
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <p>Replaced for each recipient, in the subject and the HTML.</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {TOKENS.map((item) => (
          <li key={item.token}>
            <code className="font-mono text-foreground">{item.token}</code> {item.means}
          </li>
        ))}
      </ul>
    </div>
  );
}
