import { useMatchUi } from "../state/MatchUiContext";

export function ClockSourceCard() {
  const {
    theme,
    tab,
    phase,
    clockInput,
    otSkaters,
    wakeLockMethod,
    loseClockSignal,
    restoreClockSignal,
    setOtSkaters,
    cardStyle,
    btnBase,
  } = useMatchUi();
  if (tab !== "music" && !(tab === "match" && phase === "match")) return null;
  return (
    <div style={cardStyle}>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Klockkälla</div>
      <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
        Adaptern tar bara emot tid. Simulatorn är lokal. När signalen saknas går klockan manuellt och händelser märks `klocka: manuell`.
      </div>
      <div style={{ fontSize: 13, marginBottom: 8 }}>
        Nu: {clockInput === "manual" ? "manuell tid" : "simulerad tavla"} · Wake Lock: {wakeLockMethod}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          onClick={loseClockSignal}
          style={{
            ...btnBase,
            fontSize: 13,
            background: clockInput === "manual" ? theme.fill.warningSubtle : theme.bg.subtle,
          }}
        >
          Simulera saknad signal
        </button>
        <button type="button" onClick={restoreClockSignal} style={{ ...btnBase, fontSize: 13 }}>
          Återställ simulerad signal
        </button>
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Övertid: utespelare</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {([3, 4] as const).map((n) => {
          const active = otSkaters === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => setOtSkaters(n)}
              style={{
                ...btnBase,
                fontSize: 14,
                background: active ? theme.fill.primary : theme.bg.subtle,
                color: active ? theme.text.onPrimary : theme.text.primary,
              }}
            >
              {n} mot {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}
