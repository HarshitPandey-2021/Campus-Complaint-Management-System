import { logoutSession } from "./apiClient.js";

const ADMIN_SESSION_KEY = "ccms-admin-session";

export function saveAdminSession(user) {
  if (!user) return;
  for (const key of [
    "token",
    "refreshToken",
    "authToken",
    "adminToken",
    "adminRefreshToken",
    "ccms-admin-token",
  ]) {
    localStorage.removeItem(key);
  }
  localStorage.setItem(
    ADMIN_SESSION_KEY,
    JSON.stringify({
      userId: user.userId || user.id || user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    })
  );
}

export function getAdminUser() {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const getHomeURL = () => {
  if (import.meta.env.VITE_LOGIN_APP_URL) return import.meta.env.VITE_LOGIN_APP_URL;
  if (import.meta.env.VITE_ADMIN_APP_URL) return import.meta.env.VITE_ADMIN_APP_URL;
  if (import.meta.env.DEV) {
    return `${window.location.protocol}//${window.location.hostname}:5174`;
  }
  return "https://ccms-home.vercel.app/";
};

export async function logoutAdmin() {
  try {
    await logoutSession();
  } finally {
    window.dispatchEvent(new Event("ccms:logout"));
    window.location.replace(getHomeURL());
  }
}
