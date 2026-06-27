import React from "react";
import { BrowserRouter, Routes, Route, Navigate, NavLink } from "react-router-dom";
import Chat from "./pages/Chat";
import Ingest from "./pages/Ingest";
import Memory from "./pages/Memory";
import Skills from "./pages/Skills";
import Settings from "./pages/Settings";

const NAV: { to: string; label: string; icon: string }[] = [
  { to: "/chat", label: "Chat", icon: "💬" },
  { to: "/ingest", label: "Ingest", icon: "📄" },
  { to: "/memory", label: "Memory", icon: "🧠" },
  { to: "/skills", label: "Skills", icon: "⚡" },
  { to: "/settings", label: "Settings", icon: "⚙️" },
];

export default function App() {
  return (
    <BrowserRouter>
      <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        <nav style={{
          width: 200,
          background: "var(--surface)",
          borderRight: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
          padding: "16px 10px",
          gap: 4,
          flexShrink: 0,
        }}>
          <div style={{ padding: "0 6px 16px", borderBottom: "1px solid var(--border)", marginBottom: 8 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary)" }}>OmegaGrid</div>
            <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>AI Agent Platform</div>
          </div>

          {NAV.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              style={({ isActive }) => ({
                display: "flex",
                alignItems: "center",
                gap: 9,
                padding: "8px 10px",
                borderRadius: "var(--radius)",
                textDecoration: "none",
                color: isActive ? "var(--text)" : "var(--text-muted)",
                background: isActive ? "var(--surface2)" : "transparent",
                fontWeight: isActive ? 500 : 400,
                transition: "background 0.12s, color 0.12s",
              })}
            >
              <span style={{ fontSize: 15 }}>{icon}</span>
              {label}
            </NavLink>
          ))}
        </nav>

        <main style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          <Routes>
            <Route path="/chat" element={<Chat />} />
            <Route path="/ingest" element={<Ingest />} />
            <Route path="/memory" element={<Memory />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/chat" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
