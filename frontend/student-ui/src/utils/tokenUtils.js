const ADMIN_SESSION_KEY = "ccms-admin-session";

export function saveAdminSession(user) {
  if (!user) return;
  localStorage.setItem(
    ADMIN_SESSION_KEY,
    JSON.stringify({
      id: user.id || user._id,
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

export function clearAdminSession() {
  localStorage.removeItem(ADMIN_SESSION_KEY);
}
