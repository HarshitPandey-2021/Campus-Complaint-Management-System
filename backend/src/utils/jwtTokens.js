const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const { normalizeRole } = require("./normalizeRole");
const { JWT_ISSUER, JWT_AUDIENCE } = require("../middlewares/auth");

async function createTokens(user, RefreshSessions) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required to issue authentication tokens");
  }

  const payload = {
    userId: user._id.toString(),
    email: user.email,
    role: normalizeRole(user.role),
    authVersion: user.authVersion || 0,
  };
  const jti = crypto.randomBytes(32).toString("base64url");
  const options = {
    algorithm: "HS256",
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  };

  const refreshToken = jwt.sign(
    { ...payload, type: "refresh", jti },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { ...options, expiresIn: "30d" }
  );
  const now = new Date();
  await RefreshSessions.insertOne({
    jti,
    userId: payload.userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
  });

  const token = jwt.sign(payload, process.env.JWT_SECRET, {
      ...options,
      expiresIn: process.env.JWT_EXPIRES_IN || "24h",
    });
  return {
    accessToken: token,
    refreshToken,
    accessExpiresAt: new Date(jwt.decode(token).exp * 1000),
  };
}

module.exports = { createTokens };
