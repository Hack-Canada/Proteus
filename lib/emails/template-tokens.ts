export function applyEmailTokens(html: string, name: string, userId: string) {
  const first = name.trim().split(/\s+/)[0] || name;
  return html
    .replaceAll("%7BfirstName%7D", encodeURIComponent(first))
    .replaceAll("%7Bname%7D", encodeURIComponent(name))
    .replaceAll("%7BuserId%7D", encodeURIComponent(userId))
    .replaceAll("{firstName}", first)
    .replaceAll("{name}", name)
    .replaceAll("{userId}", userId);
}

export function ownReviewBlock(proposedById: string, reviewerId: string) {
  return proposedById === reviewerId
    ? "Another admin has to approve this change."
    : null;
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`email tokens: ${message}`);
}

function selfCheck() {
  const filled = applyEmailTokens(
    "Hi {name} ({firstName}) id={userId} url=%7BuserId%7D",
    "Ada Lovelace",
    "u 1",
  );
  assert(filled === "Hi Ada Lovelace (Ada) id=u 1 url=u%201", filled);
  assert(ownReviewBlock("a", "a") !== null, "self approval");
  assert(ownReviewBlock("a", "b") === null, "second admin");
}

selfCheck();
