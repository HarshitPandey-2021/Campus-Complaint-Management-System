const test = require("node:test");
const assert = require("node:assert/strict");
const { authenticatedUserKey } = require("../src/middlewares/rateLimits");

test("authenticated admin rate-limit keys are isolated by user", () => {
  assert.equal(
    authenticatedUserKey({ user: { userId: "admin-1" } }),
    "user:admin-1"
  );
  assert.notEqual(
    authenticatedUserKey({ user: { userId: "admin-1" } }),
    authenticatedUserKey({ user: { userId: "admin-2" } })
  );
});

test("authenticated rate-limit key requires middleware-verified identity", () => {
  assert.throws(
    () => authenticatedUserKey({}),
    /Authenticated user is required/
  );
});
