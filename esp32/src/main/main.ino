#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "../../config/secrets.h"

// ==========================================
// CONFIGURATION DU PROJET (SUJET 15 - GROUPE A)
// ==========================================
// Mettez true pour simuler le capteur, false pour lire la vraie LDR
const bool MODE_SIMULATION = true;

const int LED_PIN = 23;   // LED physique (sortie)
const int LDR_PIN = 34;   // Capteur LDR (entrée analogique ADC)

// Topics MQTT officiels
const String BASE_TOPIC     = String("kit-esp32/15/A/") + TEAM_NAME;
const String TOPIC_TELEMETRY = BASE_TOPIC + "/telemetry";
const String TOPIC_COMMANDS  = BASE_TOPIC + "/commands";
const String TOPIC_STATUS    = BASE_TOPIC + "/status";

// Paramètres métier (Smart Street Lighting)
bool autoMode       = true;   // true = auto selon luminosité, false = manuel
bool ledState       = false;  // État LED physique (lampadaire principal)
bool simulatedFault = false;  // Simulation de panne
int lightThreshold  = 40;     // Seuil de luminosité (0-100%) en dessous duquel on allume

// Timers non bloquants (millis)
unsigned long lastTelemetryTime = 0;
const unsigned long TELEMETRY_INTERVAL = 5000; // Envoi toutes les 5 secondes

unsigned long lastReconnectAttempt = 0;
const unsigned long RECONNECT_INTERVAL = 5000;

WiFiClientSecure espClient;
PubSubClient client(espClient);

// ==========================================
// LECTURE LUMINOSITÉ (RÉELLE OU SIMULÉE)
// ==========================================
int readLuminosity() {
  if (MODE_SIMULATION) {
    // Génère une luminosité simulée réaliste qui varie entre 10% et 90%
    static int simValue = 50;
    simValue += random(-10, 11);
    if (simValue < 5) simValue = 5;
    if (simValue > 95) simValue = 95;
    return simValue;
  } else {
    // Lecture réelle sur ESP32 (ADC 12 bits : 0 à 4095)
    int raw = analogRead(LDR_PIN);
    int percent = map(raw, 0, 4095, 0, 100);
    return constrain(percent, 0, 100);
  }
}

// ==========================================
// RÉCEPTION DES COMMANDES MQTT
// ==========================================
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String message;
  for (unsigned int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.printf("[MQTT] Commande recue sur %s : %s\n", topic, message.c_str());

  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, message);
  if (error) {
    Serial.println("[ERREUR] JSON invalide ignore.");
    return;
  }

  // Commande de mode : "auto" ou "manual"
  if (doc["mode"].is<const char*>()) {
    String mode = doc["mode"].as<String>();
    if (mode == "auto") {
      autoMode = true;
    } else if (mode == "manual") {
      autoMode = false;
    }
  }

  // Commande manuelle LED : true / false ou "ON" / "OFF"
  if (doc["led"].is<bool>()) {
    autoMode = false;
    ledState = doc["led"].as<bool>();
    digitalWrite(LED_PIN, ledState ? HIGH : LOW);
  } else if (doc["led"].is<const char*>()) {
    String cmd = doc["led"].as<String>();
    autoMode = false;
    ledState = (cmd == "ON" || cmd == "on" || cmd == "true");
    digitalWrite(LED_PIN, ledState ? HIGH : LOW);
  }

  // Mise à jour du seuil configurable
  if (doc["threshold"].is<int>()) {
    int th = doc["threshold"].as<int>();
    if (th >= 0 && th <= 100) lightThreshold = th;
  }

  // Simulation de panne
  if (doc["fault"].is<bool>()) {
    simulatedFault = doc["fault"].as<bool>();
  }

  // Publie immédiatement un nouvel état après la commande
  lastTelemetryTime = 0;
}

// ==========================================
// CONNEXION NON BLOQUANTE WI-FI & MQTT
// ==========================================
void setupWiFi() {
  Serial.printf("[WiFi] Connexion a %s", WIFI_SSID);
  WiFi.setTxPower(WIFI_POWER_8_5dBm);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
    Serial.print(".");
  }
  Serial.printf("\n[WiFi] Connecte ! IP : %s\n", WiFi.localIP().toString().c_str());
}

