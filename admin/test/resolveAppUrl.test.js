import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveAppUrl } from "../src/utils/resolveAppUrl.js";

test("login origin follows the browser hostname during LAN development", () => {
  const currentLocation = {
    hostname: "10.233.77.190",
    origin: "http://10.233.77.190:5173",
  };

  assert.equal(
    new URL(
      resolveAppUrl("http://localhost:5174", currentLocation, true)
    ).origin,
    "http://10.233.77.190:5174"
  );
});

test("production login origins are not rewritten", () => {
  const currentLocation = {
    hostname: "admin.example.test",
    origin: "https://admin.example.test",
  };

  assert.equal(
    resolveAppUrl("https://login.example.test", currentLocation, false),
    "https://login.example.test/"
  );
});
