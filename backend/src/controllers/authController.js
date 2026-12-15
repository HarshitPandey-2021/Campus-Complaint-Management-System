// Auth logic

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const { normalizeRole } = require("../utils/normalizeRole");
const { sendEmail, isEmailReady } = require("../utils/emailService");
const { ObjectId } = require("mongodb");
const { toObjectId } = require("../utils/toObjectId");
const { createTokens } = require("../utils/jwtTokens");
const { JWT_ISSUER, JWT_AUDIENCE } = require("../middlewares/auth");
const {
  clearCookie,
  getClientCookieName,
  setCookie,
  issueCsrfToken,
} = require("../middlewares/csrf");

function setSessionCookies(req, res, tokens) {
  const accessMaxAge = Math.max(
    0,
    Math.floor((tokens.accessExpiresAt.getTime() - Date.now()) / 1000)
  );
  setCookie(
    res,
    getClientCookieName(req.ccmsClient, "access"),
    tokens.accessToken,
    { httpOnly: true, maxAge: accessMaxAge }
  );
  setCookie(
    res,
    getClientCookieName(req.ccmsClient, "refresh"),
    tokens.refreshToken,
    { httpOnly: true, maxAge: 30 * 24 * 60 * 60 }
  );
}

function clearSessionCookies(req, res) {
  clearCookie(res, getClientCookieName(req.ccmsClient, "access"), {
    httpOnly: true,
  });
  clearCookie(res, getClientCookieName(req.ccmsClient, "refresh"), {
    httpOnly: true,
  });
}

function getSaltRounds() {
  const raw = process.env.SALT_ROUNDS;
  const n = Number.parseInt(raw, 10);
  // Keep it sane: bcrypt cost too high can DOS your server
  if (Number.isFinite(n) && n >= 8 && n <= 15) return n;
  return 10;
}

function isStrongPassword(password) {
  // 8+ chars, 1 uppercase, 1 lowercase, 1 special symbol
  return (
    typeof password === "string" &&
    Buffer.byteLength(password, "utf8") <= 72 &&
    /^(?=.*[A-Z])(?=.*[a-z])(?=.*[^A-Za-z0-9]).{8,}$/.test(password)
  );
}

function strongPasswordMessage() {
  return "Password must be at least 8 characters and include 1 uppercase, 1 lowercase, and 1 special character.";
}

function getCollections(req) {
  return req.app.locals.collections;
}

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

async function sendOtpEmail(to, otp) {
  const result = await sendEmail({
    to,
    subject: "CCMS Password Reset OTP",
    textContent: `Your CCMS password reset OTP is: ${otp}. This code is valid for 10 minutes.`,
  });

  if (result?.skipped && process.env.NODE_ENV === "production") {
    throw new Error("No email provider configured (BREVO_API_KEY or SMTP)");
  }
}

async function findUserByIdentifier(Users, identifier) {
  if (typeof identifier !== "string" || !identifier.trim()) return null;

  const email = identifier.trim().toLowerCase();
  const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = await Users.find({
    email: { $regex: `^${escapedEmail}$`, $options: "i" },
  })
    .limit(2)
    .toArray();
  if (matches.length > 1) {
    const error = new Error("Multiple accounts have the same normalized email");
    error.code = "DUPLICATE_NORMALIZED_EMAIL";
    throw error;
  }
  return matches[0] || null;
}

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: normalizeRole(user.role),
    ...(user.roll && { roll: user.roll }),
    ...(user.createdAt && { createdAt: user.createdAt }),
  };
}

// Register
async function register(req, res) {
  try {
    const { name, email, password, roll } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== "string"
    ) {
      return res.status(400).json({ message: "Missing required fields" });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(503).json({ message: "Registration is unavailable" });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({ message: strongPasswordMessage() });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedName = name.trim();
    const normalizedRoll = typeof roll === "string" ? roll.trim() : "";

    if (!normalizedRoll) {
      return res
        .status(400)
        .json({ message: "Roll number required for students" });
    }

    const { Users, RefreshSessions } = getCollections(req);

    const existing = await findUserByIdentifier(Users, normalizedEmail);
    if (existing) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const hash = await bcrypt.hash(password, getSaltRounds());
    const now = new Date();

    const newUser = {
      name: normalizedName,
      email: normalizedEmail,
      password: hash,
      role: "student",
      roll: normalizedRoll,
      createdAt: now,
      updatedAt: now,
      authVersion: 0,
    };

    const r = await Users.insertOne(newUser);
    newUser._id = r.insertedId;
    const tokens = await createTokens(newUser, RefreshSessions);
    setSessionCookies(req, res, tokens);

    res.status(201).json({
      user: toPublicUser(newUser),
    });
  } catch (e) {
    if (e.code === 11000 || e.code === "DUPLICATE_NORMALIZED_EMAIL") {
      return res.status(409).json({ message: "Email already registered" });
    }
    console.error("Register error:", e.name);
    res.status(500).json({ message: "Internal server error" });
  }
}

