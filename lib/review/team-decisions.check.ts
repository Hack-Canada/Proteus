import assert from "node:assert/strict";
import {
  classifyTeam,
  remainingMeetReviewCount,
  type TeamMemberInput,
} from "./team-decisions";

const member = (
  userId: string,
  status: string,
  normalized: number | null,
  reviewCount = normalized == null ? 0 : 1,
): TeamMemberInput => ({ userId, status, normalized, reviewCount });

const majority = classifyTeam(
  [
    member("a", "accepted", 8),
    member("b", "accepted", 7),
    member("c", "pending", 4),
    member("d", "rejected", null, 0),
  ],
  6,
);
assert.equal(majority?.rule, "majority");
assert.deepEqual(majority?.acceptUserIds, ["c", "d"]);

const byAverage = classifyTeam(
  [
    member("a", "accepted", 9),
    member("b", "pending", 7),
    member("c", "pending", 6),
  ],
  6,
);
assert.equal(byAverage?.rule, "average");
assert.equal(byAverage?.remainingAvg, 6.5);
assert.deepEqual(byAverage?.acceptUserIds, ["b", "c"]);

const skipped = classifyTeam(
  [
    member("a", "pending", null, 0),
    member("b", "pending", null, 0),
  ],
  6,
);
assert.equal(skipped?.rule, "unreviewed");
assert.deepEqual(skipped?.acceptUserIds, []);

const below = classifyTeam(
  [
    member("a", "pending", 4),
    member("b", "rejected", 3),
    member("c", "pending", null, 0),
  ],
  6,
);
assert.equal(below?.rule, "below");
assert.deepEqual(below?.waitlistUserIds, ["a", "b"]);
assert.deepEqual(below?.acceptUserIds, []);

// Drafts never reach this function. A solo submitted member stays out,
// even if the team also has draft members the query dropped.
assert.equal(classifyTeam([member("a", "pending", 9)], 6), null);

assert.equal(
  remainingMeetReviewCount(
    [member("a", "accepted", 8), member("b", "pending", null, 0)],
    1,
  ),
  false,
);
assert.equal(
  remainingMeetReviewCount(
    [member("a", "accepted", 8), member("b", "pending", 6, 2)],
    2,
  ),
  true,
);

console.log("team-decisions.check ok");
