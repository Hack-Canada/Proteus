import assert from "node:assert/strict";
import { adjustRating, shrunkReviewerStats } from "./normalize";

const globalAvg = 3.66;
const globalSd = 2.15;

const harsh = shrunkReviewerStats(2.66, 2.69, 190, globalAvg, globalSd);
const harshTen = adjustRating(10, harsh, globalSd);
assert.ok(harshTen > 8, `harsh 10 should stay strong, got ${harshTen}`);

const lenient = shrunkReviewerStats(6.2, 2.16, 55, globalAvg, globalSd);
const lenientZero = adjustRating(0, lenient, globalSd);
assert.ok(lenientZero < 2, `lenient 0 should stay low, got ${lenientZero}`);

const one = shrunkReviewerStats(7, 0, 1, 5.4, 2);
const oneScore = adjustRating(7, one, 2);
assert.ok(
  Math.abs(oneScore - 7) < 2,
  `one review should stay near the raw score, got ${oneScore}`,
);

console.log("normalize.check ok", {
  harshTen,
  lenientZero,
  oneScore,
});
