# Smart Street Lighting System - Sujet 15 (Groupe A)

Mini-projet IoT avec ESP32, MQTT, Node.js/Express, React et MongoDB.

## Equipe

- Groupe : A
- Code equipe : teamXX

| Nom complet              | Email institutionnel             | Compte GitHub  |
| ------------------------ | -------------------------------- | -------------- |
| El Morabet Mohamed Amine | elmorabet.mohamedamine1@uae.ac.ma              | @XceeD369      |
| Eddoubi Fatima Ezzahrae  | fatimaezzahrae.eddoubi@uae.ac.ma | @pseudo-binome |

## Prefixe MQTT

`kit-esp32/15/A/teamXX/...`

- `telemetry` : mesures de luminosite ambiante et etat des lampadaires
- `status` : etat `online` / `offline` (Last Will)
- `commands` : commandes distantes (mode, ON/OFF, gradation PWM, pannes simulees)
- `ack` : accuses d'execution des commandes

## Structure du depot

- `esp32/` : firmware Arduino C++ (LDR / simulation, LED PWM, MQTT LWT)
- `backend/` : API REST Express, client MQTT, auth JWT/bcrypt, audit
- `frontend/` : tableau de bord React (ADMIN / USER), graphiques et alertes
- `database/` : modelisation MongoDB, index, script `seed.js`
- `documentation/` : rapports, diagrammes UML et photos du prototype
