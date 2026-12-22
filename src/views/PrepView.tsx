import { type ChangeEvent } from "react";
import {
  SIDE_LABELS,
  formatClock,
  type SideKey,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";
import { READY_KEY } from "../pilot/modeFromDemo";
import { META_MATCH_READY_AT, STORE_META, idbPut } from "../idb";
import { containsContactDetail } from "../pilot/contactGuard";

export function PrepView() {
  const { theme, state, tab, setTab, periodLen, numPeriods, phase, officials, homeDefendsP1, patchState, startMatch, setLineupTeam, cardStyle, btnBase } = useMatchUi();
  const ready = typeof localStorage !== "undefined" && localStorage.getItem(READY_KEY) === "1";
  const prepOk = !!(state.homeLocked && state.awayLocked && state.settingsOk && state.officialsOk && state.sidesOk);
  return (
    <>
        {tab === "match" && phase === "prep" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>Förberedelser</div>
              {([
                { label: "Laguppställning Hemma", ok: state.homeLocked, action: "Till Lag", go: () => { setLineupTeam("home"); setTab("lineup"); } },
                { label: "Laguppställning Borta", ok: state.awayLocked, action: "Till Lag", go: () => { setLineupTeam("away"); setTab("lineup"); } },
                { label: "Matchinställningar (" + numPeriods + " × " + formatClock(periodLen) + ")", ok: !!state.settingsOk, action: state.settingsOk ? "Ändra" : "Bekräfta", go: () => patchState({ settingsOk: !state.settingsOk }) },
                { label: "Funktionärer", ok: !!state.officialsOk, action: state.officialsOk ? "Ändra" : "Bekräfta", go: () => patchState({ officialsOk: !state.officialsOk }) },
                { label: "Hemmalaget försvarar i period 1: " + SIDE_LABELS[homeDefendsP1], ok: !!state.sidesOk, action: state.sidesOk ? "Ändra" : "Bekräfta", go: () => patchState({ sidesOk: !state.sidesOk }) },
              ]).map((it) => (
                <div key={it.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px solid " + theme.border.subtle }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{it.label}</div>
                    <div style={{ fontSize: 12, color: it.ok ? theme.text.success : theme.text.secondary }}>{it.ok ? "Klar / Låst" : "Ej klar"}</div>
                  </div>
                  <button type="button" onClick={it.go} style={{ ...btnBase, minHeight: 48, fontSize: 14 }}>
                    {it.action}
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => setTab("music")} style={{ ...btnBase, width: "100%", marginTop: 10, fontSize: 14 }}>
                Öppna Inställningar (klocka och musik)
              </button>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Vilken sida försvarar hemmalaget i period 1?</div>
              <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                Lagen byter sida varje period. Förlängning räknas som en ny period, men kan ändras under matchen.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
                {(["sekretariat", "bortre"] as SideKey[]).map((side) => {
                  const active = homeDefendsP1 === side;
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => patchState({ homeDefendsP1: side })}
                      style={{
                        ...btnBase,
                        fontSize: 15,
                        background: active ? theme.fill.primary : theme.bg.subtle,
                        color: active ? theme.text.onPrimary : theme.text.primary,
                      }}
                    >
                      {SIDE_LABELS[side]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Funktionärer (demo)</div>
              {["Domare", "Domare", "Linjedomare", "Linjedomare"].map((role, i) => (
                <label key={i} style={{ fontSize: 12, color: theme.text.secondary, display: "block", marginBottom: 6 }}>
                  {role} {i % 2 + 1}
                  <input
                    type="text"
                    disabled={!!state.officialsOk}
                    value={officials[i]}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      if (containsContactDetail(e.target.value)) return;
                      const next = [...officials];
                      next[i] = e.target.value;
                      patchState({ officials: next });
                    }}
                    style={{ width: "100%", boxSizing: "border-box", minHeight: 46, marginTop: 2, padding: "4px 10px", borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 15 }}
                  />
                </label>
              ))}
            </div>

            {state.role === "ovr" && (
              <button
                type="button"
                disabled={!prepOk || ready}
                onClick={() => {
                  localStorage.setItem(READY_KEY, "1");
                  void idbPut(STORE_META, Date.now(), META_MATCH_READY_AT);
                  patchState({});
                }}
                style={{ ...btnBase, minHeight: 56, fontSize: 16, fontWeight: 700 }}
              >
                {ready ? "Klar för start – inväntar nedsläpp" : "Klar för start"}
              </button>
            )}
            <button
              type="button"
              disabled={!prepOk || !ready || (state.role !== "tidtagare" && state.role !== "ovr")}
              onClick={startMatch}
              style={{
                ...btnBase,
                minHeight: 64,
                fontSize: 18,
                fontWeight: 700,
                background: theme.fill.primary,
                color: theme.text.onPrimary,
                border: "none",
                opacity: prepOk && ready && (state.role === "tidtagare" || state.role === "ovr") ? 1 : 0.5,
              }}
            >
              Starta match
            </button>
          </div>
        )}
    </>
  );
}
