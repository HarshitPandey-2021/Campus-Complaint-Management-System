require("dotenv").config();

const bcrypt = require("bcryptjs");
const { MongoClient } = require("mongodb");
const { normalizeMongoUri } = require("../src/config/db");

function getSaltRounds() {
  const parsed = Number.parseInt(process.env.SALT_ROUNDS, 10);
  return Number.isInteger(parsed) && parsed >= 8 && parsed <= 15 ? parsed : 10;
}

async function createAdmin() {
  const {
    ALLOW_ADMIN_PROVISIONING,
    ALLOW_PRODUCTION_ADMIN_PROVISIONING,
    ADMIN_PROVISIONING_DB_NAME,
    ADMIN_EMAIL,
    ADMIN_NAME,
    ADMIN_PASSWORD,
    ADMIN_ROLE = "admin",
    DB_NAME,
  } = process.env;

  if (ALLOW_ADMIN_PROVISIONING !== "true") {
    throw new Error("Set ALLOW_ADMIN_PROVISIONING=true to authorize this operation.");
  }
  if (
    process.env.NODE_ENV === "production" &&
    ALLOW_PRODUCTION_ADMIN_PROVISIONING !== "true"
  ) {
    throw new Error("Production provisioning requires explicit authorization.");
  }
  if (!DB_NAME || ADMIN_PROVISIONING_DB_NAME !== DB_NAME) {
    throw new Error("ADMIN_PROVISIONING_DB_NAME must exactly match DB_NAME.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ADMIN_EMAIL || "")) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }
  if (typeof ADMIN_NAME !== "string" || !ADMIN_NAME.trim()) {
    throw new Error("ADMIN_NAME is required.");
  }
  if (
    typeof ADMIN_PASSWORD !== "string" ||
    Buffer.byteLength(ADMIN_PASSWORD, "utf8") > 72 ||
    !/^(?=.*[A-Z])(?=.*[a-z])(?=.*[^A-Za-z0-9]).{12,}$/.test(ADMIN_PASSWORD)
  ) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters with upper, lower, and symbol.");
  }
  if (!["admin", "super-admin"].includes(ADMIN_ROLE)) {
    throw new Error("ADMIN_ROLE must be admin or super-admin.");
  }

  const uri = normalizeMongoUri(process.env.MONGODB_URI);
  if (!uri) throw new Error("MONGODB_URI is required.");

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const Users = client.db(DB_NAME).collection("Users");
    const email = ADMIN_EMAIL.trim().toLowerCase();
    const existing = await Users.find({
      email: { $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    })
      .limit(1)
      .toArray();
    if (existing.length) {
      throw new Error("An account already exists for that email address.");
    }

    if (await Users.countDocuments({ role: { $in: ["admin", "super-admin"] } })) {
      throw new Error("An administrator already exists; refusing duplicate provisioning.");
    }

    const now = new Date();
    await Users.insertOne({
      name: ADMIN_NAME.trim(),
      email,
      password: await bcrypt.hash(ADMIN_PASSWORD, getSaltRounds()),
      role: ADMIN_ROLE,
      authVersion: 0,
      createdAt: now,
      updatedAt: now,
    });
    console.log("Administrator account created.");
  } finally {
    await client.close();
  }
}

createAdmin().catch((error) => {
  console.error("Administrator provisioning failed:", error.message);
  process.exitCode = 1;
});
