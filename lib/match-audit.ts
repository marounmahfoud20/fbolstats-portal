type TeamReference = { name: string } | null;
type MatchResult = {
  ftA: string | null;
  ftB: string | null;
  etA: string | null;
  etB: string | null;
  pkA: string | null;
  pkB: string | null;
};

type MatchAuditInput = {
  teamA: string;
  teamB: string;
  meta: MatchResult | null;
  appearances: { personId: number; role: string; team: TeamReference }[];
  events: { eventType: string; team: TeamReference }[];
};

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const score = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed && /^\d+$/.test(trimmed) && Number.isSafeInteger(Number(trimmed)) ? Number(trimmed) : null;
};

function teamChecks() {
  return { starters: new Set<number>(), substitutes: new Set<number>(), goals: 0, goalkeeper: false, captain: false };
}

export function summarizeMatchAudit({ teamA, teamB, meta, appearances, events }: MatchAuditInput) {
  const names = [normalize(teamA), normalize(teamB)] as const;
  const teams = [teamChecks(), teamChecks()] as const;
  const side = (team: TeamReference) => {
    const name = team ? normalize(team.name) : "";
    if (!name) return null;
    if (name === names[0]) return 0;
    if (name === names[1]) return 1;
    return null;
  };
  const referees = { main: false, assistant1: false, assistant2: false, fourth: false };

  for (const appearance of appearances) {
    const role = normalize(appearance.role);
    if (role === "main referee" || role === "referee") referees.main = true;
    if (role === "assistant 1") referees.assistant1 = true;
    if (role === "assistant 2") referees.assistant2 = true;
    if (role === "4th official") referees.fourth = true;

    const index = side(appearance.team);
    if (index === null) continue;
    const team = teams[index];
    if (role === "starter") team.starters.add(appearance.personId);
    if (role === "substitute") team.substitutes.add(appearance.personId);
    if (role === "goalkeeper") team.goalkeeper = true;
    if (role === "captain") team.captain = true;
  }

  for (const event of events) {
    const index = side(event.team);
    if (index === null) continue;
    if (event.eventType === "goal" || event.eventType === "penalty_goal") teams[index].goals++;
    if (event.eventType === "own_goal") teams[index === 0 ? 1 : 0].goals++;
  }

  const fullTime = [score(meta?.ftA), score(meta?.ftB)] as const;
  const [etA, etB] = [score(meta?.etA), score(meta?.etB)];
  const [pkA, pkB] = [score(meta?.pkA), score(meta?.pkB)];
  const extraTime = etA !== null && etB !== null && fullTime[0] !== null && fullTime[1] !== null &&
    etA >= fullTime[0] && etB >= fullTime[1] ? [etA, etB] as const : null;
  const penalties = pkA !== null && pkB !== null ? [pkA, pkB] as const : null;
  const goalScore = extraTime ?? fullTime;

  function summarizeSide(index: 0 | 1) {
    const { starters, substitutes, goals, goalkeeper, captain } = teams[index];
    const expected = goalScore[index];
    return {
      starters: starters.size, substitutes: substitutes.size, goals, goalkeeper, captain,
      goalMismatch: /^lebanon(?:\s|$)/.test(names[index]) && expected !== null && goals !== expected ? expected : null,
    };
  }

  return { fullTime, extraTime, penalties, home: summarizeSide(0), away: summarizeSide(1), referees };
}
