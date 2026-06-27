import React, { useState } from "react";
import { apiPost } from "../api";

interface MemoryHit {
  id: string;
  text: string;
  distance: number;
  metadata?: Record<string, unknown>;
}

export default function Memory() {
  const [query, setQuery] = useState("");
  const [k, setK] = useState(10);
  const [hits, setHits] = useState<MemoryHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [searched, setSearched] = useState(false);

  async function search() {
    if (!query.trim()) return;
    setLoading(true);
    setErr("");
    try {
      const r = await apiPost("/memory/search", { query, k });
      setHits(r.hits || []);
      setSearched(true);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  function distColor(d: number) {
    if (d < 0.15) return "var(--green)";
    if (d < 0.35) return "var(--yellow)";
    return "var(--text-dim)";
  }

  return (
    <div style={{ padding: 24, height: "100%", overflowY: "auto", maxWidth: 860 }}>
      <h2 style={{ marginBottom: 4, fontSize: 18 }}>Vector Memory</h2>
      <p style={{ color: "var(--text-muted)", marginBottom: 20, fontSize: 13 }}>
        Semantic search over stored memories and ingested documents.
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 20, alignItems: "flex-end" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Enter" && search()}
            placeholder="Search memories…"
            style={{ padding: "8px 12px", width: "100%" }}
          />
        </div>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <input
            type="number"
            value={k}
            min={1}
            max={50}
            onChange={e => setK(Number(e.target.value))}
            style={{ padding: "8px 10px", width: 70 }}
            title="Max results"
          />
        </label>
        <button
          onClick={search}
          disabled={loading || !query.trim()}
          style={{
            padding: "8px 18px", borderRadius: "var(--radius)",
            background: loading ? "var(--surface3)" : "var(--primary)",
            color: loading ? "var(--text-dim)" : "#fff", fontWeight: 600,
          }}
        >
          {loading ? "…" : "Search"}
        </button>
      </div>

      {err && (
        <div style={{
          padding: 12, borderRadius: "var(--radius)", marginBottom: 16,
          background: "#2a1515", border: "1px solid var(--red)", color: "var(--red)", fontSize: 13,
        }}>
          {err}
        </div>
      )}

      {searched && hits.length === 0 && !loading && (
        <div style={{ color: "var(--text-dim)", fontSize: 13 }}>No memories found.</div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {hits.map(h => (
          <div
            key={h.id}
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: "12px 16px",
            }}
          >
            <div style={{ display: "flex", gap: 10, marginBottom: 8, alignItems: "center" }}>
              <span style={{
                fontSize: 11, fontFamily: "var(--font-mono)",
                color: distColor(h.distance),
                background: "var(--surface2)",
                padding: "2px 7px", borderRadius: 4,
              }}>
                d={h.distance.toFixed(4)}
              </span>
              {!!h.metadata?.source && (
                <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
                  📄 {String(h.metadata.source)}
                </span>
              )}
              {!!h.metadata?.type && (
                <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
                  [{String(h.metadata.type)}]
                </span>
              )}
              <span style={{ fontSize: 10, color: "var(--text-dim)", marginLeft: "auto", fontFamily: "var(--font-mono)" }}>
                {h.id.slice(0, 8)}
              </span>
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              {h.text}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
