import { useEffect, useMemo, useState } from "react";
import {
  LogOut,
  Lightbulb,
  Sun,
  Activity,
  Shield,
  Plus,
  Trash2,
  Zap,
  TrendingDown,
  Sparkles,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import api from "./services/api";
import Login from "./pages/Login";

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });
  const [lights, setLights] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState("");
  const [telemetry, setTelemetry] = useState([]);
  const [period, setPeriod] = useState("all"); // 'all' | '1h' | '24h'
  const [auditLogs, setAuditLogs] = useState([]);
  const [thresholdInputs, setThresholdInputs] = useState({});
  const [message, setMessage] = useState("");

  // Formulaire de création (ADMIN)
  const [newLight, setNewLight] = useState({
    deviceId: "",
    name: "",
    zone: "Zone A",
    threshold: 40,
  });

  const showToast = (text) => {
    setMessage(text);
    setTimeout(() => setMessage(""), 3500);
  };

  const fetchData = async () => {
    try {
      const { data: lightsData } = await api.get("/streetlights");
      setLights(lightsData);

      // Initialiser les champs seuil sans écraser la saisie en cours
      setThresholdInputs((prev) => {
        const next = { ...prev };
        lightsData.forEach((l) => {
          if (next[l.deviceId] === undefined)
            next[l.deviceId] = l.threshold ?? 40;
        });
        return next;
      });

      const activeId = selectedDevice || lightsData[0]?.deviceId || "";
      if (activeId && !selectedDevice) setSelectedDevice(activeId);

      if (activeId) {
        const { data: hist } = await api.get(
          `/streetlights/${activeId}/telemetry?limit=100`,
        );
        setTelemetry([...hist].reverse());
      }

      if (user?.role === "ADMIN") {
        const { data: logs } = await api.get("/audit?limit=12");
        setAuditLogs(logs);
      }
    } catch (err) {
      if (err.response?.status === 401) handleLogout();
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchData();
    const timer = setInterval(fetchData, 5000);
    return () => clearInterval(timer);
  }, [user, selectedDevice]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  };

  const handleUpdateThreshold = async (deviceId) => {
    try {
      const value = Number(thresholdInputs[deviceId] ?? 40);
      await api.put(`/streetlights/${deviceId}`, { threshold: value });
      showToast(`Seuil mis à jour (${value}) pour ${deviceId}`);
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.error || "Erreur lors de la mise à jour");
    }
  };

  const handleCommand = async (deviceId, cmd) => {
    try {
      await api.post(`/streetlights/${deviceId}/command`, cmd);
      showToast(`Commande envoyée à ${deviceId} : ${JSON.stringify(cmd)}`);
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.error || "Erreur MQTT");
    }
  };

  const handleCreateLight = async (e) => {
    e.preventDefault();
    try {
      await api.post("/streetlights", {
        ...newLight,
        threshold: Number(newLight.threshold),
      });
      showToast(`Lampadaire ${newLight.deviceId} créé !`);
      setNewLight({ deviceId: "", name: "", zone: "Zone A", threshold: 40 });
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.error || "Erreur création lampadaire");
    }
  };

  const handleDeleteLight = async (deviceId) => {
    if (!window.confirm(`Supprimer le lampadaire ${deviceId} ?`)) return;
    try {
      await api.delete(`/streetlights/${deviceId}`);
      showToast(`Lampadaire ${deviceId} supprimé.`);
      if (selectedDevice === deviceId) setSelectedDevice("");
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.error || "Erreur suppression");
    }
  };

  // Filtrer les données par période
  const filteredTelemetry = useMemo(() => {
    if (period === "all") return telemetry;
    const now = Date.now();
    const limitMs = period === "1h" ? 3600 * 1000 : 24 * 3600 * 1000;
    return telemetry.filter(
      (pt) => now - new Date(pt.recordedAt).getTime() <= limitMs,
    );
  }, [telemetry, period]);

  // Calcul d'énergie économisée (hypothèse : LED 100W, 1 mesure ≈ 1 min pour la démo)
  const energyStats = useMemo(() => {
    if (filteredTelemetry.length === 0) {
      const offCount = lights.filter((l) => !l.ledState).length;
      const total = lights.length || 1;
      const estPercent = Math.round((offCount / total) * 100);
      return { percent: estPercent, savedWh: 0, baselineWh: 0 };
    }
    const powerW = 100;
    const totalPoints = filteredTelemetry.length;
    const onPoints = filteredTelemetry.filter((pt) => pt.ledState).length;
    const baselineWh = (totalPoints * powerW) / 60;
    const actualWh = (onPoints * powerW) / 60;
    const savedWh = baselineWh - actualWh;
    const percent =
      baselineWh > 0 ? Math.round((savedWh / baselineWh) * 100) : 0;
    return {
      percent,
      savedWh: savedWh.toFixed(1),
      baselineWh: baselineWh.toFixed(1),
    };
  }, [filteredTelemetry, lights]);

  // Petit simulateur local pour visualiser instantanément la courbe sans ESP32 branché
  const handleSimulatePoint = () => {
    const simulatedLux = Math.floor(Math.random() * 100);
    const activeLight =
      lights.find((l) => l.deviceId === selectedDevice) || lights[0];
    const threshold = activeLight?.threshold ?? 40;
    const newPoint = {
      _id: `sim-${Date.now()}`,
      deviceId: selectedDevice || "esp32-street-01",
      luminosity: simulatedLux,
      ledState: simulatedLux < threshold,
      recordedAt: new Date().toISOString(),
    };
    setTelemetry((prev) => [...prev.slice(-99), newPoint]);
    showToast(
      `Mesure simulée ajoutée : ${simulatedLux}% (${newPoint.ledState ? "LED ON" : "LED OFF"})`,
    );
  };

  if (!user) return <Login onLoginSuccess={setUser} />;

  return (
    <div style={styles.page}>
      <header style={styles.navbar}>
        <div style={styles.brand}>
          <Lightbulb size={26} color="#f59e0b" />
          <span>Smart Street Lighting</span>
        </div>
        <div style={styles.userArea}>
          <span style={styles.roleBadge}>{user.role}</span>
          <span style={{ color: "#cbd5e1", fontSize: "0.9rem" }}>
            {user.email}
          </span>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            <LogOut size={16} /> Déconnexion
          </button>
        </div>
      </header>

      <main style={styles.main}>
        {message && <div style={styles.toast}>{message}</div>}

        {/* KPIs d'énergie économisée */}
        <section style={styles.kpiRow}>
          <div style={styles.kpiCard}>
            <Zap size={22} color="#f59e0b" />
            <div>
              <div style={styles.kpiLabel}>Lampadaires actifs</div>
              <div style={styles.kpiValue}>
                {lights.filter((l) => l.ledState).length} / {lights.length}
              </div>
            </div>
          </div>
          <div style={styles.kpiCard}>
            <TrendingDown size={22} color="#4ade80" />
            <div>
              <div style={styles.kpiLabel}>Énergie économisée</div>
              <div style={styles.kpiValue}>{energyStats.percent}%</div>
            </div>
          </div>
          <div style={styles.kpiCard}>
            <Sun size={22} color="#38bdf8" />
            <div>
              <div style={styles.kpiLabel}>Gain estimé (période)</div>
              <div style={styles.kpiValue}>{energyStats.savedWh} Wh</div>
            </div>
          </div>
        </section>

        {/* Cartes des lampadaires */}
        <section style={styles.grid}>
          {lights.map((light) => (
            <div
              key={light._id}
              onClick={() => setSelectedDevice(light.deviceId)}
              style={{
                ...styles.card,
                cursor: "pointer",
                borderColor:
                  selectedDevice === light.deviceId ? "#f59e0b" : "#334155",
              }}
            >
              <div style={styles.cardHeader}>
                <div>
                  <h2 style={{ margin: 0, fontSize: "1.15rem" }}>
                    {light.deviceId}
                  </h2>
                  <span style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                    {light.name} — {light.zone}
                  </span>
                </div>
                <span
                  style={
                    light.source === "real" ? styles.badgeReal : styles.badgeSim
                  }
                >
                  {light.source === "real" ? "RÉEL" : "SIMULÉ"}
                </span>
              </div>

              <div style={styles.stats}>
                <div>
                  <Sun size={16} color="#f59e0b" /> Luminosité :{" "}
                  <strong>{light.luminosity}%</strong>
                </div>
                <div>
                  <Activity size={16} color="#38bdf8" /> Statut :{" "}
                  <strong>{light.status}</strong>
                </div>
                <div>
                  LED :{" "}
                  <strong
                    style={{ color: light.ledState ? "#4ade80" : "#94a3b8" }}
                  >
                    {light.ledState ? "ALLUMÉE" : "ÉTEINTE"}
                  </strong>
                </div>
                <div>
                  Mode : <strong>{light.mode}</strong> | Seuil :{" "}
                  <strong>{light.threshold}</strong>
                </div>
              </div>

              {user.role === "ADMIN" && (
                <div
                  style={styles.controls}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: "0.5rem",
                      alignItems: "center",
                    }}
                  >
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={
                        thresholdInputs[light.deviceId] ?? light.threshold ?? 40
                      }
                      onChange={(e) =>
                        setThresholdInputs((prev) => ({
                          ...prev,
                          [light.deviceId]: e.target.value,
                        }))
                      }
                      style={styles.numInput}
                    />
                    <button
                      onClick={() => handleUpdateThreshold(light.deviceId)}
                      style={styles.actionBtn}
                    >
                      Appliquer seuil
                    </button>
                    <button
                      onClick={() => handleDeleteLight(light.deviceId)}
                      title="Supprimer ce lampadaire"
                      style={styles.deleteBtn}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "0.5rem",
                      marginTop: "0.5rem",
                    }}
                  >
                    <button
                      onClick={() =>
                        handleCommand(light.deviceId, {
                          mode: "manual",
                          led: true,
                        })
                      }
                      style={styles.btnOn}
                    >
                      LED ON
                    </button>
                    <button
                      onClick={() =>
                        handleCommand(light.deviceId, {
                          mode: "manual",
                          led: false,
                        })
                      }
                      style={styles.btnOff}
                    >
                      LED OFF
                    </button>
                    <button
                      onClick={() =>
                        handleCommand(light.deviceId, { mode: "auto" })
                      }
                      style={styles.actionBtn}
                    >
                      AUTO
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </section>

        {/* Création d'un lampadaire (ADMIN uniquement) */}
        {user.role === "ADMIN" && (
          <section style={styles.card}>
            <h3
              style={{
                marginTop: 0,
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <Plus size={18} color="#4ade80" /> Ajouter un lampadaire
            </h3>
            <form onSubmit={handleCreateLight} style={styles.createForm}>
              <input
                type="text"
                placeholder="ID (ex: esp32-street-02)"
                value={newLight.deviceId}
                onChange={(e) =>
                  setNewLight({ ...newLight, deviceId: e.target.value })
                }
                required
                style={styles.textInput}
              />
              <input
                type="text"
                placeholder="Nom (ex: Lampadaire Entrée)"
                value={newLight.name}
                onChange={(e) =>
                  setNewLight({ ...newLight, name: e.target.value })
                }
                required
                style={styles.textInput}
              />
              <input
                type="text"
                placeholder="Zone (ex: Zone B)"
                value={newLight.zone}
                onChange={(e) =>
                  setNewLight({ ...newLight, zone: e.target.value })
                }
                style={styles.textInput}
              />
              <input
                type="number"
                min="0"
                max="100"
                value={newLight.threshold}
                onChange={(e) =>
                  setNewLight({ ...newLight, threshold: e.target.value })
                }
                style={styles.numInput}
              />
              <button type="submit" style={styles.btnOn}>
                Créer
              </button>
            </form>
          </section>
        )}

        {/* Graphique avec filtre de période + simulateur */}
        <section style={styles.card}>
          <div style={styles.chartHeader}>
            <h3 style={{ margin: 0 }}>
              Historique de luminosité — {selectedDevice || "Aucun"}
            </h3>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {[
                { key: "1h", label: "1h" },
                { key: "24h", label: "24h" },
                { key: "all", label: "Tout" },
              ].map((p) => (
                <button
                  key={p.key}
                  onClick={() => setPeriod(p.key)}
                  style={
                    period === p.key ? styles.periodActive : styles.periodBtn
                  }
                >
                  {p.label}
                </button>
              ))}
              <button onClick={handleSimulatePoint} style={styles.simBtn}>
                <Sparkles size={14} /> Simuler une mesure
              </button>
            </div>
          </div>

          <div style={{ width: "100%", height: 260, marginTop: "1rem" }}>
            <ResponsiveContainer>
              <LineChart data={filteredTelemetry}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis
                  dataKey="recordedAt"
                  tickFormatter={(v) => new Date(v).toLocaleTimeString()}
                  stroke="#94a3b8"
                />
                <YAxis domain={[0, 100]} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1e293b",
                    border: "1px solid #334155",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="luminosity"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Journal d'audit (ADMIN) */}
        {user.role === "ADMIN" && (
          <section style={styles.card}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginBottom: "0.75rem",
              }}
            >
              <Shield size={18} color="#38bdf8" />
              <h3 style={{ margin: 0 }}>Journal d'audit (dernières actions)</h3>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Date</th>
                    <th style={styles.th}>Utilisateur</th>
                    <th style={styles.th}>Action</th>
                    <th style={styles.th}>Cible</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log._id}>
                      <td style={styles.td}>
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td style={styles.td}>{log.userId?.email || "—"}</td>
                      <td style={styles.td}>{log.action}</td>
                      <td style={styles.td}>{log.target}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    backgroundColor: "#0f172a",
    color: "#f8fafc",
    fontFamily: "system-ui, sans-serif",
  },
  navbar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "1rem 2rem",
    backgroundColor: "#1e293b",
    borderBottom: "1px solid #334155",
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    fontSize: "1.2rem",
    fontWeight: "700",
  },
  userArea: { display: "flex", alignItems: "center", gap: "1rem" },
  roleBadge: {
    backgroundColor: "#334155",
    color: "#38bdf8",
    padding: "0.2rem 0.6rem",
    borderRadius: "999px",
    fontSize: "0.75rem",
    fontWeight: "700",
  },
  logoutBtn: {
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
    padding: "0.45rem 0.8rem",
    borderRadius: "6px",
    border: "1px solid #475569",
    backgroundColor: "transparent",
    color: "#f8fafc",
    cursor: "pointer",
  },
  main: {
    maxWidth: "1100px",
    margin: "0 auto",
    padding: "1.5rem",
    display: "flex",
    flexDirection: "column",
    gap: "1.5rem",
  },
  toast: {
    backgroundColor: "#065f46",
    color: "#d1fae5",
    padding: "0.75rem 1rem",
    borderRadius: "8px",
    fontSize: "0.9rem",
  },
  kpiRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "1rem",
  },
  kpiCard: {
    backgroundColor: "#1e293b",
    borderRadius: "12px",
    padding: "1rem 1.25rem",
    border: "1px solid #334155",
    display: "flex",
    alignItems: "center",
    gap: "0.9rem",
  },
  kpiLabel: { fontSize: "0.8rem", color: "#94a3b8" },
  kpiValue: { fontSize: "1.35rem", fontWeight: "700" },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "1rem",
  },
  card: {
    backgroundColor: "#1e293b",
    borderRadius: "12px",
    padding: "1.25rem",
    border: "1px solid #334155",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "1rem",
  },
  badgeReal: {
    backgroundColor: "#14532d",
    color: "#86efac",
    padding: "0.2rem 0.6rem",
    borderRadius: "6px",
    fontSize: "0.75rem",
    fontWeight: "700",
  },
  badgeSim: {
    backgroundColor: "#78350f",
    color: "#fde68a",
    padding: "0.2rem 0.6rem",
    borderRadius: "6px",
    fontSize: "0.75rem",
    fontWeight: "700",
  },
  stats: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
    color: "#cbd5e1",
    fontSize: "0.95rem",
  },
  controls: {
    marginTop: "1rem",
    paddingTop: "1rem",
    borderTop: "1px solid #334155",
  },
  createForm: {
    display: "flex",
    gap: "0.6rem",
    flexWrap: "wrap",
    alignItems: "center",
  },
  textInput: {
    flex: "1 1 180px",
    padding: "0.45rem 0.65rem",
    borderRadius: "6px",
    border: "1px solid #475569",
    backgroundColor: "#0f172a",
    color: "#f8fafc",
  },
  numInput: {
    width: "70px",
    padding: "0.45rem",
    borderRadius: "6px",
    border: "1px solid #475569",
    backgroundColor: "#0f172a",
    color: "#f8fafc",
  },
  actionBtn: {
    padding: "0.45rem 0.85rem",
    borderRadius: "6px",
    border: "none",
    backgroundColor: "#3b82f6",
    color: "#fff",
    cursor: "pointer",
    fontWeight: "600",
  },
  deleteBtn: {
    marginLeft: "auto",
    padding: "0.45rem 0.6rem",
    borderRadius: "6px",
    border: "1px solid #7f1d1d",
    backgroundColor: "rgba(220,38,38,0.15)",
    color: "#fca5a5",
    cursor: "pointer",
  },
  btnOn: {
    padding: "0.45rem 0.85rem",
    borderRadius: "6px",
    border: "none",
    backgroundColor: "#16a34a",
    color: "#fff",
    cursor: "pointer",
    fontWeight: "600",
  },
  btnOff: {
    padding: "0.45rem 0.85rem",
    borderRadius: "6px",
    border: "none",
    backgroundColor: "#dc2626",
    color: "#fff",
    cursor: "pointer",
    fontWeight: "600",
  },
  chartHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "0.75rem",
    flexWrap: "wrap",
  },
  periodBtn: {
    padding: "0.35rem 0.7rem",
    borderRadius: "6px",
    border: "1px solid #475569",
    backgroundColor: "transparent",
    color: "#cbd5e1",
    cursor: "pointer",
    fontSize: "0.85rem",
  },
  periodActive: {
    padding: "0.35rem 0.7rem",
    borderRadius: "6px",
    border: "none",
    backgroundColor: "#f59e0b",
    color: "#0f172a",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "0.85rem",
  },
  simBtn: {
    display: "flex",
    alignItems: "center",
    gap: "0.35rem",
    padding: "0.35rem 0.75rem",
    borderRadius: "6px",
    border: "1px solid #38bdf8",
    backgroundColor: "rgba(56,189,248,0.1)",
    color: "#38bdf8",
    cursor: "pointer",
    fontSize: "0.85rem",
    fontWeight: "600",
  },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" },
  th: {
    textAlign: "left",
    padding: "0.6rem",
    borderBottom: "1px solid #334155",
    color: "#94a3b8",
  },
  td: {
    padding: "0.6rem",
    borderBottom: "1px solid #1e293b",
    color: "#cbd5e1",
  },
};
