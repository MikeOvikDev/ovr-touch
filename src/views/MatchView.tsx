import { type ChangeEvent } from "react";
import { TRACKS } from "../demoData";
import {
  SIDE_LABELS,
  TEAM_NAMES,
  attackingTeam,
  formatClock,
  homeDefendsSide,
  oppositeSide,
  canControlClock,
  parseMmSs,
  type PeriodKey,
  type SideKey,
} from "../matchLogic";
import { isPenaltyExpiringSoon } from "../roleUx";
import { ClockAdjustPanel } from "../components/ClockAdjustPanel";
import { GoalieWizard } from "../components/GoalieWizard";
import { GoalWizard } from "../components/GoalWizard";
import { PenaltyWizard } from "../components/PenaltyWizard";
import { useMatchUi } from "../state/MatchUiContext";

export function MatchView() {
  const { theme, state, tab, setTab, clockRunning, setClockRunning, music, pause, pauseText, setPauseText, clockMode, numPeriods, phase, homeDefendsP1, otHomeDefends, elapsedTimeStr, dispSec, setPause, startPause, endPause, adjustPause, patchState, goToEnd, mvTeam, setMvTeam, toConfirm, goalTeam, penTeam, openAdjust, handleClockTap, stats, changePeriod, adjustClock, openGoalWizard, openPenaltyWizard, addShotOnSide, removeShotOnSide, eventLabel, timeoutsUsed, timeoutLabel, requestTimeout, undoLastEvent, clearPenaltyEarly, goalieLabel, cardStyle, btnBase, homeAccent, awayAccent, displayClockSec, manualClock } = useMatchUi();
  const shownClockSec = clockRunning ? displayClockSec : state.clockSec;
  const latestIsClock = state.events[0]?.type === "clock";
  const clockCorrectionBlocked = latestIsClock && !canControlClock(state.role);
  const clockCorrectionHint = !state.role
    ? "Välj roll först för att korrigera klockan."
    : "Den här rollen får inte korrigera klockan.";
  const clockAllowed = canControlClock(state.role);
  return (
    <>
        {/* MATCH TAB */}
        {tab === "match" && phase === "match" && (
          <div className={state.role === "tidtagare" ? "ovr-match ovr-match-clock-only" : "ovr-match"}>
            <div className="ovr-match-board">
            <div style={cardStyle}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                  marginBottom: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", gap: 6 }}>
                  {(["P1", "P2", "P3", "OT"] as PeriodKey[]).filter((p) => p !== "P3" || numPeriods === 3).map((p) => {
                    const active = state.period === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        disabled={!clockAllowed}
                        onClick={() => {
                          if (!clockAllowed) return;
                          changePeriod(p);
                        }}
                        style={{
                          minHeight: 44,
                          minWidth: 46,
                          borderRadius: theme.radius.md,
                          border: "1px solid " + (active ? theme.text.primary : theme.border.default),
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                          fontSize: 14,
                          fontWeight: 700,
                          cursor: clockAllowed ? "pointer" : "default",
                          opacity: clockAllowed ? 1 : 0.55,
                        }}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: clockRunning ? theme.text.success : theme.text.secondary,
                  }}
                >
                  {manualClock
                    ? "Klocksignal saknas – manuell tid"
                    : clockRunning
                      ? "Klocka går (sim. tavla)"
                      : "Klocka stoppad"}
                </span>
              </div>

              <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 10 }}>
                {TEAM_NAMES.home} försvarar {SIDE_LABELS[homeDefendsSide(state.period, homeDefendsP1, numPeriods, otHomeDefends)].toLowerCase()} · {TEAM_NAMES.away} försvarar {SIDE_LABELS[oppositeSide(homeDefendsSide(state.period, homeDefendsP1, numPeriods, otHomeDefends))].toLowerCase()}
              </div>
              {state.period === "OT" && clockAllowed && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10 }}>
                  {(["sekretariat", "bortre"] as SideKey[]).map((side) => {
                    const active = homeDefendsSide("OT", homeDefendsP1, numPeriods, otHomeDefends) === side;
                    return (
                      <button
                        key={side}
                        type="button"
                        onClick={() => patchState({ otHomeDefends: side })}
                        style={{
                          ...btnBase,
                          minHeight: 44,
                          fontSize: 12,
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                        }}
                      >
                        OT: hemma försvarar {side === "sekretariat" ? "sekretariatet" : "bortre sidan"}
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto 1fr",
                  alignItems: "center",
                  gap: 8,
                  textAlign: "center",
                  marginBottom: 12,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      borderBottom: "3px solid " + homeAccent,
                      paddingBottom: 4,
                      marginBottom: 4,
                    }}
                  >
                    {TEAM_NAMES.home}
                  </div>
                  <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>
                    {stats.homeGoals}
                  </div>
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 4 }}>
                    Skott: {stats.homeShots} · MV {goalieLabel(state.homeGoalie)}
                  </div>
                </div>

                <div style={{ fontSize: 28, fontWeight: 700, color: theme.text.tertiary }}>–</div>

                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      borderBottom: "3px solid " + awayAccent,
                      paddingBottom: 4,
                      marginBottom: 4,
                    }}
                  >
                    {TEAM_NAMES.away}
                  </div>
                  <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>
                    {stats.awayGoals}
                  </div>
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 4 }}>
                    Skott: {stats.awayShots} · MV {goalieLabel(state.awayGoalie)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 8px",
                  borderRadius: theme.radius.lg,
                  background: theme.bg.subtle,
                  border: "1px solid " + theme.border.default,
                }}
              >
                <div
                  onClick={clockAllowed ? handleClockTap : undefined}
                  onDoubleClick={clockAllowed ? openAdjust : undefined}
                  title={clockAllowed ? "Dubbeltryck för att justera klockan" : "Klockan styrs av tidtagaren eller OVR"}
                  style={{
                    cursor: clockAllowed ? "pointer" : "default",
                    touchAction: "manipulation",
                    userSelect: "none",
                    fontSize: 46,
                    fontWeight: 700,
                    fontFamily: theme.font.mono,
                    fontVariantNumeric: "tabular-nums",
                    letterSpacing: "0.04em",
                    lineHeight: 1,
                    minWidth: "5.4ch",
                    display: "inline-block",
                    textAlign: "center",
                  }}
                >
                  {formatClock(dispSec(shownClockSec))}
                </div>
                <div style={{ fontSize: 13, color: theme.text.secondary }}>
                  {clockMode === "down" ? "Räknar ner" : "Räknar upp"} · speltid {elapsedTimeStr(state.period, shownClockSec)}
                </div>

                {clockAllowed ? (
                <div style={{ display: "grid", gridTemplateColumns: "64px 1fr 64px", gap: 8, width: "100%" }}>
                  <button
                    type="button"
                    onClick={() => adjustClock(-10)}
                    style={{ ...btnBase, minHeight: 56, fontSize: 15 }}
                  >
                    −10s
                  </button>
                  <button
                    type="button"
                    onClick={() => setClockRunning((r) => !r)}
                    style={{
                      ...btnBase,
                      minHeight: 62,
                      fontSize: 20,
                      fontWeight: 700,
                      background: clockRunning ? theme.fill.dangerSubtle : theme.fill.successSubtle,
                      color: clockRunning ? theme.text.danger : theme.text.success,
                      border: "2px solid " + (clockRunning ? theme.text.danger : theme.text.success),
                    }}
                  >
                    {clockRunning ? "STOPP" : "START"}
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustClock(10)}
                    style={{ ...btnBase, minHeight: 56, fontSize: 15 }}
                  >
                    +10s
                  </button>
                </div>
                ) : (
                  <div
                    role="status"
                    style={{
                      width: "100%",
                      padding: "12px 10px",
                      borderRadius: theme.radius.md,
                      border: "1px solid " + theme.border.strong,
                      background: theme.bg.elevated,
                      color: theme.text.primary,
                      fontSize: 14,
                      fontWeight: 700,
                      textAlign: "center",
                    }}
                  >
                    Klockan styrs av tidtagaren eller OVR. Den här rollen kan inte starta eller stoppa.
                  </div>
                )}
              </div>

              {clockAllowed && (
              <button
                type="button"
                onClick={openAdjust}
                style={{ ...btnBase, minHeight: 44, width: "100%", marginTop: 8, fontSize: 14, color: theme.text.secondary }}
              >
                Justera klockan (eller dubbeltryck på tiden)
              </button>
              )}

              {clockAllowed && <ClockAdjustPanel />}

              {state.activePenalties.length > 0 && (
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>
                    PÅGÅENDE UTVISNINGAR (räknar ner med klockan)
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {state.activePenalties.map((pen) => {
                      const soon = isPenaltyExpiringSoon(pen.remainingSec);
                      return (
                      <div
                        key={pen.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "8px 10px",
                          borderRadius: theme.radius.md,
                          background: soon ? theme.fill.dangerSubtle : theme.fill.warningSubtle,
                          border: "2px solid " + (soon ? theme.text.danger : theme.border.strong),
                          fontSize: 14,
                          fontWeight: 600,
                        }}
                      >
                        <span>
                          {pen.team === "home" ? "H" : "B"} #{pen.playerNo === 0 ? "Lag" : pen.playerNo} · {pen.offence}
                          {pen.serving === false ? " · kö" : ""}
                          {soon ? " · går ut snart" : ""}
                        </span>
                        <span style={{ fontFamily: theme.font.mono, fontWeight: 700, color: soon ? theme.text.danger : theme.text.warning, fontVariantNumeric: "tabular-nums", minWidth: "5.4ch", display: "inline-block", textAlign: "right" }}>
                          {formatClock(pen.remainingSec)}
                        </span>
                        {state.role !== "tidtagare" && (
                        <button
                          type="button"
                          onClick={() => clearPenaltyEarly(pen.id)}
                          style={{
                            border: "1px solid " + theme.border.strong,
                            background: theme.bg.elevated,
                            color: theme.text.primary,
                            cursor: "pointer",
                            fontSize: 16,
                            fontWeight: 700,
                            minHeight: 44,
                            minWidth: 44,
                            padding: 0,
                          }}
                          title="Avsluta utvisning"
                        >
                          ✕
                        </button>
                        )}
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {pause.active && (
              <div style={{ ...cardStyle, border: "2px solid " + theme.text.primary }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>PERIODPAUS</div>
                <div style={{ fontSize: 40, fontWeight: 700, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums", textAlign: "center", margin: "4px 0" }}>
                  Paus – {formatClock(pause.remaining)}
                </div>
                <div style={{ fontSize: 13, textAlign: "center", color: theme.text.secondary, marginBottom: 8 }}>
                  Pausmusik: {music.playing !== null ? TRACKS[music.playing] : "Tyst"}
                </div>
                {clockAllowed && (
                <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 8 }}>
                  {[-60, -10, 10, 60].map((d) => (
                    <button key={d} type="button" onClick={() => adjustPause(d)} style={{ ...btnBase, minHeight: 56, fontSize: 15, fontWeight: 700 }}>
                      {(d > 0 ? "+" : "−") + (Math.abs(d) === 60 ? "1 min" : "10 s")}
                    </button>
                  ))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, marginBottom: 8 }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="mm:ss, t.ex. 14:30"
                    value={pauseText}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setPauseText(e.target.value)}
                    style={{ minHeight: 52, borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 18, fontFamily: theme.font.mono, padding: "4px 10px" }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const v = parseMmSs(pauseText);
                      if (v !== null) {
                        setPause({ remaining: v });
                        setPauseText("");
                      }
                    }}
                    style={{ ...btnBase, fontSize: 14 }}
                  >
                    Sätt tid
                  </button>
                </div>
                {pauseText !== "" && parseMmSs(pauseText) === null && (
                  <div style={{ fontSize: 13, color: theme.text.danger, marginBottom: 8 }}>Skriv tiden som mm:ss</div>
                )}
                <button type="button" onClick={() => endPause("Paus avslutad manuellt")} style={{ ...btnBase, width: "100%" }}>
                  Avsluta paus
                </button>
                </>
                )}
              </div>
            )}

            {clockAllowed && state.clockSec <= 0 && (state.period === "OT" || state.period === (numPeriods === 2 ? "P2" : "P3")) && (
              <button type="button" onClick={goToEnd} style={{ ...btnBase, width: "100%", fontWeight: 700 }}>
                Avsluta match → protokoll
              </button>
            )}

            {clockAllowed && !pause.active && state.clockSec <= 0 && (
              <button type="button" onClick={startPause} style={{ ...btnBase, width: "100%" }}>
                Starta paus ({formatClock(pause.length)})
              </button>
            )}

            <div style={{ ...cardStyle, padding: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13 }}>
                <span style={{ color: theme.text.secondary }}>Musik (demo): </span>
                <strong>{music.playing !== null ? TRACKS[music.playing] : "Tyst"}</strong>
              </div>
              <button type="button" onClick={() => setTab("music")} style={{ ...btnBase, minHeight: 44, fontSize: 13, padding: "4px 10px" }}>
                Musik
              </button>
            </div>
            </div>

            <div className="ovr-match-actions">
            <GoalWizard />

            <PenaltyWizard />

            <GoalieWizard />

            {!goalTeam && !penTeam && !mvTeam && state.role !== "tidtagare" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => openGoalWizard("home")}
                    style={{
                      ...btnBase,
                      minHeight: 72,
                      fontSize: 18,
                      fontWeight: 700,
                      borderLeft: "6px solid " + homeAccent,
                    }}
                  >
                    MÅL HEMMA
                  </button>
                  <button
                    type="button"
                    onClick={() => openGoalWizard("away")}
                    style={{
                      ...btnBase,
                      minHeight: 72,
                      fontSize: 18,
                      fontWeight: 700,
                      borderLeft: "6px solid " + awayAccent,
                    }}
                  >
                    MÅL BORTA
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => openPenaltyWizard("home")}
                    style={{
                      ...btnBase,
                      minHeight: 64,
                      fontSize: 16,
                      borderLeft: "6px solid " + homeAccent,
                    }}
                  >
                    Utvisning Hemma
                  </button>
                  <button
                    type="button"
                    onClick={() => openPenaltyWizard("away")}
                    style={{
                      ...btnBase,
                      minHeight: 64,
                      fontSize: 16,
                      borderLeft: "6px solid " + awayAccent,
                    }}
                  >
                    Utvisning Borta
                  </button>
                </div>

                <div style={{ ...cardStyle, padding: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Skott mot mål på respektive sida</div>
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                    Båsen räknar skott mot målet på sin sida. Appen översätter till lag utifrån vilken ände lagen försvarar i perioden.
                  </div>
                  {(["sekretariat", "bortre"] as SideKey[]).map((side) => {
                    const attacker = attackingTeam(side, state.period, homeDefendsP1, numPeriods, otHomeDefends);
                    const accent = attacker === "home" ? homeAccent : awayAccent;
                    return (
                      <div key={side} style={{ marginBottom: 8 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, borderLeft: "6px solid " + accent, paddingLeft: 8, marginBottom: 6 }}>
                          {SIDE_LABELS[side]} · anfaller: {TEAM_NAMES[attacker]}
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 72px", gap: 8 }}>
                          <button type="button" onClick={() => addShotOnSide(side)} style={{ ...btnBase, minHeight: 52, fontSize: 14 }}>
                            +1 skott mot målet på vår sida
                          </button>
                          <button type="button" onClick={() => removeShotOnSide(side)} style={{ ...btnBase, minHeight: 52, fontSize: 14 }}>
                            −1
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ fontSize: 13, color: theme.text.secondary }}>
                    Skott {TEAM_NAMES.home} {stats.homeShots} · {TEAM_NAMES.away} {stats.awayShots}
                    {" · "}
                    {state.period} {stats.shotsByPeriod[state.period].home}–{stats.shotsByPeriod[state.period].away}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => requestTimeout("home")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14, opacity: timeoutsUsed.home > 0 && toConfirm !== "home" ? 0.6 : 1 }}
                  >
                    {timeoutLabel("home")}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestTimeout("away")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14, opacity: timeoutsUsed.away > 0 && toConfirm !== "away" ? 0.6 : 1 }}
                  >
                    {timeoutLabel("away")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMvTeam("home")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14 }}
                  >
                    MV-byte Hemma (nu {goalieLabel(state.homeGoalie)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMvTeam("away")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14 }}
                  >
                    MV-byte Borta (nu {goalieLabel(state.awayGoalie)})
                  </button>
                </div>

                <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ fontSize: 13, color: theme.text.secondary }}>
                    {state.events.length > 0
                      ? "Senaste: " + eventLabel(state.events[0])
                      : "Inga händelser ännu — tryck START och prova ett mål eller en utvisning."}
                  </div>
                  {clockCorrectionBlocked && (
                    <div style={{ fontSize: 13, color: theme.text.warning }}>{clockCorrectionHint}</div>
                  )}
                  <button
                    type="button"
                    disabled={state.events.length === 0 || clockCorrectionBlocked}
                    onClick={undoLastEvent}
                    style={{
                      ...btnBase,
                      minHeight: 52,
                      opacity: state.events.length === 0 || clockCorrectionBlocked ? 0.45 : 1,
                      color: theme.text.danger,
                      borderColor: theme.border.default,
                    }}
                  >
                    Ångra senaste händelsen
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        )}
    </>
  );
}
