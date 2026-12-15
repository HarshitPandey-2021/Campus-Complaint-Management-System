// Normalize role
function normalizeRole(role) {
  const r = typeof role === "string" ? role.trim().toLowerCase() : "";
  if (r === "super-admin" || r === "superadmin") return "super-admin";
  if (r === "admin") return "admin";
  return "student";
}

module.exports = { normalizeRole };
