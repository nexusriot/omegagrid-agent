// Simple localStorage-backed settings store

const SETTINGS_KEY = "omegagrid_settings";

export interface Settings {
  apiKey: string;
  backendUrl: string;
  maxSteps: number;
  remember: boolean;
}

const defaults: Settings = {
  apiKey: import.meta.env.VITE_GATEWAY_API_KEY || "",
  backendUrl: "/api",
  maxSteps: 8,
  remember: true,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {}
  return { ...defaults };
}

export function saveSettings(s: Partial<Settings>): Settings {
  const current = loadSettings();
  const next = { ...current, ...s };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}
