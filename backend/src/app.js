const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const multer = require("multer");
const { requestCookies } = require("./middlewares/requestCookies");
const {
  csrfProtection,
  identifyClient,
} = require("./middlewares/csrf");

const authRoutes = require("./routes/auth");
const profileRoutes = require("./routes/profile");
const complaintsRoutes = require("./routes/complaints");
const adminComplaintsRoutes = require("./routes/adminComplaints");
const filesRoutes = require("./routes/files");
const healthRoutes = require("./routes/health");

const app = express();
const additionalCorsOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const trustProxySetting = process.env.TRUST_PROXY;
const trustProxy =
  trustProxySetting === undefined
    ? process.env.NODE_ENV === "production"
      ? 1
      : false
    : Number(trustProxySetting);

if (
  trustProxy !== false &&
  (!Number.isInteger(trustProxy) || trustProxy < 0)
) {
  throw new Error("TRUST_PROXY must be a non-negative integer");
}
app.set("trust proxy", trustProxy || false);

// Basic security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// CORS settings
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || new Set([
        "https://ccms-home.vercel.app",
        "https://ccms-admin-rho.vercel.app",
        "https://ccms-student.vercel.app",
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:3001",
        ...additionalCorsOrigins,
      ]).has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
      "X-CCMS-Client",
    ],
  })
);

// Body parsing
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ limit: "1mb", extended: true }));
app.use(requestCookies);
app.use("/api", identifyClient, csrfProtection);

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/complaints", complaintsRoutes);
app.use("/api/admin/complaints", adminComplaintsRoutes);
app.use("/api/files", filesRoutes);
app.use("/", healthRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: "URL not found" });
});

// Error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "File too large. Max 10MB." });
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({ message: "Too many files. Max 6 files." });
    }
    return res.status(400).json({ message: err.message });
  }

  if (err) {
    console.error("Server error:", err.name || "Error");
    return res.status(500).json({
      message: "Internal server error",
    });
  }

  next();
});

module.exports = app;
