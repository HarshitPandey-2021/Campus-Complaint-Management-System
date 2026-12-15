// Admin-only complaint routes

const express = require("express");
const router = express.Router();
const complaintsController = require("../controllers/complaintsController");
const { auth, requireRole } = require("../middlewares/auth");
const { sensitiveComplaintLimit } = require("../middlewares/rateLimits");

router.put(
  "/:id/status",
  auth,
  requireRole("admin"),
  sensitiveComplaintLimit,
  complaintsController.updateComplaintStatus
);
router.put(
  "/:id/assign",
  auth,
  requireRole("admin"),
  sensitiveComplaintLimit,
  complaintsController.assignComplaint
);

module.exports = router;

