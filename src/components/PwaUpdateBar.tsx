import { useSyncExternalStore } from "react";
import { registerSW } from "virtual:pwa-register";
import { canApplyPwaUpdate, pwaUpdateHint } from "../pwaUpdate";
import { useMatchUi } from "../state/MatchUiContext";

let needRefresh = false;
let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      needRefresh = true;
      emit();
    },
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getNeedRefresh(): boolean {
  return needRefresh;
}

export function PwaUpdateBar() {
  const { theme, phase, btnBase } = useMatchUi();
  const refresh = useSyncExternalStore(subscribe, getNeedRefresh, () => false);

  if (!refresh) return null;

  const allowed = canApplyPwaUpdate(phase);
  return (
    <div
      role="status"
      style={{
        padding: 12,
        borderRadius: theme.radius.lg,
        border: "1px solid " + theme.border.strong,
        background: theme.fill.accentSubtle,
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 700 }}>{pwaUpdateHint(phase)}</div>
      <button
        type="button"
        disabled={!allowed}
        onClick={() => {
          if (!allowed || !updateSW) return;
          void updateSW(true);
        }}
        style={{
          ...btnBase,
          width: "100%",
          opacity: allowed ? 1 : 0.5,
        }}
      >
        Uppdatera
      </button>
    </div>
  );
}
