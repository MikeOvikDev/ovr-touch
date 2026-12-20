import { STORAGE_KEY, makeInitialState } from "./demoData";
import { upcastState } from "./schema";
import type { RoleKey } from "./matchLogic";
import type { DemoState, TabKey } from "./types";

export const QUARANTINE_KEY = STORAGE_KEY + "_quarantine";

export interface LoadOutcome {
  state: DemoState;
  error: string | null;
  persist: boolean;
}

function quarantineRaw(raw: string): void {
  try {
    window.localStorage.setItem(QUARANTINE_KEY, raw);
  } catch {
    // Karantänen är bästa möjliga kopia. Originalnyckeln lämnas orörd även om kopian misslyckas.
  }
}

export function loadMatch(): LoadOutcome {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: makeInitialState(), error: null, persist: true };
    const parsed: unknown = JSON.parse(raw);
    const result = upcastState(parsed);
    if (result.ok) return { state: result.value, error: null, persist: true };
    quarantineRaw(raw);
    return {
      state: makeInitialState(),
      error: "Sparad matchdata kunde inte läsas och har lagts i karantän. Originalet är orört.",
      persist: false,
    };
  } catch {
    if (raw) quarantineRaw(raw);
    return {
      state: makeInitialState(),
      error: "Sparad matchdata kunde inte läsas och har lagts i karantän. Originalet är orört.",
      persist: false,
    };
  }
}

export function loadState(): DemoState {
  return loadMatch().state;
}

export function saveState(state: DemoState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Om lagringen är full eller blockerad fortsätter demon i minnet.
  }
}

export function visibleTabs(role?: RoleKey | null): { id: TabKey; label: string }[] {
  if (role === "tidtagare") {
    return [
      { id: "match", label: "Klocka" },
      { id: "music", label: "Inställn." },
    ];
  }
  if (role === "speaker") {
    return [
      { id: "speaker", label: "Speaker" },
      { id: "music", label: "Inställn." },
    ];
  }
  if (role === "boxSekretariat" || role === "boxBortre") {
    return [{ id: "box", label: "Bås" }];
  }
  return [
    { id: "match", label: "Match" },
    { id: "lineup", label: "Lag" },
    { id: "log", label: "Logg" },
    { id: "music", label: "Inställn." },
  ];
}

export function tabForRole(role?: RoleKey | null): TabKey {
  if (!role) return "intro";
  if (role === "speaker") return "speaker";
  if (role === "boxSekretariat" || role === "boxBortre") return "box";
  return "match";
}

export function nowHHMM(): string {
  return new Date().toTimeString().slice(0, 5);
}

export function newEventId(): string {
  return "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
}

export function shuffledList(a: number[]): number[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = b[i];
    const u = b[j];
    if (t === undefined || u === undefined) continue;
    b[i] = u;
    b[j] = t;
  }
  return b;
}
