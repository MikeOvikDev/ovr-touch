import { type ChangeEvent } from "react";
import {
  TRACKS,
  CUE_LABELS,
} from "../demoData";
import {
  SIDE_LABELS,
  formatClock,
  parseMmSs,
  type SideKey,
} from "../matchLogic";
import type { CueKey } from "../types";
import { useMatchUi } from "../state/MatchUiContext";

export function SettingsView() {
  const { theme, tab, music, pause, pauseLenText, setPauseLenText, pauseLenText2, setPauseLenText2, periodLen, otLen, numPeriods, homeDefendsP1, setMusic, setPause, periodLenText, setPeriodLenText, otLenText, setOtLenText, patchState, savePeriodLen, saveOtLen, cardStyle, btnBase } = useMatchUi();
  return (
    <>
        {tab === "music" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>Klocka</div>
            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Antal perioder</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
                {([2, 3] as (2 | 3)[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => patchState({ numPeriods: n })}
                    style={{ ...btnBase, fontSize: 14, background: numPeriods === n ? theme.fill.primary : theme.bg.subtle, color: numPeriods === n ? theme.text.onPrimary : theme.text.primary }}
                  >
                    {n} perioder
                  </button>
                ))}
              </div>
              {([
                { label: "Periodlängd", now: periodLen, text: periodLenText, set: setPeriodLenText, save: savePeriodLen },
                { label: "Paustid", now: pause.length, text: pauseLenText2, set: setPauseLenText2, save: () => { const v = parseMmSs(pauseLenText2); if (v !== null && v > 0) { setPause({ length: v }); setPauseLenText2(""); } } },
                { label: "Förlängning (OT)", now: otLen, text: otLenText, set: setOtLenText, save: saveOtLen },
              ]).map((f) => (
                <div key={f.label} style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>{f.label}: nu {formatClock(f.now)}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6 }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="mm:ss"
                      value={f.text}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => f.set(e.target.value)}
                      style={{ minHeight: 48, borderRadius: theme.radius.md, border: "1px solid " + (f.text !== "" && parseMmSs(f.text) === null ? theme.text.danger : theme.border.strong), background: theme.bg.base, color: theme.text.primary, fontSize: 16, padding: "4px 10px" }}
                    />
                    <button type="button" onClick={f.save} style={{ ...btnBase, fontSize: 14 }}>
                      Spara
                    </button>
                  </div>
                </div>
              ))}
              <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 10 }}>Räknar upp eller ner ställs in längst ned på sidan.</div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Hemmalaget försvarar i period 1</div>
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
                        fontSize: 14,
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
            <div style={{ fontSize: 18, fontWeight: 700 }}>Musik</div>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, fontWeight: 700, color: theme.text.secondary }}>SPELAR NU (SIMULERAT)</div>
              <div style={{ fontSize: 22, fontWeight: 700, margin: "6px 0" }}>
                {music.playing !== null ? TRACKS[music.playing] : "Tyst"}
              </div>
              {music.cueLabel && <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>Senaste trigger: {music.cueLabel}</div>}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <button type="button" onClick={() => setMusic({ playing: music.playing === null ? music.map.paus : null, cueLabel: "Manuellt" })} style={{ ...btnBase }}>
                  {music.playing === null ? "Spela" : "Paus"}
                </button>
                <button type="button" onClick={() => setMusic({ playing: ((music.playing ?? -1) + 1) % TRACKS.length, cueLabel: "Manuellt (nästa)" })} style={{ ...btnBase }}>
                  Nästa
                </button>
                <button
                  type="button"
                  onClick={() => setMusic({ auto: !music.auto })}
                  style={{ ...btnBase, background: music.auto ? theme.fill.primary : theme.bg.subtle, color: music.auto ? theme.text.onPrimary : theme.text.primary }}
                >
                  Auto {music.auto ? "på" : "av"}
                </button>
              </div>
              <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 8 }}>
                Auto: musiken tystnar när klockan startar och börjar direkt när den stoppas. Vid timeout, mål, utvisning eller periodslut spelas låten för den händelsen, annars paus-musiken.
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Låt per händelse</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(Object.keys(CUE_LABELS) as CueKey[]).map((k) => (
                  <label key={k} style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
                    {CUE_LABELS[k]}
                    <select
                      value={String(music.map[k])}
                      onChange={(e: ChangeEvent<HTMLSelectElement>) => setMusic({ map: { ...music.map, [k]: Number(e.target.value) } })}
                      style={{ minHeight: 48, borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 15, padding: "4px 8px" }}
                    >
                      {TRACKS.map((t, i) => (
                        <option key={i} value={String(i)}>{t}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Paus: tid och musik</div>
              <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
                Pausen startar automatiskt vid periodslut och musiken går hela pausen. Den tystnar när pausen tar slut eller när nästa period startar.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, marginBottom: 10 }}>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={"Paustid nu " + formatClock(pause.length) + " (mm:ss)"}
                  value={pauseLenText}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setPauseLenText(e.target.value)}
                  style={{ minHeight: 48, borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 16, padding: "4px 10px" }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = parseMmSs(pauseLenText);
                    if (v !== null && v > 0) {
                      setPause({ length: v });
                      setPauseLenText("");
                    }
                  }}
                  style={{ ...btnBase, fontSize: 14 }}
                >
                  Spara paustid
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
                {([
                  { id: "random", label: "Slumpa från hela listan" },
                  { id: "selected", label: "Utvalda låtar" },
                ] as { id: "random" | "selected"; label: string }[]).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setPause({ mode: o.id })}
                    style={{ ...btnBase, fontSize: 14, background: pause.mode === o.id ? theme.fill.primary : theme.bg.subtle, color: pause.mode === o.id ? theme.text.onPrimary : theme.text.primary }}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {pause.mode === "selected" && (
                <>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}>
                    {TRACKS.map((t, i) => {
                      const on = pause.selected.includes(i);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPause({ selected: on ? pause.selected.filter((x) => x !== i) : [...pause.selected, i] })}
                          style={{ ...btnBase, minHeight: 48, justifyContent: "flex-start", fontSize: 14, background: on ? theme.fill.accentSubtle : theme.bg.subtle }}
                        >
                          {on ? "✓ " + (pause.selected.indexOf(i) + 1) + ". " : ""}{t}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPause({ shuffle: !pause.shuffle })}
                    style={{ ...btnBase, width: "100%", fontSize: 14 }}
                  >
                    {pause.shuffle ? "Ordning: blandad (tryck för i ordning)" : "Ordning: i vald ordning (tryck för blanda)"}
                  </button>
                </>
              )}
            </div>

            <div style={{ ...cardStyle, fontSize: 12, color: theme.text.secondary }}>
              Demo – i verkligheten styrs en högtalare via t.ex. Spotify Connect (kräver Premium) eller en tjänst för offentlig miljö; lokalen behöver STIM/SAMI-licens.
            </div>
          </div>
        )}
    </>
  );
}
