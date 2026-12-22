const mongoose = require("mongoose");

const streetlightSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    zone: { type: String, default: "Zone A" },
    status: { type: String, enum: ["online", "offline"], default: "offline" },
    mode: { type: String, enum: ["auto", "manual"], default: "auto" },
    ledState: { type: Boolean, default: false },
    luminosity: { type: Number, default: 0 },
    threshold: { type: Number, default: 40, min: 0, max: 100 },
    fault: { type: Boolean, default: false },
    source: { type: String, enum: ["real", "simulated"], default: "simulated" },
    lastSeen: { type: Date, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Streetlight", streetlightSchema);
