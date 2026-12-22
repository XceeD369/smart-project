const express = require("express");
const AuditLog = require("../models/AuditLog");
const { authMiddleware, requireRole } = require("../middlewares/auth");

const router = express.Router();

// GET /api/audit — Consulter le journal d'audit (ADMIN uniquement)
router.get("/", authMiddleware, requireRole("ADMIN"), async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const logs = await AuditLog.find()
      .populate("userId", "name email role")
      .sort({ createdAt: -1 })
      .limit(limit);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
