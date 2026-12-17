// Health check

const { getEmailConfigStatus } = require("../utils/emailService");

// Health info
function health(req, res) {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}

// Email config check (no secrets exposed)
function emailHealth(req, res) {
  const status = getEmailConfigStatus();
  res.status(status.ready ? 200 : 503).json({
    ok: status.ready,
    providers: status.providers,
    hasBrevoApiKey: status.hasBrevoApiKey,
    hasSmtp: status.hasSmtp,
    issues: status.issues,
  });
}

module.exports = { health, emailHealth };

