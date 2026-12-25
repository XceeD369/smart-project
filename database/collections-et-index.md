# Modélisation des Collections et Stratégie d'Indexation — MongoDB

- **Projet :** Smart Street Lighting System (Sujet 15 — Équipe A)
- **Base de données :** `smart_street_lighting` (MongoDB Atlas, `Cluster0`)
- **Offre :** M0 Free Tier (512 MB) — MongoDB 8.0.40

---

## 1. Vue d'ensemble des collections

| Collection     | Rôle principal                                                               | Relations (Référencement)                               |
| :------------- | :--------------------------------------------------------------------------- | :------------------------------------------------------ |
| `users`        | Comptes utilisateurs et rôles (`ADMIN`, `USER`)                              | Référencée par `auditlogs.userId`                       |
| `streetlights` | État courant et configuration de chaque lampadaire (`esp32-street-01`, etc.) | Identifiée par `deviceId` (référencé par `telemetries`) |
| `telemetries`  | Historique horodaté des mesures envoyées par l'ESP32 toutes les 5 s          | Liée à `streetlights` via `deviceId`                    |
| `auditlogs`    | Journal d'audit des actions sensibles (`LOGIN`, `SEND_COMMAND`, CRUD)        | Liée à `users` via `userId`                             |

### Choix de modélisation : Référencement vs Imbrication

- **Référencement (`ObjectId` / `deviceId`)** privilégié pour les collections à forte croissance (`telemetries` et `auditlogs`) afin d'éviter la limite de taille de 16 Mo par document MongoDB et de garder le document `streetlights` léger et rapide à lire.
- **Collection standard vs Time Series** : une collection standard (`telemetries`) a été retenue pour assurer une compatibilité simple avec Mongoose, la création directe d'index composés et la purge TTL, tout en garantissant de bonnes performances sur le volume de test.

---

## 2. Structure des documents

### 2.1 Collection `users`

Stocke les comptes authentifiés avec mot de passe haché (`bcrypt`).

```json
{
  "_id": "ObjectId",
  "name": "Admin Team A",
  "email": "admin@teama.local",
  "passwordHash": "<hash_bcrypt>",
  "role": "ADMIN",
  "createdAt": "ISODate",
  "updatedAt": "ISODate"
}
```

> *Remarque :* `admin@teama.local` et `user@teama.local` sont des comptes de démonstration locaux initialisés par le script de seed (`database/seed.js`).

### 2.2 Collection `streetlights`

Représente l'état temps réel et les paramètres métier de chaque lampadaire.

```json
{
  "_id": "6b2ae500edfbf5a20be01596",
  "deviceId": "esp32-street-01",
  "zone": "Zone A",
  "status": "online",
  "source": "real",
  "luminosity": 48,
  "ledState": false,
  "mode": "auto",
  "threshold": 40,
  "fault": false,
  "lastSeen": "2026-12-23T02:46:36.478Z",
  "createdAt": "2026-12-22T21:00:49.388Z",
  "updatedAt": "2026-12-23T02:46:36.479Z"
}
```

### 2.3 Collection `telemetries`

Enregistre chaque trame MQTT reçue sur `kit-esp32/15/A/teamA/telemetry` (toutes les 5 secondes).

```json
{
  "_id": "ObjectId",
  "deviceId": "esp32-street-01",
  "source": "real",
  "luminosity": 47,
  "ledState": false,
  "mode": "auto",
  "threshold": 45,
  "fault": false,
  "virtualLamps": [false, false, false],
  "recordedAt": "ISODate"
}
```

### 2.4 Collection `auditlogs`

Assure la traçabilité des opérations sensibles (authentification, commandes MQTT, opérations CRUD).

```json
{
  "_id": "6b2b37b84515929b075e9266",
  "userId": "6b2ae5862e0a69c34300178d",
  "action": "SEND_COMMAND",
  "target": "esp32-street-01",
  "details": {
    "mode": "auto"
  },
  "createdAt": "2026-12-23T02:53:44.341Z",
  "updatedAt": "2026-12-23T02:53:44.341Z"
}
```

---

## 3. Stratégie d'indexation (`telemetries`)

| Nom de l'index | Définition | Type / Propriété | Justification |
| :--- | :--- | :--- | :--- |
| `_id_` | `{ _id: 1 }` | UNIQUE | Index primaire automatique de MongoDB. |
| `deviceId_1` | `{ deviceId: 1 }` | REGULAR | Filtrage direct des mesures par identifiant de lampadaire. |
| `deviceId_1_recordedAt_-1` | `{ deviceId: 1, recordedAt: -1 }` | COMPOUND | Optimise les requêtes d'historique triées par appareil et date décroissante (`3 287` utilisations mesurées lors des tests d'affichage des courbes). |
| `recordedAt_1_1` | `{ recordedAt: 1 }` | **TTL** (`expireAfterSeconds: 2592000`) | Purge automatique des documents après **30 jours** (2 592 000 s ÷ 86 400 s = 30 j) afin de maîtriser l'espace disque du cluster Atlas gratuit (512 MB). |

---

## 4. Pipeline d'agrégation (`telemetries`)

Pipeline `$match` / `$group` exécuté sur `telemetries` pour calculer les statistiques d'un lampadaire :

```javascript
[
  { $match: { deviceId: "esp32-street-01" } },
  {
    $group: {
      _id: "$deviceId",
      totalMesures: { $sum: 1 },
      luminositeMoyenne: { $avg: "$luminosity" },
      mesuresLedAllumee: {
        $sum: { $cond: [{ $eq: ["$ledState", true] }, 1, 0] }
      }
    }
  }
]
```

**Résultat observé (capture `mongodb_aggregation_pipeline.png`) :**

- `_id`: `"esp32-street-01"`
- `totalMesures`: `1694`
- `luminositeMoyenne`: `48.543093270366`
- `mesuresLedAllumee`: `556`