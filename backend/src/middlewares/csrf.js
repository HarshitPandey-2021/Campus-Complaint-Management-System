const crypto = require("node:crypto");

const CLIENTS = new Set(["student", "admin", "portal"]);
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getClientCookieName(client, kind) {
  const prefix = process.env.NODE_ENV === "production" ? "__Host-" : "";
  return `${prefix}ccms-${client}-${kind}`;
}

function getAllowedOrigins() {
  return new Set([
    "https://ccms-home.vercel.app",
    "https://ccms-admin-rho.vercel.app",
    "https://ccms-student.vercel.app",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:3001",
    ...(process.env.CORS_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ]);
}

function identifyClient(req, res, next) {
  const client = req.get("X-CCMS-Client");
  if (!CLIENTS.has(client)) {
    return res.status(400).json({ message: "Invalid client application" });
  }
  req.ccmsClient = client;
  next();
}

function cookieAttributes({ httpOnly = false, maxAge, clear = false } = {}) {
  const attributes = [
    "Path=/",
    "SameSite=Lax",
    ...(httpOnly ? ["HttpOnly"] : []),
    ...(process.env.NODE_ENV === "production" ? ["Secure"] : []),
  ];
  if (clear) {
    attributes.push("Max-Age=0", "Expires=Thu, 01 Jan 1970 00:00:00 GMT");
  } else if (Number.isFinite(maxAge)) {
    attributes.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  }
  return attributes.join("; ");
}

function setCookie(res, name, value, options = {}) {
  const serialized = `${name}=${encodeURIComponent(value)}; ${cookieAttributes(options)}`;
  res.append("Set-Cookie", serialized);
}

function clearCookie(res, name, options = {}) {
  setCookie(res, name, "", { ...options, clear: true });
}

function issueCsrfToken(req, res) {
  const token = crypto.randomBytes(32).toString("base64url");
  setCookie(res, getClientCookieName(req.ccmsClient, "csrf"), token, {
    maxAge: 2 * 60 * 60,
  });
  return token;
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get("Origin");
  if (!origin || !getAllowedOrigins().has(origin)) {
    return res.status(403).json({ message: "Request origin is not allowed" });
  }

  const cookie = req.cookies[getClientCookieName(req.ccmsClient, "csrf")];
  const header = req.get("X-CSRF-Token");
  if (
    typeof cookie !== "string" ||
    typeof header !== "string" ||
    cookie.length !== header.length ||
    !crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header))
  ) {
    return res.status(403).json({ message: "CSRF validation failed" });
  }
  next();
}

module.exports = {
  CLIENTS,
  clearCookie,
  csrfProtection,
  getAllowedOrigins,
  getClientCookieName,
  identifyClient,
  issueCsrfToken,
  setCookie,
};
