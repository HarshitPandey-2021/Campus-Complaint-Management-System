const jwt = require("jsonwebtoken");
const { ObjectId } = require("mongodb");
const { normalizeRole } = require("../utils/normalizeRole");
const { getClientCookieName } = require("./csrf");

const JWT_ISSUER = "campus-complaint-management-system";
const JWT_AUDIENCE = "campus-complaint-management-system";

function getUserCollection(req) {
  return req.app.locals.collections?.Users;
}

async function loadVerifiedUser(
  req,
  res,
  token,
  { allowLegacyClaims = false } = {}
) {
  if (!process.env.JWT_SECRET) {
    res.status(503).json({ message: "Authentication is unavailable" });
    return false;
  }

  const verifyOptions = {
    algorithms: ["HS256"],
    ...(!allowLegacyClaims && {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }),
  };
  const decoded = jwt.verify(token, process.env.JWT_SECRET, verifyOptions);
  if (
    (decoded.type && decoded.type !== "access") ||
    !Number.isInteger(decoded.exp) ||
    !ObjectId.isValid(decoded.userId)
  ) {
    res.status(401).json({ message: "Invalid or expired session" });
    return false;
  }

  const Users = getUserCollection(req);
  if (!Users) {
    res.status(503).json({ message: "Authentication is unavailable" });
    return false;
  }

  const user = await Users.findOne({ _id: new ObjectId(decoded.userId) });
  if (!user || (decoded.authVersion || 0) !== (user.authVersion || 0)) {
    res.status(401).json({ message: "Invalid or expired session" });
    return false;
  }

  req.user = {
    userId: user._id.toString(),
    email: user.email,
    role: normalizeRole(user.role),
    name: user.name,
  };
  req.tokenPayload = decoded;
  return true;
}

async function auth(req, res, next) {
  const client = req.ccmsClient;
  if (!client) {
    return res.status(400).json({ message: "Invalid client application" });
  }
  const token = req.cookies?.[getClientCookieName(client, "access")];
  if (!token) {
    return res.status(401).json({ message: "Authentication required" });
  }

  try {
    if (!(await loadVerifiedUser(req, res, token))) return;
    return next();
  } catch (error) {
    if (
      ["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(
        error.name
      )
    ) {
      return res.status(401).json({ message: "Invalid or expired session" });
    }
    return next(error);
  }
}

async function legacySessionAuth(req, res, next) {
  const match = /^Bearer ([^\s]+)$/.exec(req.get("Authorization") || "");
  if (!match) {
    return res.status(401).json({ message: "Authentication required" });
  }
  try {
    if (
      !(await loadVerifiedUser(req, res, match[1], { allowLegacyClaims: true }))
    ) {
      return;
    }
    return next();
  } catch (error) {
    if (
      ["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(
        error.name
      )
    ) {
      return res.status(401).json({ message: "Invalid or expired session" });
    }
    return next(error);
  }
}

function requireRole(role) {
  return (req, res, next) => {
    const permitted =
      req.user &&
      (req.user.role === role ||
        (role === "admin" && req.user.role === "super-admin"));
    if (!permitted) {
      return res.status(403).json({ message: `Forbidden: ${role}s only` });
    }
    next();
  };
}

module.exports = {
  auth,
  legacySessionAuth,
  requireRole,
  JWT_ISSUER,
  JWT_AUDIENCE,
};
