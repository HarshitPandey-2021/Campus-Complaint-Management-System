// user-portal/src/api.js
import { resolveAppUrl } from "./utils/resolveAppUrl.js";

export const API_BASE = `${window.location.origin}/api`;
const CLIENT = "portal";
const APP_ENV = import.meta.env || {};
let csrfToken;
let csrfTokenRequest;
let sessionExchangeRequest;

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

function sendFormDataWithProgress(url, formData, onProgress, method) {
  return getCsrfToken().then(
    (token) =>
      new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open(method, url);
        request.withCredentials = true;
        request.setRequestHeader("X-CCMS-Client", CLIENT);
        request.setRequestHeader("X-CSRF-Token", token);
        request.upload.addEventListener("progress", (event) => {
          if (event.lengthComputable) {
            onProgress?.(Math.round((event.loaded / event.total) * 100));
          }
        });
        request.addEventListener("error", () => {
          reject(new Error("Network error while uploading the complaint."));
        });
        request.addEventListener("abort", () => {
          reject(new Error("Complaint upload was cancelled."));
        });
        request.addEventListener("load", () => {
          if (!request.status) {
            reject(new Error("Network error while uploading the complaint."));
            return;
          }
          const headers = new Headers();
          const contentType = request.getResponseHeader("Content-Type");
          if (contentType) headers.set("Content-Type", contentType);
          const responseBody = [204, 205, 304].includes(request.status)
            ? null
            : request.responseText;
          resolve(
            new Response(responseBody, {
              status: request.status,
              statusText: request.statusText,
              headers,
            })
          );
        });
        request.send(formData);
      })
  );
}

async function uploadFormDataWithProgress(url, formData, onProgress, method) {
  let response = await sendFormDataWithProgress(
    url,
    formData,
    onProgress,
    method
  );
  if (response.status === 403) {
    let message;
    try {
      message = (await response.clone().json()).message;
    } catch {
      return response;
    }
    if (message === "CSRF validation failed") {
      csrfToken = undefined;
      response = await sendFormDataWithProgress(
        url,
        formData,
        onProgress,
        method
      );
    }
  }

  if (response.status === 401) {
    const refresh = await fetchWithCsrfRecovery(`${API_BASE}/auth/refresh`, {
      method: "POST",
    });
    if (!refresh.ok) {
      window.dispatchEvent(new Event("ccms:session-expired"));
      return response;
    }
    response = await sendFormDataWithProgress(
      url,
      formData,
      onProgress,
      method
    );
    if (response.status === 401) {
      window.dispatchEvent(new Event("ccms:session-expired"));
    }
  }
  return response;
}

export async function apiFetch(url, options = {}) {
  const response = await fetchWithCsrfRecovery(url, options);
  const path = new URL(url, window.location.origin).pathname;
  if (
    response.status !== 401 ||
    path.endsWith("/auth/refresh") ||
    path.endsWith("/auth/login") ||
    path.endsWith("/auth/register") ||
    path.endsWith("/auth/exchange-session-code") ||
    path.endsWith("/auth/migrate-legacy-session")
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

export async function restoreSession() {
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
  if (response.ok) return (await response.json()).user;
  if (legacyToken) {
    response = await fetchWithCsrfRecovery(`${API_BASE}/auth/migrate-legacy-session`, {
      method: "POST",
      headers: { Authorization: `Bearer ${legacyToken}` },
    });
    if (response.ok) return (await response.json()).user;
  }

  response = await fetchWithCsrfRecovery(`${API_BASE}/auth/refresh`, {
    method: "POST",
  });
  if (!response.ok) return null;
  response = await fetchWithCsrfRecovery(`${API_BASE}/auth/session`);
  return response.ok ? (await response.json()).user : null;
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
      "user",
    ].forEach((key) => localStorage.removeItem(key));
  }
}

export async function fetchComplaintPdf(path) {
  const response = await apiFetch(new URL(path, window.location.origin));
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? "PDF is unavailable or you do not have access"
        : "Unable to fetch PDF"
    );
  }
  return response.blob();
}

export async function fetchComplaintImage(path) {
  const response = await apiFetch(new URL(path, window.location.origin));
  if (!response.ok) throw new Error("Unable to fetch image attachment");
  return response.blob();
}
const ADMIN_APP_URL =
  resolveAppUrl(
    APP_ENV.VITE_LOGIN_APP_URL ||
      APP_ENV.VITE_ADMIN_APP_URL ||
      (APP_ENV.DEV
        ? `${window.location.protocol}//${window.location.hostname}:5174`
        : "https://ccms-home.vercel.app/"),
    window.location,
    Boolean(APP_ENV.DEV)
  );
const LOGIN_APP_ORIGIN = new URL(ADMIN_APP_URL).origin;

