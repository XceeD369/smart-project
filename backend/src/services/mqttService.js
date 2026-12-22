const mqtt = require("mqtt");

let client = null;

const connectMQTT = (onTelemetryMessage, onStatusMessage) => {
  const host = process.env.MQTT_HOST;
  const port = process.env.MQTT_PORT || 8883;
  const baseTopic = process.env.MQTT_BASE_TOPIC || "kit-esp32/15/A/teamA";

  client = mqtt.connect(`mqtts://${host}:${port}`, {
    username: process.env.MQTT_USER,
    password: process.env.MQTT_PASSWORD,
    protocol: "mqtts",
    reconnectPeriod: 5000,
  });

  client.on("connect", () => {
    console.log("[MQTT] Backend connecté à HiveMQ Cloud (TLS)");
    client.subscribe(
      [`${baseTopic}/telemetry`, `${baseTopic}/status`],
      (err) => {
        if (err) console.error("[MQTT] Erreur abonnement :", err.message);
        else console.log(`[MQTT] Abonné à ${baseTopic}/telemetry et /status`);
      },
    );
  });

  client.on("message", (topic, payload) => {
    try {
      const data = JSON.parse(payload.toString());
      if (topic.endsWith("/telemetry") && onTelemetryMessage) {
        onTelemetryMessage(data);
      } else if (topic.endsWith("/status") && onStatusMessage) {
        onStatusMessage(data);
      }
    } catch (e) {
      console.error("[MQTT] JSON invalide reçu :", payload.toString());
    }
  });

  client.on("error", (err) => {
    console.error("[MQTT] Erreur :", err.message);
  });

  return client;
};

const publishCommand = (commandObj) => {
  if (!client || !client.connected) {
    throw new Error("Client MQTT non connecté");
  }
  const topic = `${process.env.MQTT_BASE_TOPIC || "kit-esp32/15/A/teamA"}/commands`;
  client.publish(topic, JSON.stringify(commandObj));
  console.log(`[MQTT] Commande envoyée sur ${topic} ->`, commandObj);
};

module.exports = { connectMQTT, publishCommand };
