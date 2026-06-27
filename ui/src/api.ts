import { loadSettings } from "./store";

function headers(extra?: Record<string, string>): Record<string, string> {
  const { apiKey } = loadSettings();
  return {
    "Content-Type": "application/json",
    ...(apiKey ? { "X-API-Key": apiKey } : {}),
    ...extra,
  };
}

function base(): string {
  return loadSettings().backendUrl || "/api";
}

export async function apiFetch(path: string, init?: RequestInit) {
  const r = await fetch(`${base()}${path}`, {
    ...init,
    headers: { ...headers(), ...(init?.headers as Record<string, string> | undefined) },
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => r.statusText);
    throw new Error(`HTTP ${r.status}: ${txt}`);
  }
  return r.json();
}

export function apiGet(path: string) {
  return apiFetch(path);
}

export function apiPost(path: string, body: unknown) {
  return apiFetch(path, { method: "POST", body: JSON.stringify(body) });
}

export interface ChatEvent {
  event: string;
  step?: number;
  tool?: string;
  args?: Record<string, unknown>;
  why?: string;
  result?: string;
  elapsed_s?: number;
  session_id?: number;
  answer?: string;
  meta?: Record<string, unknown>;
  error?: string;
  memories?: unknown[];
}

export async function* streamQuery(params: {
  query: string;
  session_id?: number | null;
  remember?: boolean;
  max_steps?: number;
}): AsyncGenerator<ChatEvent> {
  const { apiKey, backendUrl, remember, maxSteps } = loadSettings();

  const resp = await fetch(`${backendUrl}/query/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { "X-API-Key": apiKey } : {}),
    },
    body: JSON.stringify({
      query: params.query,
      session_id: params.session_id ?? null,
      remember: params.remember ?? remember,
      max_steps: params.max_steps ?? maxSteps,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => resp.statusText);
    throw new Error(`HTTP ${resp.status}: ${txt}`);
  }

  const reader = resp.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    const lines = buf.split("\n");
    buf = lines.pop() ?? "";

    for (const line of lines) {
      if (line.startsWith("data: ")) {
        const raw = line.slice(6).trim();
        if (!raw || raw === "[DONE]") continue;
        try {
          yield JSON.parse(raw) as ChatEvent;
        } catch {
          // skip malformed SSE frame
        }
      }
    }
  }
}
