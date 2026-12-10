export function applyEmailTokens(
  html: string,
  name: string,
  userId: string,
  rsvpDeadline?: string,
) {
  const first = name.trim().split(/\s+/)[0] || name;
  let filled = html
    .replaceAll("%7BfirstName%7D", encodeURIComponent(first))
    .replaceAll("%7Bname%7D", encodeURIComponent(name))
    .replaceAll("%7BuserId%7D", encodeURIComponent(userId))
    .replaceAll("{firstName}", first)
    .replaceAll("{name}", name)
    .replaceAll("{userId}", userId);
  if (rsvpDeadline !== undefined) {
    filled = filled
      .replaceAll("%7BrsvpDeadline%7D", encodeURIComponent(rsvpDeadline))
      .replaceAll("{rsvpDeadline}", rsvpDeadline);
  }
  return filled;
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
    "Hi {name} ({firstName}) id={userId} url=%7BuserId%7D RSVP {rsvpDeadline}",
    "Ada Lovelace",
    "u 1",
    "by Friday",
  );
  assert(
    filled === "Hi Ada Lovelace (Ada) id=u 1 url=u%201 RSVP by Friday",
    filled,
  );
  assert(ownReviewBlock("a", "a") !== null, "self approval");
  assert(ownReviewBlock("a", "b") === null, "second admin");
}

selfCheck();
