# Firmware ESP32 — Smart Street Lighting (Sujet 15, Équipe A)

Firmware Arduino (C++) permettant de lire la luminosité ambiante (photorésistance LDR), de piloter la LED du lampadaire et de communiquer avec le broker HiveMQ Cloud (MQTT/TLS).

## Câblage

- **LED (actionneur)** : `GPIO 23` (`LED_PIN`)
- **Capteur LDR (ADC)** : `GPIO 34` (`LDR_PIN`)

## Configuration

1. Copier `config/secrets.h.example` vers `config/secrets.h` et renseigner les identifiants Wi-Fi et HiveMQ Cloud (`esp32_device`).
2. Dans `src/main/main.ino`, définir `MODE_SIMULATION` :
   - `false` : lecture réelle de la photorésistance LDR (`source: "real"`).
   - `true` : valeurs simulées (`source: "simulated"`).

## Bibliothèques Arduino requises

- `WiFi` / `WiFiClientSecure` (incluses avec ESP32)
- `PubSubClient`
- `ArduinoJson`

## Topics MQTT utilisés

- `kit-esp32/15/A/teamA/telemetry` (publication toutes les 5 s)
- `kit-esp32/15/A/teamA/commands` (réception des commandes)
- `kit-esp32/15/A/teamA/status` (Last Will : `online` / `offline`)
