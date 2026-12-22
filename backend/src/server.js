require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const { connectMQTT, publishCommand } = require("./services/mqttService");
const Streetlight = require("./models/Streetlight");
const Telemetry = require("./models/Telemetry");
const authRoutes = require("./routes/authRoutes");
const streetlightRoutes = require("./routes/streetlightRoutes");
const auditRoutes = require("./routes/auditRoutes");

const app = express();
app.use(cors());
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/streetlights", streetlightRoutes);
app.use("/api/audit", auditRoutes);

// Route de santé
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "Smart Street Lighting API" });
});

// Liste des lampadaires (état courant)
app.get("/api/streetlights", async (req, res) => {
  try {
    const lights = await Streetlight.find().sort({ deviceId: 1 });
    res.json(lights);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Historique de télémétrie d'un lampadaire
app.get("/api/telemetry/:deviceId", async (req, res) => {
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

// Envoi d'une commande à l'ESP32
app.post("/api/commands", (req, res) => {
  try {
    publishCommand(req.body);
    res.json({ success: true, sent: req.body });
  } catch (err) {
    res.status(503).json({ success: false, error: err.message });
  }
});

const handleTelemetry = async (data) => {
  try {
    await Telemetry.create({
      deviceId: data.deviceId,
      luminosity: data.luminosity,
      ledState: Boolean(data.ledState),
      mode: data.mode || "auto",
      threshold: data.threshold ?? 40,
      fault: Boolean(data.fault),
      source: data.source || "simulated",
      virtualLamps: Array.isArray(data.virtualLamps) ? data.virtualLamps : [],
    });

    await Streetlight.findOneAndUpdate(
      { deviceId: data.deviceId },
      {
        $set: {
          luminosity: data.luminosity,
          ledState: Boolean(data.ledState),
          mode: data.mode || "auto",
          threshold: data.threshold ?? 40,
          fault: Boolean(data.fault),
          source: data.source || "simulated",
          status: "online",
          lastSeen: new Date(),
        },
        $setOnInsert: { name: data.deviceId, zone: "Zone A" },
      },
      { upsert: true },
    );

    console.log(
      `[DB] Télémétrie enregistrée (${data.deviceId}, lum=${data.luminosity}%)`,
    );
  } catch (err) {
    console.error("[DB] Erreur sauvegarde télémétrie :", err.message);
  }
};

const handleStatus = async (data) => {
  try {
    if (!data.deviceId || !data.status) return;
    await Streetlight.findOneAndUpdate(
      { deviceId: data.deviceId },
      {
        $set: {
          status: data.status === "online" ? "online" : "offline",
          lastSeen: new Date(),
        },
      },
      { upsert: true },
    );
    console.log(`[DB] Statut mis à jour : ${data.deviceId} -> ${data.status}`);
  } catch (err) {
    console.error("[DB] Erreur mise à jour statut :", err.message);
  }
};

const startServer = async () => {
  await connectDB();
  connectMQTT(handleTelemetry, handleStatus);

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`[API] Serveur démarré sur http://localhost:${PORT}`);
  });
};

startServer();
