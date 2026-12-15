import { resolveAppUrl } from "./resolveAppUrl.js";

export const API_BASE = `${window.location.origin}/api`;
const CLIENT = "admin";
let csrfToken;
let csrfTokenRequest;
const LOGIN_APP_ORIGIN = new URL(
  resolveAppUrl(
    import.meta.env.VITE_LOGIN_APP_URL ||
      import.meta.env.VITE_ADMIN_APP_URL ||
      (import.meta.env.DEV
        ? `${window.location.protocol}//${window.location.hostname}:5174`
        : "https://ccms-home.vercel.app"),
    window.location,
    import.meta.env.DEV
  )
).origin;

export function receiveSessionTransferCode() {
  if (!window.opener) return Promise.resolve(null);
  const opener = window.opener;
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => finish(null), 25000);
    const onMessage = (event) => {
      if (
        event.source !== opener ||
        event.origin !== LOGIN_APP_ORIGIN ||
        event.data?.type !== "ccms:session-transfer-code" ||
        typeof event.data.code !== "string" ||
        !/^[A-Za-z0-9_-]{43}$/.test(event.data.code)
      ) {
        return;
      }
      finish(event.data.code);
    };
    const finish = (code) => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve(code);
    };
    window.addEventListener("message", onMessage);
    opener.postMessage(
      { type: "ccms:session-transfer-ready" },
      LOGIN_APP_ORIGIN
    );
  });
}

export function notifySessionTransferComplete() {
  if (window.opener) {
    window.opener.postMessage(
      { type: "ccms:session-transfer-complete" },
      LOGIN_APP_ORIGIN
    );
  }
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  if (!csrfTokenRequest) {
    csrfTokenRequest = (async () => {
      const response = await fetch(`${API_BASE}/auth/csrf`, {
        credentials: "include",
        headers: { "X-CCMS-Client": CLIENT },
      });
      if (!response.ok) throw new Error("Unable to initialize request security");
      csrfToken = (await response.json()).csrfToken;
      return csrfToken;
    })().finally(() => {
      csrfTokenRequest = undefined;
    });
  }
  return csrfTokenRequest;
}

async function rawApiFetch(url, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  headers.set("X-CCMS-Client", CLIENT);
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers.set("X-CSRF-Token", await getCsrfToken());
  }
  return fetch(url, {
    ...options,
    method,
    headers,
    credentials: "include",
  });
}

async function fetchWithCsrfRecovery(url, options = {}) {
  const response = await rawApiFetch(url, options);
  if (
    response.status !== 403 ||
    ["GET", "HEAD", "OPTIONS"].includes((options.method || "GET").toUpperCase())
  ) {
    return response;
  }
  let message;
  try {
    message = (await response.clone().json()).message;
  } catch {
    return response;
  }
  if (message !== "CSRF validation failed") return response;
  csrfToken = undefined;
  return rawApiFetch(url, options);
}

export async function apiFetch(url, options = {}) {
  const response = await fetchWithCsrfRecovery(url, options);
  const path = new URL(url, window.location.origin).pathname;
  if (
    response.status !== 401 ||
    /\/auth\/(csrf|login|register|refresh|exchange-session-code|migrate-legacy-session)$/.test(path)
  ) {
    return response;
  }
  const refresh = await fetchWithCsrfRecovery(`${API_BASE}/auth/refresh`, {
    method: "POST",
  });
  if (!refresh.ok) {
    window.dispatchEvent(new Event("ccms:session-expired"));
    return response;
  }
  return fetchWithCsrfRecovery(url, options);
}

export async function restoreAdminSession() {
  await getCsrfToken();
  const tokenKeys = [
    "token",
    "refreshToken",
    "authToken",
    "adminToken",
    "adminRefreshToken",
    "ccms-admin-token",
  ];
  const legacyToken = tokenKeys
    .map((key) => localStorage.getItem(key))
    .find(Boolean);
  tokenKeys.forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem("user");

  let response = await fetchWithCsrfRecovery(`${API_BASE}/auth/session`);
  if (response.ok) {
    const { user } = await response.json();
    return ["admin", "super-admin"].includes(user?.role) ? user : null;
  }
  if (legacyToken) {
    response = await fetchWithCsrfRecovery(`${API_BASE}/auth/migrate-legacy-session`, {
      method: "POST",
      headers: { Authorization: `Bearer ${legacyToken}` },
    });
    if (response.ok) {
      const { user } = await response.json();
      if (["admin", "super-admin"].includes(user?.role)) return user;
    }
  }
  response = await fetchWithCsrfRecovery(`${API_BASE}/auth/refresh`, {
    method: "POST",
  });
  if (!response.ok) return null;
  response = await fetchWithCsrfRecovery(`${API_BASE}/auth/session`);
  if (!response.ok) return null;
  const { user } = await response.json();
  return ["admin", "super-admin"].includes(user?.role) ? user : null;
}

export async function logoutSession() {
  try {
    await apiFetch(`${API_BASE}/auth/logout`, { method: "POST" });
  } finally {
    csrfToken = undefined;
    [
      "token",
      "refreshToken",
      "authToken",
      "adminToken",
      "adminRefreshToken",
      "ccms-admin-token",
      "ccms-admin-session",
      "adminUser",
      "adminProfile",
      "user",
      "profile",
    ].forEach((key) => localStorage.removeItem(key));
  }
}
