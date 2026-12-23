# Smart Street Lighting System — Sujet 15 (Groupe A)

Mini-projet IoT avec ESP32, MQTT (HiveMQ Cloud TLS), Node.js/Express, React et MongoDB Atlas.

## Équipe

- **Groupe :** A
- **Code équipe :** `teama`

| Nom complet              | Email institutionnel              | Compte GitHub  |
| :----------------------- | :-------------------------------- | :------------- |
| El Morabet Mohamed Amine | elmorabet.mohamedamine1@etu.uae.ac.ma | @XceeD369      |
| Eddoubi Fatima Ezzahra   | fatimaezzahrae.eddoubi@etu.uae.ac.ma  | @Fatimaeddoubi |

## Préfixe MQTT

`kit-esp32/15/A/teama/...`

- `telemetry` : mesures de luminosité ambiante et état des lampadaires (`esp32-street-01`)
- `status` : état `online` / `offline` (Last Will Testament)
- `commands` : commandes distantes (`mode`, `LED ON` / `LED OFF`, réglage du seuil)
- `ack` : accusés d'exécution des commandes

## Structure du dépôt

- `esp32/` : firmware Arduino C++ (capteur LDR / simulation, LED, MQTT TLS)
- `backend/` : API REST Express, client MQTT, auth JWT/bcrypt, journal d'audit
- `frontend/` : tableau de bord React (Vite, Recharts, RBAC `ADMIN` / `USER`)
- `database/` : modélisation MongoDB, index (`COMPOUND` + `TTL`), script `seed.js`
- `documentation/` : rapport final et captures du prototype

## Lancement rapide

### 1. Backend (Node.js / Express)

cd backend
npm install
node ../database/seed.js
npm run dev

### 2. Frontend (React / Vite)

cd frontend
npm install
npm run dev

Accessible par défaut sur http://localhost:5173.

## Comptes de démonstration

- ADMIN : admin@teama.local (accès complet : commandes LED, seuil, CRUD, journal d'audit)
- USER : user@teama.local (lecture seule : KPI, état du lampadaire et courbes)

(Les mots de passe et identifiants sensibles sont configurés via les variables d'environnement .env et exclus du dépôt via .gitignore.)
