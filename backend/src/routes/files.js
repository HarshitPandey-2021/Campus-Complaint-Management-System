const express = require("express");
const router = express.Router();
const filesController = require("../controllers/filesController");
const { auth } = require("../middlewares/auth");
const { fileAccessLimit } = require("../middlewares/rateLimits");

// File routes
router.get(
  "/image/:complaintId/:attachmentId",
  auth,
  fileAccessLimit,
  filesController.proxyImage
);
router.get(
  "/pdf/:complaintId",
  auth,
  fileAccessLimit,
  filesController.proxyPdf
);

module.exports = router;
