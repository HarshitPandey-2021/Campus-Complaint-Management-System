export const API_BASE = `${window.location.origin}/api`;
const CLIENT = "student";
let csrfToken;
let csrfTokenRequest;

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

export async function createSessionCode(isAdmin) {
  const path = isAdmin ? "admin-session-code" : "session-code";
  const response = await apiFetch(`${API_BASE}/auth/${path}`, {
    method: "POST",
  });
  return handleResponse(response);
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

export async function loginApi(email, password) {
  const res = await apiFetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  return handleResponse(res);
}

export async function requestPasswordResetApi(identifier) {
  const res = await apiFetch(`${API_BASE}/auth/forgot-password/request`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ identifier }),
  });

  return handleResponse(res);
}

export async function verifyPasswordResetOtpApi(identifier, otp) {
  const res = await apiFetch(`${API_BASE}/auth/forgot-password/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ identifier, otp }),
  });

  return handleResponse(res);
}

export async function resetPasswordApi(resetToken, newPassword) {
  const res = await apiFetch(`${API_BASE}/auth/forgot-password/reset`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ resetToken, newPassword }),
  });

  return handleResponse(res);
}

export async function signupApi(name, roll, email, password) {
  const res = await apiFetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name, roll, email, password }),
  });

  return handleResponse(res);
}


// Get public stats for landing page
export async function getLandingStatsApi() {
  try {
    const res = await apiFetch(`${API_BASE}/complaints/public/stats`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    return handleResponse(res);
  } catch (error) {
    console.error("Failed to fetch landing stats:", error);
    // Return fallback values if API fails
    return {
      totalResolved: 1200,
      avgResponseTime: "24 Hrs",
      satisfactionRate: 95,
    };
  }
}