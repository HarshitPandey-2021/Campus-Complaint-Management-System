export function getNotificationPollingInterval(value) {
  const interval = Number(value);
  if (!Number.isFinite(interval)) return 90_000;
  return Math.min(120_000, Math.max(60_000, interval));
}

export function startNotificationCountPolling({
  fetchCount,
  onCount,
  onError = () => {},
  intervalMs = 90_000,
  documentObject = globalThis.document,
  windowObject = globalThis.window,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
}) {
  if (!documentObject || !windowObject) return () => {};

  let active = true;
  let requestInFlight = false;
  let intervalId;

  const poll = async () => {
    if (
      !active ||
      documentObject.visibilityState === "hidden" ||
      requestInFlight
    ) {
      return;
    }

    requestInFlight = true;
    try {
      const count = await fetchCount();
      if (active) onCount(count);
    } catch (error) {
      if (active) onError(error);
    } finally {
      requestInFlight = false;
    }
  };

  const clearTimer = () => {
    if (intervalId !== undefined) {
      clearIntervalFn(intervalId);
      intervalId = undefined;
    }
  };

  const stop = () => {
    if (!active) return;
    active = false;
    clearTimer();
    documentObject.removeEventListener("visibilitychange", handleVisibility);
    windowObject.removeEventListener("ccms:session-expired", stop);
    windowObject.removeEventListener("ccms:logout", stop);
  };

  const resume = () => {
    clearTimer();
    if (!active || documentObject.visibilityState === "hidden") return;
    void poll();
    intervalId = setIntervalFn(poll, intervalMs);
  };

  const handleVisibility = () => {
    if (documentObject.visibilityState === "hidden") clearTimer();
    else resume();
  };

  documentObject.addEventListener("visibilitychange", handleVisibility);
  windowObject.addEventListener("ccms:session-expired", stop);
  windowObject.addEventListener("ccms:logout", stop);
  resume();
  return stop;
}
