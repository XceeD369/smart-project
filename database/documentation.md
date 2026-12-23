# Analyse de la persistance MongoDB (Sujet 15)

## 1. Imbrication ou référence

| Collection | Contenu | Liaison |
|---|---|---|
| `users` | email, mot de passe haché, rôle | `devices[]` contient des `deviceId` |
| `zones` | nom de la zone | référencée par son nom |
| `devices` | équipement, seuils, horaires, état en ligne | `zone` |
| `telemetries` | mesures horodatées | `deviceId` |
| `alerts` | hors ligne, panne | `deviceId` |
| `auditlogs` | actions sensibles | `user` (email), `deviceId` |

**Référence.** Les mesures et le journal d’audit croissent sans limite. Les imbriquer dans `devices` ou `users` ferait dépasser la limite de 16 Mo par document. Avec une mesure toutes les 5 s, soit 17 280 par jour et environ 250 octets chacune (estimation), un seul équipement produirait environ 4 Mo par jour : la limite serait atteinte en quelques jours.

**Imbrication.** L’état des lampes (`lamps[]`) est imbriqué dans chaque mesure : il est petit, de taille bornée (3 lampes) et toujours lu avec la mesure.

Ce sont des références logiques : MongoDB n’impose pas de clés étrangères. Le backend vérifie que le `deviceId` existe avant d’enregistrer une mesure. La suppression d’un équipement ne supprime pas automatiquement ses données liées.

## 2. Collection Time Series

`telemetries` est une collection Time Series (`timeField: ts`, `metaField: deviceId`, `granularity: seconds`).

- MongoDB regroupe les mesures d’un même équipement en « buckets » et les compresse en colonnes, ce qui réduit l’espace disque.
- Les requêtes par fenêtre de temps lisent moins de blocs.
- Par rapport à une collection standard, les mises à jour et suppressions individuelles sont plus limitées, ce qui convient à des mesures qu’on ne modifie pas.

## 3. Index et TTL

Les index uniques `users.email`, `zones.name` et `devices.deviceId` sont définis par le schéma.

Pour les graphiques et les listes, créer les index composés suivants dans `mongosh` :

```js
use streetlight
db.telemetries.createIndex({ deviceId: 1, ts: -1 })
db.alerts.createIndex({ deviceId: 1, createdAt: -1 })
db.auditlogs.createIndex({ deviceId: 1, action: 1, createdAt: -1 })
```

Le champ d’égalité (`deviceId`) est placé avant le champ de tri (`ts`). On peut vérifier l’utilisation des index avec `.explain("executionStats")`.

**TTL.** `expireAfterSeconds: 7776000` (90 jours) supprime automatiquement les anciennes mesures. La suppression se fait par bucket et en tâche de fond : elle n’est donc pas instantanée. Le journal d’audit est conservé sans expiration.

## 4. Pipelines d’agrégation

### Luminosité moyenne et temps d’allumage par heure et par lampe

```js
db.telemetries.aggregate([
  { $match: { deviceId: "esp32-01",
              ts: { $gte: new Date(Date.now() - 24*3600*1000) } } },
  { $unwind: "$lamps" },
  { $group: {
      _id: { lampe: "$lamps.id",
             heure: { $dateTrunc: { date: "$ts", unit: "hour",
                                    timezone: "Africa/Casablanca" } } },
      luminositeMoyenne: { $avg: "$luminosity" },
      echantillonsAllumes: { $sum: { $cond: ["$lamps.on", 1, 0] } } } },
  { $addFields: { minutesAllumees:
      { $divide: [ { $multiply: ["$echantillonsAllumes", 5] }, 60 ] } } },
  { $sort: { "_id.heure": 1, "_id.lampe": 1 } }
])
```

Pour un résultat par jour, remplacer `unit: "hour"` par `unit: "day"`. La durée suppose une mesure toutes les 5 s ; les périodes hors ligne ne sont pas comptées, et les messages supplémentaires envoyés après une commande introduisent une petite surestimation.

### Répartition de la luminosité avec `$bucket`

```js
db.telemetries.aggregate([
  { $match: { deviceId: "esp32-01" } },
  { $bucket: { groupBy: "$luminosity",
               boundaries: [0, 30, 46, 101],
               output: { mesures: { $sum: 1 } } } }
])
```

Les trois classes correspondent à : sous le seuil d’allumage (0–29), zone d’hystérésis (30–45) et au-dessus du seuil d’extinction (46–100).

### Énergie économisée (utilisée par l’application)

Le service `energy.js` applique `$match → $unwind → $match (sans panne) → $group`, puis calcule : puissance (W) × durée observée éteinte (h) / 1000.
