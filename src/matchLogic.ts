export type TeamKey = "home" | "away";
export type PeriodKey = "P1" | "P2" | "P3" | "OT";
export type SideKey = "sekretariat" | "bortre";
export type RoleKey = "tidtagare" | "ovr" | "speaker" | "boxSekretariat" | "boxBortre";

export const SIDE_LABELS: Record<SideKey, string> = {
  sekretariat: "Sida vid sekretariatet",
  bortre: "Bortre sidan",
};

export const TEAM_NAMES: Record<TeamKey, string> = {
  home: "Hemmalaget",
  away: "Bortalaget",
};

export interface RoleInfo {
  id: RoleKey;
  title: string;
  body: string;
  inApp: string;
}

export const ROLES: RoleInfo[] = [
  {
    id: "tidtagare",
    title: "Tidtagare",
    body: "Tidtagaren sköter matchklockan, samma tid som hallens Westerstrand-tavla. Du startar och stoppar klockan vid tekning, mål, utvisning och periodslut. Du håller också koll på perioder och pauser.",
    inApp: "I appen styr du klockan, byter period och justerar tiden om tavlan och protokollet skiljer sig.",
  },
  {
    id: "ovr",
    title: "Statistik / OVR",
    body: "Statistikföraren skriver matchrapporten. Där ingår mål, assist, utvisningar, laguppställningar och skott på mål. Rapporten ska stämma med det som händer på isen.",
    inApp: "I appen registrerar du mål och utvisningar, sköter laguppställningen och ser loggen. Skotten kommer från båsen och räknas om till rätt lag.",
  },
  {
    id: "speaker",
    title: "Speaker",
    body: "Speakern berättar för publiken vad som händer: mål, utvisningar och pauser. Speakern sköter också ljudet i hallen, till exempel via Spotify, Bluetooth eller annan musikanläggning.",
    inApp: "I appen ser du senaste utropet, pågående utvisningar och den simulerade musikpanelen.",
  },
  {
    id: "boxSekretariat",
    title: "Utvisningsbåsansvarig · sekretariatet",
    body: "Du är en av två utvisningsbåsansvariga och sitter i båset på sidan vid sekretariatet. Du tar emot utvisade spelare i ditt bås och ser till att de kommer in och ut i rätt tid. Du räknar också varje skott mot målet på din sida av isen.",
    inApp: "I appen trycker du +1 skott mot målet på vår sida. Appen räknar om skottet till rätt lag utifrån vilken ände lagen försvarar i perioden.",
  },
  {
    id: "boxBortre",
    title: "Utvisningsbåsansvarig · bortre sidan",
    body: "Du är en av två utvisningsbåsansvariga och sitter i båset på bortre sidan, mittemot sekretariatet. Du tar emot utvisade spelare i ditt bås och ser till att de kommer in och ut i rätt tid. Du räknar också varje skott mot målet på din sida av isen.",
    inApp: "I appen trycker du +1 skott mot målet på vår sida. Appen räknar om skottet till rätt lag utifrån vilken ände lagen försvarar i perioden.",
  },
];

export function oppositeSide(side: SideKey): SideKey {
  return side === "sekretariat" ? "bortre" : "sekretariat";
}

export function otherTeam(team: TeamKey): TeamKey {
  return team === "home" ? "away" : "home";
}

export function periodOrder(numPeriods: 2 | 3): PeriodKey[] {
  return numPeriods === 3 ? ["P1", "P2", "P3", "OT"] : ["P1", "P2", "OT"];
}

/** Home team defends this side. Ends flip every period; OT counts as a new period unless overridden. */
export function homeDefendsSide(
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): SideKey {
  if (period === "OT" && otHomeDefends) return otHomeDefends;
  const idx = periodOrder(numPeriods).indexOf(period);
  const flipped = idx > 0 && idx % 2 === 1;
  return flipped ? oppositeSide(homeDefendsP1) : homeDefendsP1;
}

export function defendingTeam(
  side: SideKey,
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): TeamKey {
  return homeDefendsSide(period, homeDefendsP1, numPeriods, otHomeDefends) === side ? "home" : "away";
}

export function attackingTeam(
  side: SideKey,
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): TeamKey {
  return otherTeam(defendingTeam(side, period, homeDefendsP1, numPeriods, otHomeDefends));
}

export function sideForRole(role: RoleKey): SideKey | null {
  if (role === "boxSekretariat") return "sekretariat";
  if (role === "boxBortre") return "bortre";
  return null;
}