// Login
async function login(req, res) {
  const { email, password } = req.body || {};

  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(400).json({ message: "Email and password required" });
  }

  try {
    // Fail fast with actionable errors if deployment env isn't set.
    const collections = req.app?.locals?.collections;
    if (!collections?.Users) {
      return res.status(503).json({
        message:
          "Database not initialized yet. Please wait a moment and try again.",
      });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        message:
          "Server misconfigured: JWT_SECRET is missing. Please set it in Render env vars.",
      });
    }

    const { Users, RefreshSessions } = getCollections(req);
    const user = await findUserByIdentifier(Users, email);

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (user.email !== normalizedEmail) {
      await Users.updateOne(
        { _id: user._id },
        { $set: { email: normalizedEmail, updatedAt: new Date() } }
      );
      user.email = normalizedEmail;
    }

    const tokens = await createTokens(user, RefreshSessions);
    setSessionCookies(req, res, tokens);

    res.status(200).json({
      user: toPublicUser(user),
      role: normalizeRole(user.role),
    });
  } catch (e) {
    console.error("Login error:", e.name);
    res.status(500).json({ message: "Internal server error" });
  }
}

// Refresh token
async function refresh(req, res) {
  try {
    const refreshToken = req.cookies?.[
      getClientCookieName(req.ccmsClient, "refresh")
    ];
    if (!refreshToken) {
      return res.status(401).json({ message: "Refresh token required" });
    }
    const refreshSecret =
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    if (!refreshSecret) {
      return res.status(503).json({ message: "Authentication is unavailable" });
    }

    const decoded = jwt.verify(
      refreshToken,
      refreshSecret,
      {
        algorithms: ["HS256"],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      }
    );

    if (
      decoded.type !== "refresh" ||
      !Number.isInteger(decoded.exp) ||
      typeof decoded.jti !== "string" ||
      !ObjectId.isValid(decoded.userId)
    ) {
      return res.status(401).json({ message: "Invalid refresh token type" });
    }

    const { Users, RefreshSessions } = getCollections(req);
    const user = await Users.findOne({
      _id: toObjectId(ObjectId, decoded.userId),
    });
    if (!user || (decoded.authVersion || 0) !== (user.authVersion || 0)) {
      return res.status(401).json({ message: "Invalid or expired refresh token" });
    }

    const consumed = await RefreshSessions.updateOne({
      jti: decoded.jti,
      userId: decoded.userId,
      expiresAt: { $gt: new Date() },
      consumedAt: { $exists: false },
    }, {
      $set: { consumedAt: new Date() },
    });
    if (!consumed.modifiedCount) {
      return res.status(401).json({ message: "Invalid or expired refresh token" });
    }

    const tokens = await createTokens(user, RefreshSessions);
    setSessionCookies(req, res, tokens);
    return res.json({ user: toPublicUser(user) });
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({ message: "Invalid or expired refresh token" });
    }
    console.error("Refresh token error:", error.name);
    return res.status(503).json({ message: "Authentication is unavailable" });
  }
}

// Change password
async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return res
        .status(400)
        .json({ message: "Current and new password required" });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({ message: strongPasswordMessage() });
    }

    const { Users, AdminLogs, RefreshSessions } = getCollections(req);

    const user = await Users.findOne({
      _id: toObjectId(ObjectId, req.user.userId),
    });

    if (!user) return res.status(404).json({ message: "User not found" });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Current password incorrect" });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        message: "New password cannot be same as current password",
      });
    }

    const hash = await bcrypt.hash(newPassword, getSaltRounds());

    await Users.updateOne(
      { _id: toObjectId(ObjectId, req.user.userId) },
      { $set: { password: hash, updatedAt: new Date() }, $inc: { authVersion: 1 } }
    );
    await RefreshSessions.deleteMany({ userId: req.user.userId });
    clearSessionCookies(req, res);

    if (["admin", "super-admin"].includes(req.user.role)) {
      await AdminLogs.insertOne({
        adminId: req.user.userId,
        action: "CHANGE_PASSWORD",
        timestamp: new Date(),
      });
    }

    return res.json({ message: "Password changed successfully" });
  } catch (e) {
    console.error("Change password error:", e.name);
    return res.status(500).json({ message: "Internal server error" });
  }
}

async function logout(req, res) {
  try {
    const { Users, RefreshSessions } = getCollections(req);
    await Users.updateOne(
      { _id: toObjectId(ObjectId, req.user.userId) },
      { $inc: { authVersion: 1 }, $set: { updatedAt: new Date() } }
    );
    await RefreshSessions.deleteMany({ userId: req.user.userId });
    clearSessionCookies(req, res);
    return res.json({ message: "Logged out" });
  } catch (error) {
    console.error("Logout failed:", error.name);
    return res.status(500).json({ message: "Unable to invalidate session" });
  }
}

