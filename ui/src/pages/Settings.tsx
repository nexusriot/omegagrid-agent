import React, { useEffect, useState } from "react";
import { loadSettings, saveSettings, Settings as S } from "../store";
import { apiGet } from "../api";

export default function Settings() {
  const [s, setS] = useState<S>(loadSettings());
  const [saved, setSaved] = useState(false);
  const [health, setHealth] = useState<string | null>(null);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);

  useEffect(() => { setS(loadSettings()); }, []);

  function update(patch: Partial<S>) {
    setS(prev => ({ ...prev, ...patch }));
    setSaved(false);
  }

  function save() {
    saveSettings(s);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function checkHealth() {
    setHealth("checking…");
    setHealthOk(null);
    try {
      const r = await apiGet("/health").catch(() => apiGet("http://localhost:8000/health"));
      setHealth(JSON.stringify(r));
      setHealthOk(true);
    } catch (e: unknown) {
      setHealth(e instanceof Error ? e.message : String(e));
      setHealthOk(false);
    }
  }

  const field = (label: string, node: React.ReactNode) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 500 }}>{label}</span>
      {node}
    </label>
  );

  return (
    <div style={{ padding: 24, maxWidth: 560, overflowY: "auto", height: "100%" }}>
      <h2 style={{ marginBottom: 4, fontSize: 18 }}>Settings</h2>
      <p style={{ color: "var(--text-muted)", marginBottom: 24, fontSize: 13 }}>
        Stored in your browser's localStorage.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {field("API Key",
          <input
            type="password"
            value={s.apiKey}
            onChange={e => update({ apiKey: e.target.value })}
            placeholder="Leave blank if auth is disabled"
            style={{ padding: "8px 12px" }}
          />
        )}

        {field("Backend URL",
          <input
            value={s.backendUrl}
            onChange={e => update({ backendUrl: e.target.value })}
            placeholder="/api"
            style={{ padding: "8px 12px" }}
          />
        )}

        {field("Default max steps",
          <input
            type="number"
            value={s.maxSteps}
            min={1}
            max={30}
            onChange={e => update({ maxSteps: Number(e.target.value) })}
            style={{ padding: "8px 12px", width: 100 }}
          />
        )}

        <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={s.remember}
            onChange={e => update({ remember: e.target.checked })}
            style={{ width: 16, height: 16 }}
          />
          <span style={{ fontSize: 13 }}>Save Q&A to vector memory by default</span>
        </label>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button
            onClick={save}
            style={{
              padding: "9px 20px", borderRadius: "var(--radius)",
              background: "var(--primary)", color: "#fff", fontWeight: 600,
            }}
          >
            Save settings
          </button>
          {saved && <span style={{ color: "var(--green)", fontSize: 13 }}>✓ Saved</span>}

          <button
            onClick={checkHealth}
            style={{
              padding: "9px 16px", borderRadius: "var(--radius)",
              background: "var(--surface2)", color: "var(--text-muted)",
              border: "1px solid var(--border)", fontSize: 13,
            }}
          >
            Check backend health
          </button>
        </div>

        {health && (
          <div style={{
            padding: 12, borderRadius: "var(--radius)",
            background: healthOk ? "#0d2010" : "#2a1515",
            border: `1px solid ${healthOk ? "var(--green)" : "var(--red)"}`,
            color: healthOk ? "var(--green)" : "var(--red)",
            fontFamily: "var(--font-mono)", fontSize: 12,
          }}>
            {health}
          </div>
        )}

        <div style={{
          marginTop: 8, padding: 14, background: "var(--surface)",
          border: "1px solid var(--border)", borderRadius: "var(--radius-lg)",
          fontSize: 12, color: "var(--text-muted)", lineHeight: 1.7,
        }}>
          <strong style={{ color: "var(--text)" }}>Quick reference</strong>
          <br />
          Default API key: <code style={{ color: "var(--cyan)" }}>omegagrid-dev-key</code>
          <br />
          Backend port: <code style={{ color: "var(--cyan)" }}>8000</code> · New UI port: <code style={{ color: "var(--cyan)" }}>8089</code>
          <br />
          Set <code>GATEWAY_API_KEY=</code> (empty) in .env to disable auth.
        </div>
      </div>
    </div>
  );
}
