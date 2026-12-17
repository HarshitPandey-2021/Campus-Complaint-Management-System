const express = require("express");
const router = express.Router();
const healthController = require("../controllers/healthController");

// Health routes
router.get("/health", healthController.health);
router.get("/health/email", healthController.emailHealth);

module.exports = router;
