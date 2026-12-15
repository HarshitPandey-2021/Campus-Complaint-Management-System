const express = require("express");
const router = express.Router();
const complaintsController = require("../controllers/complaintsController");
const { auth, requireRole } = require("../middlewares/auth");
const upload = require("../middlewares/upload");
const {
  adminActionLimit,
  adminReadLimit,
  complaintCreateLimit,
  complaintUpdateLimit,
  sensitiveComplaintLimit,
} = require("../middlewares/rateLimits");

// Student complaint routes
router.post(
  "/",
  auth,
  requireRole("student"),
  complaintCreateLimit,
  upload.fields([
    { name: "images", maxCount: 3 },
    { name: "pdfDocument", maxCount: 1 },
  ]),
  complaintsController.createComplaint
);

router.get(
  "/mine",
  auth,
  requireRole("student"),
  complaintsController.getUserComplaints
);

// Admin complaint routes
router.get(
  "/admin/all",
  auth,
  requireRole("admin"),
  adminReadLimit,
  complaintsController.getAllComplaints
);

router.get(
  "/admin/analytics",
  auth,
  requireRole("admin"),
  adminReadLimit,
  complaintsController.getAnalytics
);

router.get(
  "/admin/unread",
  auth,
  requireRole("admin"),
  adminReadLimit,
  complaintsController.getUnreadComplaints
);

router.get(
  "/admin/notifications",
  auth,
  requireRole("admin"),
  adminReadLimit,
  complaintsController.getAdminNotifications
);

router.get(
  "/admin/notifications/count",
  auth,
  requireRole("admin"),
  adminReadLimit,
  complaintsController.getUnreadNotificationCount
);

router.patch(
  "/admin/notifications/read-all",
  auth,
  requireRole("admin"),
  adminActionLimit,
  complaintsController.markAllNotificationsRead
);

router.patch(
  "/admin/:id/read",
  auth,
  requireRole("admin"),
  adminActionLimit,
  complaintsController.markComplaintRead
);

router.post(
  "/admin/:id/unmask",
  auth,
  requireRole("super-admin"),
  sensitiveComplaintLimit,
  complaintsController.unmaskAnonymousIdentity
);

// Public stats routes
router.get("/public/stats", complaintsController.getPublicStats);

router.get("/:id", auth, complaintsController.getComplaintById);

router.put(
  "/:id",
  auth,
  complaintUpdateLimit,
  upload.fields([
    { name: "images", maxCount: 3 },
    { name: "pdfDocument", maxCount: 1 },
  ]),
  complaintsController.updateComplaint
);

router.get("/", auth, complaintsController.listComplaints);

module.exports = router;
