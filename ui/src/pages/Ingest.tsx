import React, { useRef, useState } from "react";
import { apiPost } from "../api";

export default function Ingest() {
  const [text, setText] = useState("");
  const [source, setSource] = useState("document");
  const [chunkSize, setChunkSize] = useState(500);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function ingest() {
    if (!text.trim()) return;
    setLoading(true);
    setErr("");
    setResult(null);
    try {
      const r = await apiPost("/query", {
        query: `Use the doc_ingest skill to ingest the following document. Source label: "${source}". Chunk size: ${chunkSize}. Document text:\n\n${text}`,
        remember: false,
        max_steps: 3,
      });
      setResult(r);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setSource(f.name);
    const reader = new FileReader();
    reader.onload = ev => setText(ev.target?.result as string);
    reader.readAsText(f);
  }

  return (
    <div style={{ padding: 24, height: "100%", overflowY: "auto", maxWidth: 800 }}>
      <h2 style={{ marginBottom: 4, fontSize: 18 }}>Document Ingest</h2>
      <p style={{ color: "var(--text-muted)", marginBottom: 20, fontSize: 13 }}>
        Chunk text into vector memory so the agent can recall it semantically.
      </p>

      <div style={{ display: "flex", gap: 16, marginBottom: 16, flexWrap: "wrap" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Source label</span>
          <input
            value={source}
            onChange={e => setSource(e.target.value)}
            style={{ padding: "6px 10px", width: 200 }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Chunk size (chars)</span>
          <input
            type="number"
            value={chunkSize}
            min={100}
            max={2000}
            onChange={e => setChunkSize(Number(e.target.value))}
            style={{ padding: "6px 10px", width: 120 }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Upload file</span>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.csv,.json,.log"
            onChange={onFile}
            style={{ display: "none" }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            style={{
              padding: "6px 14px", borderRadius: "var(--radius)",
              background: "var(--surface2)", border: "1px solid var(--border)",
              color: "var(--text)", fontSize: 13,
            }}
          >
            Choose file
          </button>
        </label>
      </div>

      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="Paste document text here, or upload a file above…"
        rows={14}
        style={{
          width: "100%", padding: 12, resize: "vertical",
          lineHeight: 1.6, fontSize: 13, marginBottom: 14,
        }}
      />

      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button
          onClick={ingest}
          disabled={loading || !text.trim()}
          style={{
            padding: "9px 20px", borderRadius: "var(--radius)",
            background: loading ? "var(--surface3)" : "var(--primary)",
            color: loading ? "var(--text-dim)" : "#fff",
            fontWeight: 600,
          }}
        >
          {loading ? "Ingesting…" : "Ingest into memory"}
        </button>
        <button
          onClick={() => { setText(""); setResult(null); setErr(""); }}
          style={{
            padding: "9px 14px", borderRadius: "var(--radius)",
            background: "var(--surface2)", color: "var(--text-muted)",
            border: "1px solid var(--border)",
          }}
        >
          Clear
        </button>
        {text && (
          <span style={{ color: "var(--text-dim)", fontSize: 12 }}>
            {text.length.toLocaleString()} chars
          </span>
        )}
      </div>

      {err && (
        <div style={{
          marginTop: 16, padding: 12, borderRadius: "var(--radius)",
          background: "#2a1515", border: "1px solid var(--red)", color: "var(--red)", fontSize: 13,
        }}>
          {err}
        </div>
      )}

      {result && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 8 }}>Agent response:</div>
          <pre style={{
            background: "var(--surface2)", border: "1px solid var(--border)",
            borderRadius: "var(--radius)", padding: 12, fontSize: 12,
            fontFamily: "var(--font-mono)", whiteSpace: "pre-wrap", color: "var(--text)",
          }}>
            {(result as { answer?: string }).answer || JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
