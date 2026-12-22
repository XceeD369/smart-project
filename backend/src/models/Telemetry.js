const mongoose = require("mongoose");

const telemetrySchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    luminosity: { type: Number, required: true },
    ledState: { type: Boolean, required: true },
    mode: { type: String, enum: ["auto", "manual"], required: true },
    threshold: { type: Number, required: true },
    fault: { type: Boolean, default: false },
    source: { type: String, enum: ["real", "simulated"], default: "simulated" },
    virtualLamps: [{ type: Boolean }],
    recordedAt: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false },
);

// Index composé pour accélérer les graphiques par lampadaire et par période
telemetrySchema.index({ deviceId: 1, recordedAt: -1 });

module.exports = mongoose.model("Telemetry", telemetrySchema);
