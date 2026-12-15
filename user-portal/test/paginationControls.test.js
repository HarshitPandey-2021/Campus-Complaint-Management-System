import assert from "node:assert/strict";
import { test } from "node:test";
import { getPageNumbers } from "../src/utils/pagination.js";

test("student pagination controls provide direct page selections in a bounded window", () => {
  assert.deepEqual(getPageNumbers(1, 8), [1, 2, 3, 4, 5]);
  assert.deepEqual(getPageNumbers(4, 8), [2, 3, 4, 5, 6]);
  assert.deepEqual(getPageNumbers(7, 2), [1, 2]);
});
