import React, { useEffect, useState } from "react";
import { apiGet } from "../api";

interface SkillParam {
  type: string;
  description: string;
  required?: boolean;
}

interface Skill {
  name: string;
  description: string;
  parameters?: Record<string, SkillParam>;
}

export default function Skills() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await apiGet("/skills");
        const raw: unknown = r.skills;
        if (Array.isArray(raw)) {
          setSkills(raw as Skill[]);
        } else if (raw && typeof raw === "object") {
          setSkills(Object.values(raw) as Skill[]);
        }
      } catch (e: unknown) {
        setErr(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = skills.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ padding: 24, height: "100%", overflowY: "auto", maxWidth: 860 }}>
      <h2 style={{ marginBottom: 4, fontSize: 18 }}>Skills</h2>
      <p style={{ color: "var(--text-muted)", marginBottom: 16, fontSize: 13 }}>
        {skills.length} registered skills available to the agent.
      </p>

      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Filter skills…"
        style={{ padding: "8px 12px", width: "100%", marginBottom: 16 }}
      />

      {loading && <div style={{ color: "var(--text-dim)" }}>Loading…</div>}
      {err && <div style={{ color: "var(--red)", fontSize: 13 }}>{err}</div>}

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {filtered.map(s => {
          const isOpen = expanded === s.name;
          const params = s.parameters ? Object.entries(s.parameters) : [];
          return (
            <div
              key={s.name}
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)",
                overflow: "hidden",
              }}
            >
              <button
                onClick={() => setExpanded(isOpen ? null : s.name)}
                style={{
                  width: "100%", textAlign: "left", padding: "12px 16px",
                  background: "transparent", color: "var(--text)",
                  display: "flex", alignItems: "center", gap: 12,
                }}
              >
                <span style={{
                  fontSize: 12, fontFamily: "var(--font-mono)",
                  background: "var(--surface2)", color: "var(--cyan)",
                  padding: "2px 8px", borderRadius: 4, flexShrink: 0,
                }}>
                  {s.name}
                </span>
                <span style={{ fontSize: 13, color: "var(--text-muted)", flex: 1 }}>
                  {s.description}
                </span>
                {params.length > 0 && (
                  <span style={{ fontSize: 11, color: "var(--text-dim)", flexShrink: 0 }}>
                    {params.length} param{params.length !== 1 ? "s" : ""} {isOpen ? "▲" : "▼"}
                  </span>
                )}
              </button>

              {isOpen && params.length > 0 && (
                <div style={{
                  borderTop: "1px solid var(--border)",
                  padding: "12px 16px",
                  background: "var(--surface2)",
                }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr>
                        {["Name", "Type", "Required", "Description"].map(h => (
                          <th key={h} style={{
                            textAlign: "left", padding: "4px 8px",
                            color: "var(--text-dim)", fontWeight: 500, borderBottom: "1px solid var(--border)",
                          }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {params.map(([name, p]) => (
                        <tr key={name}>
                          <td style={{ padding: "5px 8px", fontFamily: "var(--font-mono)", color: "var(--cyan)" }}>{name}</td>
                          <td style={{ padding: "5px 8px", color: "var(--yellow)" }}>{p.type}</td>
                          <td style={{ padding: "5px 8px", color: p.required ? "var(--green)" : "var(--text-dim)" }}>
                            {p.required ? "yes" : "no"}
                          </td>
                          <td style={{ padding: "5px 8px", color: "var(--text-muted)" }}>{p.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
