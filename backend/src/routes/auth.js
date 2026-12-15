// Auth routes

const express = require("express");
const router = express.Router();

const authController = require("../controllers/authController");
const {
  auth,
  legacySessionAuth,
  requireRole,
} = require("../middlewares/auth");
const {
  authLimit,
  loginLimit,
  registerLimit,
  passwordResetRequestLimit,
  passwordResetVerifyLimit,
  passwordResetLimit,
} = require("../middlewares/rateLimits");

// Public auth routes
router.get("/csrf", authController.getCsrfToken);
router.post("/register", registerLimit, authController.register);
router.post("/login", loginLimit, authController.login);
router.post("/refresh", authLimit, authController.refresh);
router.get("/session", auth, authController.getSession);
router.post(
  "/migrate-legacy-session",
  authLimit,
  legacySessionAuth,
  authController.migrateLegacySession
);
router.post(
  "/session-code",
  authLimit,
  auth,
  authController.createSessionCode
);
router.post(
  "/admin-session-code",
  authLimit,
  auth,
  requireRole("admin"),
  authController.createSessionCode
);
router.post(
  "/exchange-session-code",
  authLimit,
  authController.exchangeSessionCode
);
router.post(
  "/exchange-admin-code",
  authLimit,
  authController.exchangeSessionCode
);
router.post(
  "/forgot-password/request",
  passwordResetRequestLimit,
  authController.requestPasswordReset
);
router.post(
  "/forgot-password/verify",
  passwordResetVerifyLimit,
  authController.verifyPasswordResetOtp
);
router.post(
  "/forgot-password/reset",
  passwordResetLimit,
  authController.resetPassword
);

// Protected auth routes
router.post("/change-password", authLimit, auth, authController.changePassword);
router.post("/logout", authLimit, auth, authController.logout);

module.exports = router;
