const path = require("path");
module.paths.push(path.join(__dirname, "../backend/node_modules"));

require("dotenv").config({ path: path.join(__dirname, "../backend/.env") });
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("../backend/src/config/db");
const User = require("../backend/src/models/User");
const Streetlight = require("../backend/src/models/Streetlight");

const runSeed = async () => {
  await connectDB();

  // 1. Compte ADMIN (idempotent : ne recrée pas s'il existe déjà)
  const adminEmail = "admin@teamA.local";
  const existingAdmin = await User.findOne({ email: adminEmail });
  if (!existingAdmin) {
    const hashedPassword = await bcrypt.hash("Admin1234!", 10);
    await User.create({
      name: "Admin Team A",
      email: adminEmail,
      password: hashedPassword,
      role: "ADMIN",
    });
    console.log(`[SEED] Compte ADMIN créé : ${adminEmail} / Admin1234!`);
  } else {
    console.log(`[SEED] Compte ADMIN déjà présent : ${adminEmail}`);
  }

  // 2. Compte USER de test
  const userEmail = "user@teamA.local";
  const existingUser = await User.findOne({ email: userEmail });
  if (!existingUser) {
    const hashedPassword = await bcrypt.hash("User1234!", 10);
    await User.create({
      name: "Opérateur Team A",
      email: userEmail,
      password: hashedPassword,
      role: "USER",
    });
    console.log(`[SEED] Compte USER créé : ${userEmail} / User1234!`);
  } else {
    console.log(`[SEED] Compte USER déjà présent : ${userEmail}`);
  }

  // 3. Lampadaire principal ESP32
  await Streetlight.findOneAndUpdate(
    { deviceId: "esp32-street-01" },
    {
      $setOnInsert: {
        deviceId: "esp32-street-01",
        name: "Lampadaire Principal (ESP32)",
        zone: "Zone A",
        threshold: 40,
        mode: "auto",
      },
    },
    { upsert: true, new: true },
  );
  console.log("[SEED] Lampadaire esp32-street-01 prêt dans MongoDB.");

  await mongoose.disconnect();
  process.exit(0);
};

runSeed().catch((err) => {
  console.error("[SEED] Erreur :", err.message);
  process.exit(1);
});