export function receiveSessionTransferCode() {
  if (!window.opener) return Promise.resolve(null);
  const opener = window.opener;
  return new Promise((resolve) => {
    const finish = (code) => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve(code);
    };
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
    const timeout = window.setTimeout(() => finish(null), 25000);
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

export async function exchangeSessionCode(code) {
  if (sessionExchangeRequest?.code === code) {
    return sessionExchangeRequest.promise;
  }

  const promise = (async () => {
    const response = await apiFetch(`${API_BASE}/auth/exchange-session-code`, {
      method: "POST",
      body: JSON.stringify({ code }),
    });
    if (!response.ok) throw new Error("Session initialization failed");
    const user = (await response.json()).user;
    notifySessionTransferComplete();
    return user;
  })();
  sessionExchangeRequest = { code, promise };

  try {
    return await promise;
  } catch (error) {
    if (sessionExchangeRequest?.promise === promise) {
      sessionExchangeRequest = undefined;
    }
    throw error;
  }
}

export const getHomeURL = () => ADMIN_APP_URL;

async function apiCall(url, options = {}) {
  return apiFetch(url, options);
}

async function handleResponse(res) {
  // eslint-disable-next-line no-useless-assignment
  let data = null;

  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = data?.message || `Request failed with status ${res.status}`;
    throw new Error(message);
  }

  return data;
}

// Auth

export async function login(email, password) {
  const res = await apiFetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return handleResponse(res);
}

export async function register(userData) {
  const res = await apiFetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(userData),
  });
  return handleResponse(res);
}

// Profile

export async function getProfile() {
  try {
    const res = await apiCall(`${API_BASE}/profile`);
    return handleResponse(res);
  } catch {
    return null;
  }
}

export async function updateProfile(data) {
  const res = await apiCall(`${API_BASE}/profile`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

// ✅ FIXED: changePassword – use POST and common auth flow

export async function changePassword(currentPassword, newPassword) {
  const res = await apiCall(`${API_BASE}/auth/change-password`, {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return handleResponse(res);
}

// Stats

export async function getMyStats() {
  try {
    const res = await apiCall(`${API_BASE}/profile/stats`);
    return handleResponse(res);
  } catch {
    return { total: 0, pending: 0, inProgress: 0, resolved: 0 };
  }
}

// Complaints (student)

export async function getMyComplaints(options = {}, requestOptions = {}) {
  const query = new URLSearchParams();
  for (const key of [
    "page",
    "limit",
    "status",
    "category",
    "search",
    "sortBy",
    "direction",
  ]) {
    if (options[key] !== undefined && options[key] !== "") {
      query.set(key, String(options[key]));
    }
  }
  const signal = requestOptions.signal;
  const res = await apiCall(
    `${API_BASE}/complaints/mine?${query.toString()}`,
    signal ? { signal } : {}
  );
  const data = await handleResponse(res);
  if (!data || !Array.isArray(data.items)) {
    throw new Error("Invalid complaints list response");
  }
  return data;
}

export async function getComplaintById(id) {
  try {
    const res = await apiCall(`${API_BASE}/complaints/${id}`);
    return handleResponse(res);
  } catch {
    return null;
  }
}

export async function submitComplaintWithFiles(formData, onProgress) {
  const res = onProgress
    ? await uploadFormDataWithProgress(
        `${API_BASE}/complaints`,
        formData,
        onProgress,
        "POST"
      )
    : await apiFetch(`${API_BASE}/complaints`, {
        method: "POST",
        body: formData,
      });

  return handleResponse(res);
}

export const submitComplaint = submitComplaintWithFiles;

export async function updateComplaint(id, formData, onProgress) {
  const res = onProgress
    ? await uploadFormDataWithProgress(
        `${API_BASE}/complaints/${id}`,
        formData,
        onProgress,
        "PUT"
      )
    : await apiFetch(`${API_BASE}/complaints/${id}`, {
        method: "PUT",
        body: formData,
      });

  return handleResponse(res);
}

// Departments

export async function getDepartments() {
  try {
    const res = await apiCall(`${API_BASE}/departments`);
    return handleResponse(res);
  } catch {
    return [];
  }
}

// PDF helpers

export function getViewablePdfUrl(url) {
  return url || null;
}

export async function viewPdf(url) {
  if (!url) throw new Error("No PDF URL provided");
  const response = await apiFetch(new URL(url, window.location.origin));
  if (!response.ok) throw new Error("Failed to fetch PDF");

  const blob = await response.blob();
  const pdfBlob = new Blob([blob], { type: "application/pdf" });
  const blobUrl = window.URL.createObjectURL(pdfBlob);
  window.open(blobUrl, "_blank");
  return blobUrl;
}

export async function downloadPdf(url, filename = "document.pdf") {
  if (!url) throw new Error("No PDF URL provided");
  const response = await apiFetch(new URL(url, window.location.origin));
  if (!response.ok) throw new Error("Failed to fetch PDF");

  const blob = await response.blob();
  const pdfBlob = new Blob([blob], { type: "application/pdf" });
  const blobUrl = window.URL.createObjectURL(pdfBlob);

  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    window.URL.revokeObjectURL(blobUrl);
  }, 100);

  return true;
}

const api = {
  login,
  register,
  getProfile,
  updateProfile,
  changePassword,
  getMyStats,
  getMyComplaints,
  getComplaintById,
  submitComplaintWithFiles,
  submitComplaint,
  updateComplaint,
  getDepartments,
  getViewablePdfUrl,
  viewPdf,
  downloadPdf,
};

export default api;