async function requestPasswordReset(req, res) {
  try {
    const { identifier } = req.body || {};

    if (typeof identifier !== "string" || !identifier.trim()) {
      return res.status(400).json({ message: "Email is required" });
    }

    const { Users, PasswordResets } = getCollections(req);
    const user = await findUserByIdentifier(Users, identifier);
    if (user && user.email !== identifier.trim().toLowerCase()) {
      await Users.updateOne(
        { _id: user._id },
        { $set: { email: identifier.trim().toLowerCase() } }
      );
      user.email = identifier.trim().toLowerCase();
    }
    if (user && !(process.env.NODE_ENV === "production" && !isEmailReady())) {
      const otp = generateOtp();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);
      const otpHash = await bcrypt.hash(otp, getSaltRounds());

      await PasswordResets.updateOne(
        { userId: user._id.toString() },
        {
          $set: {
            otpHash,
            attempts: 0,
            createdAt: now,
            expiresAt,
          },
          $unset: { verifiedAt: "", resetTokenHash: "" },
        },
        { upsert: true }
      );

      try {
        await sendOtpEmail(user.email, otp);
      } catch (error) {
        console.error(
          "Password reset email delivery failed:",
          error.code || "EMAIL_DELIVERY_ERROR"
        );
        await PasswordResets.deleteOne({
          userId: user._id.toString(),
          createdAt: now,
        });
      }
    }

    return res.json({
      message: "If an account exists for this address, a reset code will be sent.",
    });
  } catch (e) {
    console.error("requestPasswordReset error:", e.name);
    return res.status(500).json({ message: "Internal server error" });
  }
}

