import { useEffect, useState } from "react";
import { registerSW } from "virtual:pwa-register";
import { canApplyPwaUpdate, pwaUpdateHint } from "../pwaUpdate";
import { useMatchUi } from "../state/MatchUiContext";

export function PwaUpdateBar() {
  const { theme, clockRunning, phase, btnBase } = useMatchUi();
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateSW, setUpdateSW] = useState<((reload?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    const update = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
    });
    setUpdateSW(() => update);
  }, []);

  if (!needRefresh) return null;

  const allowed = canApplyPwaUpdate(clockRunning, phase);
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
      <div style={{ fontSize: 14, fontWeight: 700 }}>{pwaUpdateHint(clockRunning, phase)}</div>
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
