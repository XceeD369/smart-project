const express = require("express");
const Streetlight = require("../models/Streetlight");
const Telemetry = require("../models/Telemetry");
const AuditLog = require("../models/AuditLog");
const { publishCommand } = require("../services/mqttService");
const { authMiddleware, requireRole } = require("../middlewares/auth");

const router = express.Router();

// Toutes les routes ci-dessous nécessitent un token JWT valide
router.use(authMiddleware);

// GET /api/streetlights — Liste de tous les lampadaires (USER & ADMIN)
router.get("/", async (req, res) => {
  try {
    const lights = await Streetlight.find().sort({ deviceId: 1 });
    res.json(lights);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/streetlights — Créer un lampadaire (ADMIN uniquement)
router.post("/", requireRole("ADMIN"), async (req, res) => {
  try {
    const { deviceId, name, zone, threshold } = req.body;
    if (!deviceId || !name) {
      return res.status(400).json({ error: "deviceId et name sont requis" });
    }

    const light = await Streetlight.create({
      deviceId,
      name,
      zone: zone || "Zone A",
      threshold: threshold ?? 40,
    });

    await AuditLog.create({
      userId: req.user.id,
      action: "CREATE_STREETLIGHT",
      target: deviceId,
      details: { name, zone, threshold },
    });

    res.status(201).json(light);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/streetlights/:deviceId — Modifier un lampadaire / seuil (ADMIN uniquement)
router.put("/:deviceId", requireRole("ADMIN"), async (req, res) => {
  try {
    const { name, zone, threshold, mode } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (zone !== undefined) updates.zone = zone;
    if (threshold !== undefined) updates.threshold = threshold;
    if (mode !== undefined) updates.mode = mode;

    const light = await Streetlight.findOneAndUpdate(
      { deviceId: req.params.deviceId },
      { $set: updates },
      { returnDocument: "after", runValidators: true },
    );

    if (!light)
      return res.status(404).json({ error: "Lampadaire introuvable" });

    // Si le seuil ou le mode est modifié, on le transmet aussi à l'ESP32 via MQTT
    if (threshold !== undefined || mode !== undefined) {
      try {
        const mqttCmd = {};
        if (threshold !== undefined) mqttCmd.threshold = threshold;
        if (mode !== undefined) mqttCmd.mode = mode;
        publishCommand(mqttCmd);
      } catch (e) {
        console.warn("[MQTT] Non envoyé :", e.message);
      }
    }

    await AuditLog.create({
      userId: req.user.id,
      action: "UPDATE_STREETLIGHT",
      target: req.params.deviceId,
      details: updates,
    });

    res.json(light);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/streetlights/:deviceId — Supprimer un lampadaire (ADMIN uniquement)
router.delete("/:deviceId", requireRole("ADMIN"), async (req, res) => {
  try {
    const light = await Streetlight.findOneAndDelete({
      deviceId: req.params.deviceId,
    });
    if (!light)
      return res.status(404).json({ error: "Lampadaire introuvable" });

    await AuditLog.create({
      userId: req.user.id,
      action: "DELETE_STREETLIGHT",
      target: req.params.deviceId,
    });

    res.json({ success: true, deleted: req.params.deviceId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/streetlights/:deviceId/telemetry — Historique (USER & ADMIN)
router.get("/:deviceId/telemetry", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 500);
    const data = await Telemetry.find({ deviceId: req.params.deviceId })
      .sort({ recordedAt: -1 })
      .limit(limit);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/streetlights/:deviceId/command — Commande LED / mode / panne (ADMIN uniquement)
router.post("/:deviceId/command", requireRole("ADMIN"), async (req, res) => {
  try {
    publishCommand(req.body);

    await AuditLog.create({
      userId: req.user.id,
      action: "SEND_COMMAND",
      target: req.params.deviceId,
      details: req.body,
    });

    res.json({ success: true, sent: req.body });
  } catch (err) {
    res.status(503).json({ success: false, error: err.message });
  }
});

module.exports = router;