async function verifyPasswordResetOtp(req, res) {
  try {
    const { identifier, otp } = req.body || {};

    if (
      typeof identifier !== "string" ||
      typeof otp !== "string" ||
      !/^\d{6}$/.test(otp)
    ) {
      return res
        .status(400)
        .json({ message: "Email and OTP are required" });
    }

    const { Users, PasswordResets } = getCollections(req);

    const user = await findUserByIdentifier(Users, identifier);
    if (!user) {
      return res.status(400).json({ message: "Invalid email or OTP" });
    }

    const now = new Date();
    const reset = await PasswordResets.findOne({
      userId: user._id.toString(),
      expiresAt: { $gt: now },
      attempts: { $lt: 5 },
      verifiedAt: { $exists: false },
    });
    if (!reset) {
      return res.status(400).json({ message: "Invalid email or OTP" });
    }

    const isMatch = await bcrypt.compare(otp, reset.otpHash);
    if (!isMatch) {
      await PasswordResets.updateOne(
        {
          _id: reset._id,
          attempts: { $lt: 5 },
          expiresAt: { $gt: now },
          verifiedAt: { $exists: false },
        },
        { $inc: { attempts: 1 } }
      );
      await PasswordResets.deleteOne({
        _id: reset._id,
        attempts: { $gte: 5 },
        verifiedAt: { $exists: false },
      });
      return res.status(400).json({ message: "Invalid email or OTP" });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");
    const verified = await PasswordResets.updateOne(
      {
        _id: reset._id,
        attempts: { $lt: 5 },
        expiresAt: { $gt: now },
        verifiedAt: { $exists: false },
      },
      { $set: { verifiedAt: now, resetTokenHash } }
    );
    if (!verified.modifiedCount) {
      return res.status(400).json({ message: "Invalid email or OTP" });
    }

    return res.json({ message: "OTP verified", resetToken });
  } catch (e) {
    console.error("verifyPasswordResetOtp error:", e.name);
    return res.status(500).json({ message: "Internal server error" });
  }
}

async function resetPassword(req, res) {
  try {
    const { resetToken, newPassword } = req.body || {};

    if (
      typeof resetToken !== "string" ||
      !resetToken ||
      typeof newPassword !== "string" ||
      !newPassword
    ) {
      return res
        .status(400)
        .json({ message: "Reset token and new password are required" });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({ message: strongPasswordMessage() });
    }

    const { Users, PasswordResets, RefreshSessions } = getCollections(req);
    const resetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");
    const now = new Date();
    const resetResult = await PasswordResets.findOneAndDelete({
      resetTokenHash,
      expiresAt: { $gt: now },
      verifiedAt: { $exists: true },
      attempts: { $lt: 5 },
    });
    const reset = resetResult?.value || resetResult;
    if (!reset) {
      return res.status(400).json({ message: "Invalid or expired reset token" });
    }

    const userId = reset.userId;
    const user = await Users.findOne({
      _id: toObjectId(ObjectId, userId),
    });
    if (!user) return res.status(400).json({ message: "Invalid reset request" });

    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    if (isSamePassword) {
      return res.status(400).json({
        message: "New password cannot be same as old password",
      });
    }

    const hash = await bcrypt.hash(newPassword, getSaltRounds());

    const result = await Users.updateOne(
      { _id: toObjectId(ObjectId, userId) },
      {
        $set: { password: hash, updatedAt: new Date() },
        $inc: { authVersion: 1 },
      }
    );

    if (!result.matchedCount) {
      return res.status(400).json({ message: "Invalid reset request" });
    }
    if (!result.modifiedCount) {
      return res.status(400).json({ message: "Password was not changed" });
    }
    await RefreshSessions.deleteMany({ userId });
    clearSessionCookies(req, res);

    return res.json({ message: "Password reset successfully" });
  } catch (e) {
    console.error("resetPassword error:", e.name);
    return res.status(500).json({ message: "Internal server error" });
  }
}

// A short-lived code moves an authenticated session between the login app and role app.
async function createSessionCode(req, res) {
  try {
    const { SessionCodes } = getCollections(req);
    if (!["student", "admin", "super-admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "This account cannot start a session" });
    }

    const code = crypto.randomBytes(32).toString("base64url");
    const now = new Date();
    await SessionCodes.insertOne({
      codeHash: crypto.createHash("sha256").update(code).digest("hex"),
      userId: req.user.userId,
      purpose: "login-transfer",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 2 * 60 * 1000),
    });

    res.json({ code });
  } catch (error) {
    console.error("Session code generation error:", error.name);
    res.status(500).json({ message: "Failed to start session" });
  }
}

async function exchangeSessionCode(req, res) {
  try {
    const { code } = req.body || {};

    if (typeof code !== "string" || code.length > 128 || !code) {
      return res.status(400).json({ message: "Invalid or expired code" });
    }

    const { SessionCodes, Users, RefreshSessions } = getCollections(req);
    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    const result = await SessionCodes.findOneAndDelete({
      codeHash,
      purpose: "login-transfer",
      expiresAt: { $gt: new Date() },
    });
    const sessionCode = result?.value || result;
    if (!sessionCode || !ObjectId.isValid(sessionCode.userId)) {
      return res.status(401).json({ message: "Invalid or expired code" });
    }

    const user = await Users.findOne({
      _id: toObjectId(ObjectId, sessionCode.userId),
    });
    if (!user) {
      return res.status(401).json({ message: "Invalid or expired code" });
    }
    if (
      (req.ccmsClient === "admin" &&
        !["admin", "super-admin"].includes(normalizeRole(user.role))) ||
      (req.ccmsClient === "portal" && normalizeRole(user.role) !== "student")
    ) {
      return res.status(403).json({ message: "Account cannot access this portal" });
    }

    const tokens = await createTokens(user, RefreshSessions);
    setSessionCookies(req, res, tokens);

    res.json({
      user: toPublicUser(user),
    });
  } catch (error) {
    console.error("Code exchange error:", error.name);
    res.status(500).json({ message: "Failed to establish session" });
  }
}

async function getCsrfToken(req, res) {
  return res.json({ csrfToken: issueCsrfToken(req, res) });
}

async function getSession(req, res) {
  const { Users } = getCollections(req);
  const user = await Users.findOne({
    _id: toObjectId(ObjectId, req.user.userId),
  });
  if (!user) return res.status(401).json({ message: "Invalid or expired session" });
  return res.json({ user: toPublicUser(user) });
}

async function migrateLegacySession(req, res) {
  try {
    const { LegacySessionMigrations, RefreshSessions, Users } =
      getCollections(req);
    const match = /^Bearer ([^\s]+)$/.exec(req.get("Authorization") || "");
    if (!match || !req.tokenPayload?.exp) {
      return res.status(401).json({ message: "Legacy session is invalid" });
    }

    const tokenHash = crypto.createHash("sha256").update(match[1]).digest("hex");
    try {
      await LegacySessionMigrations.insertOne({
        tokenHash,
        userId: req.user.userId,
        migratedAt: new Date(),
        expiresAt: new Date(req.tokenPayload.exp * 1000),
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(401).json({ message: "Legacy session was already migrated" });
      }
      throw error;
    }

    const user = await Users.findOne({
      _id: toObjectId(ObjectId, req.user.userId),
    });
    const tokens = await createTokens(user, RefreshSessions);
    setSessionCookies(req, res, tokens);
    return res.json({ user: toPublicUser(user) });
  } catch (error) {
    console.error("Legacy session migration failed:", error.name);
    return res.status(500).json({ message: "Unable to migrate this session" });
  }
}

module.exports = {
  register,
  login,
  refresh,
  changePassword,
  logout,
  createSessionCode,
  exchangeSessionCode,
  getCsrfToken,
  getSession,
  migrateLegacySession,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
};
