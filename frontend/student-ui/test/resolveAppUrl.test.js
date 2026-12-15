import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveAppUrl } from "../src/utils/resolveAppUrl.js";

test("development portal URLs follow the browser hostname for LAN access", () => {
  const currentLocation = {
    hostname: "10.233.77.190",
    origin: "http://10.233.77.190:5174",
  };

  assert.equal(
    resolveAppUrl("http://localhost:3001", currentLocation, true),
    "http://10.233.77.190:3001/"
  );
});

test("development loopback aliases use the current browser hostname", () => {
  const currentLocation = {
    hostname: "localhost",
    origin: "http://localhost:5174",
  };

  assert.equal(
    resolveAppUrl("http://127.0.0.1:3001", currentLocation, true),
    "http://localhost:3001/"
  );
});

test("does not rewrite production URLs or explicitly configured remote hosts", () => {
  const currentLocation = {
    hostname: "10.233.77.190",
    origin: "http://10.233.77.190:5174",
  };

  assert.equal(
    resolveAppUrl("https://portal.example.test", currentLocation, true),
    "https://portal.example.test/"
  );
  assert.equal(
    resolveAppUrl("http://localhost:3001", currentLocation, false),
    "http://localhost:3001/"
  );
});
