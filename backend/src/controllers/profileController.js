// Profile logic

const { ObjectId } = require("mongodb");
const { toObjectId } = require("../utils/toObjectId");
const { buildProfileStatsPipeline } = require("../utils/complaintStatsPipelines");

function getCollections(req) {
  return req.app.locals.collections;
}

// Get profile
async function getProfile(req, res) {
  try {
    const { Users } = getCollections(req);
    const user = await Users.findOne(
      { _id: toObjectId(ObjectId, req.user.userId) },
      { projection: { password: 0 } }
    );
    if (!user) return res.status(404).json({ message: "Not found" });
    res.json(user);
  } catch (e) {
    console.error("Profile fetch error:", e.name || "Error");
    res.status(500).json({ message: "Internal server error" });
  }
}

// Update profile
async function updateProfile(req, res) {
  try {
    const { Users } = getCollections(req);
    const allowedFields = {};
    const body = req.body || {};
    if ("name" in body) {
      if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 100) {
        return res.status(400).json({ message: "Invalid name" });
      }
      allowedFields.name = body.name.trim();
    }
    if ("phone" in body) {
      if (typeof body.phone !== "string" || body.phone.length > 40) {
        return res.status(400).json({ message: "Invalid phone number" });
      }
      allowedFields.phone = body.phone.trim();
    }
    allowedFields.updatedAt = new Date();

    await Users.updateOne(
      { _id: toObjectId(ObjectId, req.user.userId) },
      { $set: allowedFields }
    );

    res.json({ message: "Profile updated" });
  } catch (e) {
    console.error("Profile update error:", e.name || "Error");
    res.status(500).json({ message: "Internal server error" });
  }
}

// Profile stats
async function getProfileStats(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const [stats = {}] = await Complaints.aggregate(
      buildProfileStatsPipeline(req.user.userId)
    ).toArray();
    res.json({
      total: stats.total || 0,
      pending: stats.pending || 0,
      inProgress: stats.inProgress || 0,
      resolved: stats.resolved || 0,
    });
  } catch {
    res.status(500).json({ message: "Failed to fetch stats" });
  }
}

module.exports = {
  getProfile,
  updateProfile,
  getProfileStats,
};

