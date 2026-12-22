import { useState } from "react";
import { Lightbulb, LogIn } from "lucide-react";
import api from "../services/api";

export default function Login({ onLoginSuccess }) {
  const [email, setEmail] = useState("admin@teamA.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      onLoginSuccess(data.user);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Identifiants invalides ou serveur inaccessible",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.header}>
          <Lightbulb size={36} color="#f59e0b" />
          <h1 style={styles.title}>Smart Street Lighting</h1>
          <p style={styles.subtitle}>Équipe A — Sujet 15</p>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          <label style={styles.label}>Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={styles.input}
          />

          <label style={styles.label}>Mot de passe</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            style={styles.input}
          />

          {error && <div style={styles.error}>{error}</div>}

          <button type="submit" disabled={loading} style={styles.button}>
            <LogIn size={18} />
            {loading ? "Connexion..." : "Se connecter"}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f172a",
    color: "#f8fafc",
    fontFamily: "system-ui, sans-serif",
    padding: "1rem",
  },
  card: {
    width: "100%",
    maxWidth: "400px",
    backgroundColor: "#1e293b",
    borderRadius: "12px",
    padding: "2rem",
    boxShadow: "0 10px 25px rgba(0,0,0,0.4)",
    border: "1px solid #334155",
  },
  header: { textAlign: "center", marginBottom: "1.5rem" },
  title: { margin: "0.5rem 0 0.25rem", fontSize: "1.5rem" },
  subtitle: { margin: 0, color: "#94a3b8", fontSize: "0.9rem" },
  form: { display: "flex", flexDirection: "column", gap: "0.75rem" },
  label: { fontSize: "0.85rem", color: "#cbd5e1" },
  input: {
    padding: "0.65rem 0.75rem",
    borderRadius: "8px",
    border: "1px solid #475569",
    backgroundColor: "#0f172a",
    color: "#f8fafc",
    fontSize: "0.95rem",
  },
  error: {
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    color: "#fca5a5",
    padding: "0.6rem",
    borderRadius: "6px",
    fontSize: "0.85rem",
  },
  button: {
    marginTop: "0.5rem",
    padding: "0.75rem",
    borderRadius: "8px",
    border: "none",
    backgroundColor: "#f59e0b",
    color: "#0f172a",
    fontWeight: "600",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.5rem",
    fontSize: "0.95rem",
  },
};
