import { useEffect, useMemo, useRef, useState } from "react";
import { deriveAnnouncements } from "../domain/announcements";
import { OFFENCE_LABELS_SV, type OffenceCode } from "../domain/codes";
import type { PilotEvent } from "../domain/events";
import type { PilotRole } from "../domain/roles";
import { DEFAULT_SERIES_RULES } from "../domain/seriesRules";
import { uuidv7 } from "../uuidv7";
import { containsContactDetail } from "./contactGuard";
import {
  createDemoMatch,
  HubSyncClient,
  interpolateClock,
  listDemoMatches,
  openSession,
  type HubClockState,
  type HubSnapshot,
} from "./hubSync";
import { RULES_UNVERIFIED_NOTICE } from "./rulesNotice";

const TEST_ROLES: Array<{ id: PilotRole; title: string }> = [
  { id: "ovr", title: "Sekreterare" },
  { id: "tidtagare", title: "Tidtagare" },
  { id: "speaker", title: "Speaker" },
  { id: "boxSekretariat", title: "Utvisningsbås hemma" },
  { id: "boxBortre", title: "Utvisningsbås borta" },
];

function deviceId(): string {
  const key = "ovr-hub-device";
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const created = "dev-" + uuidv7();
  localStorage.setItem(key, created);
  return created;
}

