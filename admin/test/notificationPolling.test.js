import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getNotificationPollingInterval,
  startNotificationCountPolling,
} from "../src/utils/notificationPolling.js";

class EventTargetStub {
  listeners = new Map();

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  removeEventListener(type, listener) {
    if (this.listeners.get(type) === listener) this.listeners.delete(type);
  }

  dispatch(type) {
    this.listeners.get(type)?.();
  }
}

function createHarness(fetchCount) {
  const documentObject = new EventTargetStub();
  const windowObject = new EventTargetStub();
  documentObject.visibilityState = "visible";
  const timers = [];
  const clearedTimers = [];
  const stop = startNotificationCountPolling({
    fetchCount,
    onCount: () => {},
    documentObject,
    windowObject,
    setIntervalFn(callback, delay) {
      const timer = { callback, delay };
      timers.push(timer);
      return timer;
    },
    clearIntervalFn(timer) {
      clearedTimers.push(timer);
    },
  });
  return { documentObject, windowObject, timers, clearedTimers, stop };
}

test("clamps the configurable notification interval to 60–120 seconds", () => {
  assert.equal(getNotificationPollingInterval(undefined), 90_000);
  assert.equal(getNotificationPollingInterval(30_000), 60_000);
  assert.equal(getNotificationPollingInterval(120_000), 120_000);
  assert.equal(getNotificationPollingInterval(180_000), 120_000);
});

test("pauses while hidden and polls immediately when visible again", async () => {
  let requests = 0;
  const harness = createHarness(async () => {
    requests += 1;
    return 3;
  });
  await Promise.resolve();
  assert.equal(requests, 1);
  assert.equal(harness.timers[0].delay, 90_000);

  harness.documentObject.visibilityState = "hidden";
  harness.documentObject.dispatch("visibilitychange");
  assert.equal(harness.clearedTimers.length, 1);

  harness.timers[0].callback();
  await Promise.resolve();
  assert.equal(requests, 1);

  harness.documentObject.visibilityState = "visible";
  harness.documentObject.dispatch("visibilitychange");
  await Promise.resolve();
  assert.equal(requests, 2);
  harness.stop();
});

test("deduplicates in-flight requests and stops polling after logout", async () => {
  let finishRequest;
  let requests = 0;
  const harness = createHarness(
    () =>
      new Promise((resolve) => {
        requests += 1;
        finishRequest = resolve;
      })
  );

  harness.timers[0].callback();
  assert.equal(requests, 1);
  finishRequest(0);
  await Promise.resolve();

  harness.windowObject.dispatch("ccms:logout");
  harness.timers[0].callback();
  assert.equal(requests, 1);
  assert.equal(harness.clearedTimers.length, 1);
  assert.equal(harness.documentObject.listeners.has("visibilitychange"), false);
});
