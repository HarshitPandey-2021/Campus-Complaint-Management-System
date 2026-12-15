const { MongoClient } = require("mongodb");
const {
  ensureComplaintAndAdminLogIndexes,
} = require("../utils/ensureComplaintIndexes");
const {
  ensurePasswordResetUserIndex,
} = require("../utils/ensurePasswordResetUserIndex");

function normalizeMongoUri(raw) {
  let uri = String(raw || "").trim();
  if (!uri) return uri;

  // Render mistake: pasting "MONGODB_URI=mongodb+srv://..." as the value
  if (/^MONGODB_URI\s*=/i.test(uri)) {
    uri = uri.replace(/^MONGODB_URI\s*=\s*/i, "").trim();
  }
  uri = uri.replace(/^["']|["']$/g, "").trim();

  // mongodb+srv must not include :27017 (or any port) on the host
  if (uri.startsWith("mongodb+srv://")) {
    uri = uri.replace(/(@[^/?#]+):\d+(?=\/|$|\?|#)/, "$1");
  }

  return uri;
}

// DB connection
async function initializeDb() {
  const uri = normalizeMongoUri(process.env.MONGODB_URI);
  const dbName = process.env.DB_NAME;

  if (!uri || !dbName) {
    throw new Error("MONGODB_URI or DB_NAME missing");
  }

  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) {
    throw new Error(
      'MONGODB_URI must start with "mongodb://" or "mongodb+srv://"'
    );
  }

  const client = new MongoClient(uri);
  await client.connect();

  const db = client.db(dbName);
  const Users = db.collection("Users");
  const Complaints = db.collection("Complaints");
  const AdminLogs = db.collection("AdminLogs");
  const Departments = db.collection("Departments");
  const PasswordResets = db.collection("PasswordResets");
  const SessionCodes = db.collection("SessionCodes");
  const RefreshSessions = db.collection("RefreshSessions");
  const LegacySessionMigrations = db.collection("LegacySessionMigrations");
  const Counters = db.collection("Counters");

  const duplicateNormalizedEmails = await Users.aggregate([
    { $match: { email: { $type: "string" } } },
    {
      $project: {
        normalizedEmail: {
          $toLower: { $trim: { input: "$email" } },
        },
      },
    },
    { $group: { _id: "$normalizedEmail", count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 1 },
  ]).toArray();
  if (duplicateNormalizedEmails.length > 0) {
    throw new Error(
      "Duplicate normalized account emails exist. Resolve them before starting the API."
    );
  }
  await Users.updateMany(
    { email: { $type: "string" } },
    [{ $set: { email: { $toLower: { $trim: { input: "$email" } } } } }]
  );

  // DB indexes
  await Users.createIndex({ email: 1 }, { unique: true });
  await Users.createIndex(
    { email: 1 },
    {
      unique: true,
      collation: { locale: "en", strength: 2 },
      name: "email_case_insensitive_unique",
    }
  );
  await Departments.createIndex({ name: 1 }, { unique: true });
  await ensureComplaintAndAdminLogIndexes(Complaints, AdminLogs);
  await Complaints.createIndex({ assignedTo: 1 });
  await Complaints.createIndex({ subject: "text", description: "text" });

  const maxComplaintSequence = await Complaints.aggregate([
    { $match: { complaintId: /^CMP\d+$/ } },
    {
      $project: {
        sequence: {
          $convert: {
            input: { $substrBytes: ["$complaintId", 3, 100] },
            to: "long",
            onError: 0,
            onNull: 0,
          },
        },
      },
    },
    { $group: { _id: null, value: { $max: "$sequence" } } },
  ]).toArray();
  await Counters.updateOne(
    { _id: "complaintId" },
    { $max: { value: maxComplaintSequence[0]?.value || 0 } },
    { upsert: true }
  );

  // Password reset indexes (auto-expire after 1 hour)
  await PasswordResets.createIndex(
    { createdAt: 1 },
    { expireAfterSeconds: 60 * 60 }
  );
  await ensurePasswordResetUserIndex(PasswordResets);
  await PasswordResets.createIndex({ resetTokenHash: 1 }, { sparse: true });
  await PasswordResets.createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
  );
  await SessionCodes.createIndex({ codeHash: 1 }, { unique: true });
  await SessionCodes.createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
  );
  await RefreshSessions.createIndex({ jti: 1 }, { unique: true });
  await RefreshSessions.createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
  );
  await LegacySessionMigrations.createIndex(
    { tokenHash: 1 },
    { unique: true }
  );
  await LegacySessionMigrations.createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
  );

  console.log("? MongoDB connected. DB:", dbName);

  return {
    db,
    client,
    collections: {
      Users,
      Complaints,
      AdminLogs,
      Departments,
      PasswordResets,
      SessionCodes,
      RefreshSessions,
      LegacySessionMigrations,
      Counters,
    },
  };
}

module.exports = {
  initializeDb,
  normalizeMongoUri,
};
