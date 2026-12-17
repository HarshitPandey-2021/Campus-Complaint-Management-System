import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveAppUrl } from "../src/utils/resolveAppUrl.js";

test("login app URL follows the browser hostname during LAN development", () => {
  const currentLocation = {
    hostname: "10.233.77.190",
    origin: "http://10.233.77.190:3001",
  };

  assert.equal(
    resolveAppUrl("http://localhost:5174", currentLocation, true),
    "http://10.233.77.190:5174/"
  );
});

test("loopback aliases are aligned between local development apps", () => {
  const currentLocation = {
    hostname: "127.0.0.1",
    origin: "http://127.0.0.1:3001",
  };

  assert.equal(
    resolveAppUrl("http://localhost:5174", currentLocation, true),
    "http://127.0.0.1:5174/"
  );
});