bool reconnectMQTT() {
  String clientId = String(DEVICE_ID) + "-" + String(random(0xffff), HEX);

  // Last Will and Testament (LWT) : envoyé automatiquement par le broker si l'ESP32 se coupe
  String lwtPayload = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"status\":\"offline\"}";

  Serial.print("[MQTT] Connexion TLS au broker HiveMQ... ");
  if (client.connect(
        clientId.c_str(),
        MQTT_USER,
        MQTT_PASSWORD,
        TOPIC_STATUS.c_str(),
        1,          // QoS 1
        true,       // Retain
        lwtPayload.c_str()
      )) {
    Serial.println("CONNECTE !");

    // Annonce immédiate que l'ESP32 est en ligne
    String onlinePayload = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"status\":\"online\"}";
    client.publish(TOPIC_STATUS.c_str(), onlinePayload.c_str(), true);

    // Abonnement aux commandes
    client.subscribe(TOPIC_COMMANDS.c_str());
    Serial.printf("[MQTT] Abonne a : %s\n", TOPIC_COMMANDS.c_str());
    return true;
  } else {
    Serial.printf("Echec (rc=%d)\n", client.state());
    return false;
  }
}

// ==========================================
// PUBLICATION DE LA TÉLÉMÉTRIE
// ==========================================
void publishTelemetry() {
  int luminosity = readLuminosity();

  // Logique automatique si autoMode est actif
  if (autoMode && !simulatedFault) {
    ledState = (luminosity < lightThreshold);
    digitalWrite(LED_PIN, ledState ? HIGH : LOW);
  } else if (simulatedFault) {
    // En cas de panne simulée, la lampe s'éteint
    digitalWrite(LED_PIN, LOW);
  }

  JsonDocument doc;
  doc["deviceId"]   = DEVICE_ID;
  doc["timestamp"]  = millis() / 1000; // Horodatage relatif (complété côté backend)
  doc["source"]     = MODE_SIMULATION ? "simulated" : "real";
  doc["luminosity"] = luminosity;
  doc["ledState"]   = simulatedFault ? false : ledState;
  doc["mode"]       = autoMode ? "auto" : "manual";
  doc["threshold"]  = lightThreshold;
  doc["fault"]      = simulatedFault;

  // Lampadaires virtuels (Sujet 15)
  JsonArray virtualLamps = doc["virtualLamps"].to<JsonArray>();
  virtualLamps.add(ledState && !simulatedFault);
  virtualLamps.add(ledState && !simulatedFault);
  virtualLamps.add(ledState);

  String output;
  serializeJson(doc, output);

  client.publish(TOPIC_TELEMETRY.c_str(), output.c_str());
  Serial.printf("[PUB] %s -> %s\n", TOPIC_TELEMETRY.c_str(), output.c_str());
}

// ==========================================
// SETUP & LOOP
// ==========================================
void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0); // Désactive le reset sur chute de tension
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);
  pinMode(LDR_PIN, INPUT);

  setupWiFi();

  // Configuration TLS HiveMQ Cloud (sans certificat CA pour démarrer vite en labo)
  espClient.setInsecure();
  client.setServer(MQTT_SERVER, MQTT_PORT);
  client.setCallback(mqttCallback);
}

void loop() {
  // Reconnexion Wi-Fi non bloquante
  if (WiFi.status() != WL_CONNECTED) {
    unsigned long now = millis();
    if (now - lastReconnectAttempt > RECONNECT_INTERVAL) {
      lastReconnectAttempt = now;
      WiFi.reconnect();
    }
    return;
  }

  // Reconnexion MQTT non bloquante
  if (!client.connected()) {
    unsigned long now = millis();
    if (now - lastReconnectAttempt > RECONNECT_INTERVAL) {
      lastReconnectAttempt = now;
      if (reconnectMQTT()) {
        lastReconnectAttempt = 0;
      }
    }
  } else {
    client.loop();

    // Envoi périodique de la télémétrie
    unsigned long now = millis();
    if (now - lastTelemetryTime >= TELEMETRY_INTERVAL || lastTelemetryTime == 0) {
      lastTelemetryTime = now;
      publishTelemetry();
    }
  }
}