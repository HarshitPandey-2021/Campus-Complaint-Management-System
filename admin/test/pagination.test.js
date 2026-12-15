import assert from "node:assert/strict";
import { test } from "node:test";
import { getPageNumbers } from "../src/utils/pagination.js";
import { formatResolutionTime } from "../src/utils/formatResolutionTime.js";

test("page controls expose a bounded range around the current page", () => {
  assert.deepEqual(getPageNumbers(1, 12), [1, 2, 3, 4, 5]);
  assert.deepEqual(getPageNumbers(7, 12), [5, 6, 7, 8, 9]);
  assert.deepEqual(getPageNumbers(20, 3), [1, 2, 3]);
});

test("resolution time displays measured hours or days without an invented comparison", () => {
  assert.equal(formatResolutionTime(2.4, 4), "2.4 hrs");
  assert.equal(formatResolutionTime(48, 2), "2.0 days");
  assert.equal(formatResolutionTime(0, 0), "No data");
  assert.equal(formatResolutionTime(Number.NaN, 1), "Unavailable");
});
