# Documentation de la Base de Données — MongoDB Atlas

- **Projet :** Smart Street Lighting System (Sujet 15 — Équipe A)
- **Établissement :** FST Tanger — Université Abdelmalek Essaâdi (LST-IDAI, 2026–2027)
- **Binôme :** El Morabet Mohamed Amine & Eddoubi Fatima Ezzahra
- **Encadrant :** Pr. Mohamed BEN AHMED
- **SGBD :** MongoDB 8.0.40 (Atlas `Cluster0`, M0 Free Tier — 512 MB)
- **Base de données :** `smart_street_lighting`

---

## 1. Architecture logique et relations

La base `smart_street_lighting` est organisée autour de **4 collections** complémentaires :

- **`users`** : comptes utilisateurs (`ADMIN` / `USER`), mots de passe hachés avec `bcrypt`.
- **`streetlights`** : état courant, zone, mode (`auto` / `manual`), seuil (`threshold`) et statut (`online` / `offline`) de chaque lampadaire.
- **`telemetries`** : historique horodaté des trames MQTT publiées par l'ESP32 toutes les 5 secondes.
- **`auditlogs`** : journal d'audit des actions sensibles (`LOGIN`, `SEND_COMMAND`, opérations CRUD).

### Schéma relationnel simplifié

- `users (1) ──── (N) auditlogs` via `auditlogs.userId`
- `streetlights (1) ──── (N) telemetries` via `telemetries.deviceId`

_(Le détail complet des schémas JSON et des index se trouve dans [`collections-et-index.md`](./collections-et-index.md).)_

---

## 2. Analyse des choix de persistance

### 2.1 Référencement vs Imbrication

- **Référencement** pour `telemetries` et `auditlogs` : ces collections augmentent en continu. Stocker les mesures dans le document `streetlights` finirait par dépasser la limite de **16 Mo par document** imposée par MongoDB.
- **Imbrication** uniquement pour les sous-objets bornés et toujours lus avec leur parent (ex. le champ `details` dans `auditlogs` ou le tableau fixe `virtualLamps` dans `telemetries`).

### 2.2 Collection standard vs Time Series

- Une **collection standard** (`telemetries`) a été choisie plutôt qu'une collection Time Series pour simplifier l'intégration avec **Mongoose**, la gestion directe de l'index composé et la configuration de l'index **TTL**, tout en offrant de très bonnes performances sur le volume d'un mini-projet IoT.

---

## 3. Initialisation de la base (`seed.js`)

Le script `database/seed.js` initialise les comptes de démonstration locaux et le premier lampadaire sans dupliquer les données existantes :

```bash
node database/seed.js
```

**Comptes de démonstration locaux créés :**

- `ADMIN` : `admin@teama.local` (gestion complète, commandes MQTT, CRUD, audit)
- `USER` : `user@teama.local` (consultation en lecture seule)

> **Sécurité :** l'URI de connexion MongoDB Atlas (`MONGODB_URI`) est stockée exclusivement dans `backend/.env` (exclu du dépôt Git via `.gitignore`).

---

## 4. Stratégie de rétention et performance

| Mécanisme | Configuration | Objectif |
| :--- | :--- | :--- |
| **Index composé** | `deviceId_1_recordedAt_-1` | Accélérer les courbes d'historique filtrées par période (`3 287` utilisations mesurées lors des tests). |
| **Index TTL** | `recordedAt_1_1` (`expireAfterSeconds: 2592000`) | Purger automatiquement les mesures de plus de **30 jours** afin d'éviter la saturation du cluster gratuit (`512 MB`). |

---

## 5. Pipelines d'agrégation

### 5.1 Statistiques globales par lampadaire (`$match` + `$group`)

Déjà validé sur MongoDB Atlas :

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

**Résultat mesuré :** `1 694` mesures, luminosité moyenne `48,54 %`, `556` mesures avec LED allumée.

### 5.2 Répartition des niveaux de luminosité (`$match` + `$bucket`)

Exemple de pipeline permettant de segmenter la luminosité ambiante en tranches :

```javascript
[
  { $match: { deviceId: "esp32-street-01" } },
  {
    $bucket: {
      groupBy: "$luminosity",
      boundaries: [0, 20, 40, 60, 80, 101],
      default: "Autre",
      output: {
        count: { $sum: 1 },
        ledOnCount: {
          $sum: { $cond: [{ $eq: ["$ledState", true] }, 1, 0] }
        }
      }
    }
  }
]
```

---

## 6. Sauvegarde et maintenance

- **Export / Sauvegarde logique** :
  ```bash
  mongodump --uri="<MONGODB_URI>" --out=./backup_smart_street_lighting
  ```
- **Restauration** :
  ```bash
  mongorestore --uri="<MONGODB_URI>" ./backup_smart_street_lighting
  ```
- **Supervision** : vérifier régulièrement la taille du cluster dans MongoDB Atlas (*Project Overview → Data size*) et le bon fonctionnement de la purge TTL sur `telemetries`.