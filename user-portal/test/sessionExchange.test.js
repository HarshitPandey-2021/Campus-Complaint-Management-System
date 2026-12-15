import assert from "node:assert/strict";
import { test } from "node:test";

const messages = [];
const requests = [];
globalThis.window = {
  location: {
    origin: "http://10.233.77.190:3001",
    hostname: "10.233.77.190",
  },
  opener: {
    postMessage: (message) => messages.push(message),
  },
  dispatchEvent() {},
};
globalThis.fetch = async (url, options = {}) => {
  requests.push({ url, options });
  if (url.endsWith("/auth/csrf")) {
    return new Response(JSON.stringify({ csrfToken: "test-csrf" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  return new Response(
    JSON.stringify({ user: { id: "student-1", role: "student" } }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }
  );
};

const api = await import("../src/api.js?session-exchange-test");

test("duplicate React effect calls exchange a handoff code only once", async () => {
  const code = "x".repeat(43);
  const [first, second] = await Promise.all([
    api.exchangeSessionCode(code),
    api.exchangeSessionCode(code),
  ]);
  const exchangeRequests = requests.filter(({ url }) =>
    url.endsWith("/auth/exchange-session-code")
  );

  assert.deepEqual(first, { id: "student-1", role: "student" });
  assert.equal(second, first);
  assert.equal(exchangeRequests.length, 1);
  assert.equal(
    messages.filter((message) => message.type === "ccms:session-transfer-complete")
      .length,
    1
  );
});
