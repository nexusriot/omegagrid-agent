import React, { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost, streamQuery, ChatEvent } from "../api";

interface Session {
  id: number;
  created_at: number;
  message_count: number;
}

type BubbleKind = "user" | "assistant" | "tool_call" | "tool_result" | "thinking" | "error";

interface Bubble {
  id: string;
  kind: BubbleKind;
  text: string;
  tool?: string;
  args?: Record<string, unknown>;
  why?: string;
  elapsed?: number;
  meta?: Record<string, unknown>;
  step?: number;
}

function uid() {
  return Math.random().toString(36).slice(2);
}

function fmtTime(ts: number) {
  return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function ToolCallCard({ b }: { b: Bubble }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{
      background: "var(--surface2)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius)",
      padding: "8px 12px",
      fontSize: 12,
      fontFamily: "var(--font-mono)",
      maxWidth: 640,
    }}>
      <div
        style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", userSelect: "none" }}
        onClick={() => setOpen(v => !v)}
      >
        <span style={{ color: "var(--cyan)" }}>⚡ {b.tool}</span>
        {b.why && <span style={{ color: "var(--text-dim)", fontSize: 11 }}>— {b.why}</span>}
        <span style={{ marginLeft: "auto", color: "var(--text-dim)" }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && b.args && (
        <pre style={{ marginTop: 8, color: "var(--text-muted)", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
          {JSON.stringify(b.args, null, 2)}
        </pre>
      )}
    </div>
  );
}

function ToolResultCard({ b }: { b: Bubble }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{
      background: "var(--surface)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius)",
      padding: "8px 12px",
      fontSize: 12,
      fontFamily: "var(--font-mono)",
      maxWidth: 640,
    }}>
      <div
        style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", userSelect: "none" }}
        onClick={() => setOpen(v => !v)}
      >
        <span style={{ color: "var(--green)" }}>✓ {b.tool}</span>
        {b.elapsed != null && (
          <span style={{ color: "var(--text-dim)", fontSize: 11 }}>{b.elapsed.toFixed(2)}s</span>
        )}
        <span style={{ marginLeft: "auto", color: "var(--text-dim)" }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && (
        <pre style={{ marginTop: 8, color: "var(--text-muted)", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
          {b.text}
        </pre>
      )}
    </div>
  );
}

function BubbleView({ b }: { b: Bubble }) {
  if (b.kind === "tool_call") return <ToolCallCard b={b} />;
  if (b.kind === "tool_result") return <ToolResultCard b={b} />;

  if (b.kind === "thinking") return (
    <div style={{ color: "var(--text-dim)", fontSize: 12, fontStyle: "italic", padding: "2px 0" }}>
      thinking… (step {b.step})
    </div>
  );

  if (b.kind === "error") return (
    <div style={{
      background: "#2a1515",
      border: "1px solid var(--red)",
      borderRadius: "var(--radius)",
      padding: "10px 14px",
      color: "var(--red)",
      fontSize: 13,
      maxWidth: 640,
    }}>
      {b.text}
    </div>
  );

  const isUser = b.kind === "user";
  return (
    <div style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start" }}>
      <div style={{
        maxWidth: "72%",
        background: isUser ? "var(--primary)" : "var(--surface2)",
        color: "var(--text)",
        borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
        padding: "10px 14px",
        fontSize: 14,
        lineHeight: 1.55,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      }}>
        {b.text}
      </div>
    </div>
  );
}

export default function Chat() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [err, setErr] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => { scrollToBottom(); }, [bubbles, scrollToBottom]);

  async function loadSessions() {
    try {
      const r = await apiGet("/sessions");
      setSessions(r.sessions || []);
    } catch (e: unknown) {
      console.error(e);
    }
  }

  useEffect(() => { loadSessions(); }, []);

  async function newSession() {
    const r = await apiPost("/sessions/new", {});
    setSessionId(r.session_id);
    setBubbles([]);
    await loadSessions();
  }

  async function send() {
    const q = input.trim();
    if (!q || streaming) return;
    setInput("");
    setErr("");
    setStreaming(true);

    const userBubble: Bubble = { id: uid(), kind: "user", text: q };
    setBubbles(prev => [...prev, userBubble]);

    let currentSessionId = sessionId;
    let thinkingId: string | null = null;

    try {
      for await (const ev of streamQuery({ query: q, session_id: currentSessionId })) {
        if (ev.event === "thinking") {
          if (thinkingId) {
            setBubbles(prev => prev.filter(b => b.id !== thinkingId));
          }
          thinkingId = uid();
          const id = thinkingId;
          setBubbles(prev => [...prev, { id, kind: "thinking", text: "", step: ev.step }]);
        } else if (ev.event === "tool_call") {
          if (thinkingId) {
            setBubbles(prev => prev.filter(b => b.id !== thinkingId));
            thinkingId = null;
          }
          setBubbles(prev => [...prev, {
            id: uid(), kind: "tool_call", text: "", tool: ev.tool, args: ev.args, why: ev.why, step: ev.step,
          }]);
        } else if (ev.event === "tool_result") {
          setBubbles(prev => [...prev, {
            id: uid(), kind: "tool_result", text: ev.result || "", tool: ev.tool, elapsed: ev.elapsed_s, step: ev.step,
          }]);
        } else if (ev.event === "final") {
          if (thinkingId) {
            setBubbles(prev => prev.filter(b => b.id !== thinkingId));
            thinkingId = null;
          }
          setBubbles(prev => [...prev, {
            id: uid(), kind: "assistant", text: ev.answer || "", meta: ev.meta,
          }]);
          if (ev.session_id) {
            currentSessionId = ev.session_id;
            setSessionId(ev.session_id);
          }
          await loadSessions();
        } else if (ev.event === "error") {
          setBubbles(prev => [...prev, { id: uid(), kind: "error", text: ev.error || "Unknown error" }]);
        }
      }
    } catch (e: unknown) {
      if (thinkingId) setBubbles(prev => prev.filter(b => b.id !== thinkingId));
      const msg = e instanceof Error ? e.message : String(e);
      setErr(msg);
      setBubbles(prev => [...prev, { id: uid(), kind: "error", text: msg }]);
    } finally {
      setStreaming(false);
    }
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div style={{ display: "flex", height: "100%", overflow: "hidden" }}>
      {/* Session sidebar */}
      <div style={{
        width: 220,
        borderRight: "1px solid var(--border)",
        display: "flex",
        flexDirection: "column",
        background: "var(--surface)",
        flexShrink: 0,
      }}>
        <div style={{ padding: "12px 12px 8px", borderBottom: "1px solid var(--border)" }}>
          <button
            onClick={newSession}
            style={{
              width: "100%", padding: "7px 12px", borderRadius: "var(--radius)",
              background: "var(--primary)", color: "#fff", fontWeight: 600, fontSize: 13,
            }}
          >
            + New session
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "8px 6px" }}>
          {sessions.map(s => (
            <button
              key={s.id}
              onClick={() => { setSessionId(s.id); setBubbles([]); }}
              style={{
                display: "block", width: "100%", textAlign: "left",
                padding: "8px 10px", borderRadius: "var(--radius)", marginBottom: 2,
                background: sessionId === s.id ? "var(--surface3)" : "transparent",
                color: sessionId === s.id ? "var(--text)" : "var(--text-muted)",
                fontSize: 12,
              }}
            >
              <div style={{ fontWeight: 500 }}>Session #{s.id}</div>
              <div style={{ color: "var(--text-dim)", fontSize: 11 }}>
                {s.message_count} msgs · {fmtTime(s.created_at)}
              </div>
            </button>
          ))}
          {sessions.length === 0 && (
            <div style={{ color: "var(--text-dim)", fontSize: 12, padding: "8px 10px" }}>
              No sessions yet
            </div>
          )}
        </div>
      </div>

      {/* Chat area */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* Messages */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px", display: "flex", flexDirection: "column", gap: 10 }}>
          {bubbles.length === 0 && (
            <div style={{
              flex: 1, display: "flex", flexDirection: "column", alignItems: "center",
              justifyContent: "center", color: "var(--text-dim)", gap: 12,
            }}>
              <div style={{ fontSize: 48 }}>🤖</div>
              <div style={{ fontSize: 15, color: "var(--text-muted)" }}>Ask me anything</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", maxWidth: 500 }}>
                {[
                  "What is the weather in Berlin?",
                  "Look up DNS records for github.com",
                  "Remember: my timezone is UTC+3",
                  "Ingest this note: My project deadline is Friday",
                ].map(ex => (
                  <button
                    key={ex}
                    onClick={() => setInput(ex)}
                    style={{
                      padding: "6px 12px", borderRadius: 20,
                      background: "var(--surface2)", color: "var(--text-muted)",
                      border: "1px solid var(--border)", fontSize: 12,
                    }}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          )}
          {bubbles.map(b => <BubbleView key={b.id} b={b} />)}
          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <div style={{
          borderTop: "1px solid var(--border)",
          padding: "12px 16px",
          background: "var(--surface)",
          display: "flex",
          gap: 10,
          alignItems: "flex-end",
        }}>
          {sessionId && (
            <div style={{
              fontSize: 11, color: "var(--text-dim)", marginBottom: 4,
              position: "absolute", bottom: 78,
            }}>
              Session #{sessionId}
            </div>
          )}
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={onKey}
            placeholder="Ask anything… (Enter to send, Shift+Enter for newline)"
            rows={3}
            style={{
              flex: 1, padding: "10px 14px", resize: "none",
              borderRadius: "var(--radius-lg)", lineHeight: 1.5, fontSize: 14,
            }}
          />
          <button
            onClick={send}
            disabled={streaming || !input.trim()}
            style={{
              padding: "10px 20px", borderRadius: "var(--radius-lg)",
              background: streaming ? "var(--surface3)" : "var(--primary)",
              color: streaming ? "var(--text-dim)" : "#fff",
              fontWeight: 600, fontSize: 14, flexShrink: 0,
              transition: "background 0.15s",
            }}
          >
            {streaming ? "…" : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}