function formatClock(total: number): string {
  const safe = Math.max(0, total);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

export function HubTestApp() {
  const [role, setRole] = useState<PilotRole | null>(null);
  const [matchId, setMatchId] = useState("");
  const [matches, setMatches] = useState<Array<{ matchId: string; homeName: string; awayName: string }>>([]);
  const [homeName, setHomeName] = useState("Hemmalaget");
  const [awayName, setAwayName] = useState("Bortalaget");
  const [clockInput, setClockInput] = useState<"simulated" | "manual">("simulated");
  const [snapshot, setSnapshot] = useState<HubSnapshot | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const clientRef = useRef<HubSyncClient | null>(null);
  const seqRef = useRef(1);
  const snapshotRef = useRef<HubSnapshot | null>(null);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    void listDemoMatches().then(setMatches).catch(() => setMatches([]));
  }, [matchId]);

  useEffect(() => {
    return () => clientRef.current?.disconnect();
  }, []);

  const clock = snapshot
    ? interpolateClock(snapshot.clock, snapshot.clockReceivedAt, nowMs || snapshot.clockReceivedAt)
    : null;
  const events = snapshot?.events ?? [];

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    if (!snapshot?.clock.clockRunning) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [snapshot?.clock.clockRunning, snapshot?.clockReceivedAt]);
  const announcements = useMemo(() => {
    if (!snapshot) return [];
    return deriveAnnouncements(snapshot.events, DEFAULT_SERIES_RULES, {
      homeName: snapshot.clock.homeName,
      awayName: snapshot.clock.awayName,
      clockInput: snapshot.clock.clockInput,
    }).unread;
  }, [snapshot]);

  async function join(nextMatchId: string, nextRole: PilotRole): Promise<void> {
    setError("");
    const session = await openSession(nextMatchId, nextRole, deviceId());
    clientRef.current?.disconnect();
    const client = new HubSyncClient({
      matchId: nextMatchId,
      token: session.token,
      role: nextRole,
      pseudonym: session.pseudonym,
      onChange: (next) => {
        setSnapshot(next);
        setNowMs(Date.now());
        setConnected(true);
      },
    });
    clientRef.current = client;
    client.connect();
    setMatchId(nextMatchId);
    setRole(nextRole);
  }

  function baseEvent(type: PilotEvent["type"]): PilotEvent {
    if (!role || !snapshot) throw new Error("Ingen session");
    const event: PilotEvent = {
      id: uuidv7(),
      matchId,
      schemaversion: 3,
      deviceId: deviceId(),
      deviceSeq: seqRef.current++,
      actorRole: role,
      actorPseudonym: snapshot.pseudonym,
      recordedAt: new Date().toISOString(),
      type,
    };
    return event;
  }

  async function send(event: PilotEvent): Promise<void> {
    setError("");
    try {
      await clientRef.current?.send(event);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte skicka");
    }
  }

  useEffect(() => {
    if (role !== "tidtagare" || !clock?.clockRunning) return;
    const timer = window.setInterval(() => {
      const current = snapshotRef.current;
      if (!current?.clock.clockRunning || !role) return;
      const shown = interpolateClock(current.clock, current.clockReceivedAt, Date.now());
      const event: PilotEvent = {
        id: uuidv7(),
        matchId,
        schemaversion: 3,
        deviceId: deviceId(),
        deviceSeq: seqRef.current++,
        actorRole: role,
        actorPseudonym: current.pseudonym,
        recordedAt: new Date().toISOString(),
        type: "clock",
        clockKind: "tick",
        clockSource: shown.clockInput === "manual" ? "manuell" : "simulerad",
        remainingSec: shown.remainingSec,
        period: shown.period as PilotEvent["period"],
      };
      void clientRef.current?.send(event);
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [clock?.clockRunning, matchId, role]);

  const stopped = clock ? !clock.clockRunning && (clock.mode === "KLOCKAN_STOPPAD" || clock.mode === "PERIODPAUS") : false;
  const canReserveClock = role === "ovr";

  return (
    <main style={{ fontFamily: "system-ui", maxWidth: 520, margin: "0 auto", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ padding: 10, border: "1px solid #b45309", borderRadius: 12, fontWeight: 700 }}>
        DEMOLÄGE · bara påhittade lag och spelare · live är spärrat
      </div>
      <p style={{ margin: 0, fontSize: 14 }}>{RULES_UNVERIFIED_NOTICE}</p>
      {error && <div role="alert">{error}</div>}

      {!role && (
        <section>
          <h1>Välj roll</h1>
          <p>Ingen roll är förvald. Varje telefon väljer en roll.</p>
          {TEST_ROLES.map((item) => (
            <button key={item.id} type="button" onClick={() => setRole(item.id)} style={{ display: "block", width: "100%", minHeight: 48, marginBottom: 8 }}>
              Jag är {item.title}
            </button>
          ))}
        </section>
      )}

      {role && !snapshot && (
        <section>
          <h1>{TEST_ROLES.find((item) => item.id === role)?.title}</h1>
          {role === "ovr" && (
            <form
              onSubmit={(submitEvent) => {
                submitEvent.preventDefault();
                if (containsContactDetail(homeName) || containsContactDetail(awayName)) {
                  setError("E-post och telefonnummer tas inte emot.");
                  return;
                }
                const id = "demo-" + uuidv7().slice(0, 8);
                void createDemoMatch({ matchId: id, homeName, awayName, clockInput })
                  .then(() => join(id, "ovr"))
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : "Kunde inte skapa match"));
              }}
            >
              <label>
                Hemmalag
                <input value={homeName} onChange={(change) => setHomeName(change.target.value)} />
              </label>
              <label>
                Bortalag
                <input value={awayName} onChange={(change) => setAwayName(change.target.value)} />
              </label>
              <label>
                <input type="checkbox" checked={clockInput === "manual"} onChange={(change) => setClockInput(change.target.checked ? "manual" : "simulated")} />
                Manuellt klockläge
              </label>
              <button type="submit">Skapa demomatch</button>
            </form>
          )}
          <h2>Anslut till match</h2>
          {matches.map((match) => (
            <button key={match.matchId} type="button" onClick={() => void join(match.matchId, role)} style={{ display: "block", width: "100%", minHeight: 44, marginBottom: 8 }}>
              {match.homeName} – {match.awayName}
            </button>
          ))}
          <button type="button" onClick={() => setRole(null)}>Byt roll</button>
        </section>
      )}

      {role && snapshot && clock && (
        <section>
          <div>{connected ? "Ansluten" : "Återansluter"} · {clock.homeName} – {clock.awayName}</div>
          <div style={{ fontSize: 48, fontVariantNumeric: "tabular-nums" }}>{formatClock(clock.remainingSec)}</div>
          <div>
            {clock.period} · {clock.clockRunning ? "Klockan går" : "Klockan står"} · {clock.score.home}–{clock.score.away} · {clock.mode}
          </div>

          {role === "ovr" && clock.mode === "FORBEREDELSE" && (
            <button type="button" onClick={() => void send(baseEvent("match_ready"))}>Klar för start</button>
          )}

          {(role === "tidtagare" || canReserveClock) && (
            <div>
              <button
                type="button"
                onClick={() => {
                  const event = baseEvent("clock");
                  event.clockKind = "start";
                  event.clockSource = clock.clockInput === "manual" ? "manuell" : "simulerad";
                  event.remainingSec = clock.remainingSec;
                  event.period = clock.period as PilotEvent["period"];
                  if (role === "ovr") event.reserve = true;
                  void send(event);
                }}
              >
                Starta klockan{role === "ovr" ? " (reserv)" : ""}
              </button>
              <button
                type="button"
                onClick={() => {
                  const event = baseEvent("clock");
                  event.clockKind = "stop";
                  event.clockSource = clock.clockInput === "manual" ? "manuell" : "simulerad";
                  event.remainingSec = clock.remainingSec;
                  event.period = clock.period as PilotEvent["period"];
                  if (role === "ovr") event.reserve = true;
                  void send(event);
                }}
              >
                Stoppa klockan{role === "ovr" ? " (reserv)" : ""}
              </button>
            </div>
          )}

          {role === "tidtagare" && (
            <button
              type="button"
              onClick={() => {
                const event = baseEvent("clock");
                event.clockKind = "adjust";
                event.remainingSec = 65;
                event.period = clock.period as PilotEvent["period"];
                void send(event);
              }}
            >
              Ställ klockan på 01:05
            </button>
          )}

          {role === "ovr" && (
            <SecretaryActions clock={clock} stopped={stopped} send={send} baseEvent={baseEvent} />
          )}

          {(role === "boxSekretariat" || role === "boxBortre") && (
            <button
              type="button"
              onClick={() => {
                const event = baseEvent("shot");
                event.side = role === "boxSekretariat" ? "sekretariat" : "bortre";
                event.team = "home";
                event.period = clock.period as PilotEvent["period"];
                void send(event);
              }}
            >
              Registrera skott
            </button>
          )}

          {role === "tidtagare" && clock.clockInput === "manual" && (
            <div>
              <button type="button" onClick={() => void send({ ...baseEvent("announcement_trigger"), kind: "one_minute_left" })}>Pusha 1 minut kvar</button>
              <button type="button" onClick={() => void send({ ...baseEvent("announcement_trigger"), kind: "full_strength", team: "home" })}>Pusha fulltaligt</button>
              <button type="button" onClick={() => void send({ ...baseEvent("announcement_trigger"), kind: "pp_goal", team: "home" })}>Pusha mål i övertal</button>
            </div>
          )}

          {role === "speaker" && (
            <div>
              <h2>Speakerkö</h2>
              {announcements.length === 0 && <p>Inga olästa utrop.</p>}
              {announcements.map((item) => (
                <div key={item.announcementKey} style={{ padding: 8, borderBottom: "1px solid #ddd" }}>
                  <div>{item.text}</div>
                  <button
                    type="button"
                    onClick={() => void send({ ...baseEvent("speaker_ack"), announcementKey: item.announcementKey })}
                  >
                    Uppläst
                  </button>
                </div>
              ))}
            </div>
          )}

          <h2>Händelselogg</h2>
          <ol>
            {events.map((event) => (
              <li key={event.id}>{event.hubSeq}. {event.type}{event.clockKind ? " " + event.clockKind : ""}</li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}

function SecretaryActions(props: {
  clock: HubClockState;
  stopped: boolean;
  send: (event: PilotEvent) => Promise<void>;
  baseEvent: (type: PilotEvent["type"]) => PilotEvent;
}) {
  const locked = !props.stopped;
  return (
    <div>
      {locked && <p>Mål, utvisning, målvaktsbyte och timeout kräver stoppad klocka.</p>}
      <button
        type="button"
        disabled={locked}
        onClick={() => {
          const event = props.baseEvent("goal");
          event.team = "home";
          event.playerNo = 11;
          event.period = props.clock.period as PilotEvent["period"];
          void props.send(event);
        }}
      >
        Mål Hemmalaget nr 11
      </button>
      <button
        type="button"
        disabled={locked}
        onClick={() => {
          const event = props.baseEvent("penalty");
          event.team = "away";
          event.playerNo = 10;
          event.minutes = 2;
          event.offenceCode = "HOOKING" satisfies OffenceCode;
          event.period = props.clock.period as PilotEvent["period"];
          void props.send(event);
        }}
      >
        Utvisning Bortalaget nr 10, {OFFENCE_LABELS_SV.HOOKING} (overifierad)
      </button>
      <button
        type="button"
        disabled={locked}
        onClick={() => {
          const event = props.baseEvent("goalie");
          event.team = "home";
          event.playerNo = 30;
          event.period = props.clock.period as PilotEvent["period"];
          void props.send(event);
        }}
      >
        Målvaktsbyte nr 30
      </button>
      <button
        type="button"
        disabled={locked}
        onClick={() => {
          const event = props.baseEvent("timeout");
          event.team = "home";
          event.period = props.clock.period as PilotEvent["period"];
          void props.send(event);
        }}
      >
        Timeout
      </button>
    </div>
  );
}
