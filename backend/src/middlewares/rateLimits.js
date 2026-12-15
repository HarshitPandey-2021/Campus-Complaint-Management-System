const { rateLimit } = require("express-rate-limit");

function authenticatedUserKey(req) {
  const userId = req.user?.userId;
  if (typeof userId !== "string" || !userId) {
    throw new Error("Authenticated user is required for this rate limit");
  }
  return `user:${userId}`;
}

function createRateLimit(limit, windowMs, keyGenerator) {
  return rateLimit({
    windowMs,
    limit,
    ...(keyGenerator && { keyGenerator }),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many requests. Please try again later." },
  });
}

const authLimit = createRateLimit(30, 15 * 60 * 1000);
const loginLimit = createRateLimit(10, 15 * 60 * 1000);
const registerLimit = createRateLimit(5, 60 * 60 * 1000);
const passwordResetRequestLimit = createRateLimit(3, 60 * 60 * 1000);
const passwordResetVerifyLimit = createRateLimit(10, 15 * 60 * 1000);
const passwordResetLimit = createRateLimit(5, 15 * 60 * 1000);
const complaintCreateLimit = createRateLimit(5, 60 * 60 * 1000);
const complaintUpdateLimit = createRateLimit(20, 15 * 60 * 1000);
const adminReadLimit = createRateLimit(
  120,
  15 * 60 * 1000,
  authenticatedUserKey
);
const adminActionLimit = createRateLimit(
  30,
  15 * 60 * 1000,
  authenticatedUserKey
);
const sensitiveComplaintLimit = createRateLimit(
  5,
  15 * 60 * 1000,
  authenticatedUserKey
);
const fileAccessLimit = createRateLimit(60, 15 * 60 * 1000);

module.exports = {
  adminActionLimit,
  adminReadLimit,
  authenticatedUserKey,
  authLimit,
  loginLimit,
  registerLimit,
  passwordResetRequestLimit,
  passwordResetVerifyLimit,
  passwordResetLimit,
  complaintCreateLimit,
  complaintUpdateLimit,
  sensitiveComplaintLimit,
  fileAccessLimit,
};
