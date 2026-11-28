import type { Prisma } from "@prisma/client";

type LineupAppearance = { personId: number; teamId: number | null; role: string };
type LineupMatch = {
  matchId: number;
  seasonId: number;
  leagueId: number;
  date: string | null;
  teamIds: number[];
  appearances: readonly LineupAppearance[];
  personIds?: number[];
};

const lineupRoles = ["Starter", "Substitute"];

export function shirtNumberOrder(number: string | undefined): number {
  const value = number?.trim();
  return value && /^\d+$/.test(value) ? Number(value) : Infinity;
}

export function getDuplicateLineupShirts(players: { teamId: number | null; personId: number; number?: string }[]): Set<string> {
  const firstByTeamNumber = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const player of players) {
    const number = shirtNumberOrder(player.number);
    if (player.teamId === null || !Number.isFinite(number)) continue;
    const playerKey = `${player.teamId}-${player.personId}`;
    const numberKey = `${player.teamId}-${number}`;
    const first = firstByTeamNumber.get(numberKey);
    if (first === undefined) firstByTeamNumber.set(numberKey, playerKey);
    else if (first !== playerKey) {
      duplicates.add(first);
      duplicates.add(playerKey);
    }
  }
  return duplicates;
}

export function getMatchShirtNumbers(
  appearances: LineupAppearance[],
  shirts: { personId: number; number: string | null }[],
  editionNumbers: Record<string, string>,
): Record<number, string> {
  const numbers: Record<number, string> = Object.fromEntries(shirts.map(shirt => [shirt.personId, shirt.number ?? ""]));
  for (const appearance of appearances) {
    if (appearance.teamId == null || !lineupRoles.includes(appearance.role)) continue;
    if (Object.hasOwn(numbers, appearance.personId)) continue;
    const inherited = editionNumbers[`${appearance.teamId}-${appearance.personId}`];
    if (inherited !== undefined) numbers[appearance.personId] = inherited;
  }
  return numbers;
}

export async function getLineupShirtNumbers(
  db: Pick<Prisma.TransactionClient, "matchShirtNumber">,
  { matchId, seasonId, leagueId, date, teamIds, appearances, personIds }: LineupMatch,
): Promise<Record<string, string>> {
  if (teamIds.length === 0 || personIds?.length === 0) return {};
  const playerAppearances = { teamId: { in: teamIds }, role: { in: lineupRoles } };
  const priorMatches = date ? [{ date: { lt: date } }, { date, id: { lt: matchId } }] : undefined;
  const shirts = await db.matchShirtNumber.findMany({
    where: {
      matchId: { not: matchId },
      ...(personIds ? { personId: { in: personIds } } : {}),
      match: {
        group: { season: { leagueId } },
        OR: [
          { group: { seasonId }, OR: priorMatches },
          { group: { seasonId: { not: seasonId } } },
        ],
        appearances: { some: playerAppearances },
      },
    },
    select: {
      matchId: true,
      personId: true,
      number: true,
      match: { select: {
        date: true,
        group: { select: { seasonId: true } },
        appearances: { where: playerAppearances, select: { personId: true, teamId: true } },
      } },
    },
    orderBy: [{ match: { date: { sort: "desc", nulls: "last" } } }, { matchId: "desc" }, { updatedAt: "desc" }, { id: "desc" }],
  });
  const savedPlayers = new Set(appearances.filter(appearance => lineupRoles.includes(appearance.role)).map(appearance => appearance.personId));
  const editionNumbers: Record<string, string> = {};
  const priorEditionNumbers: Record<string, string> = {};
  const otherEditionNumbers: Record<string, string> = {};
  for (const shirt of shirts) {
    if (!shirt.number?.trim()) continue;
    const sameEdition = shirt.match.group.seasonId === seasonId;
    if (!sameEdition && savedPlayers.has(shirt.personId)) continue;
    const sourceDate = shirt.match.date;
    const isPrior = sourceDate && date && (sourceDate < date || (sourceDate === date && shirt.matchId < matchId));
    const numbers = sameEdition ? editionNumbers : isPrior ? priorEditionNumbers : otherEditionNumbers;
    for (const appearance of shirt.match.appearances) {
      if (appearance.personId !== shirt.personId) continue;
      const key = `${appearance.teamId}-${shirt.personId}`;
      if (!(key in numbers)) numbers[key] = shirt.number;
    }
  }
  return { ...otherEditionNumbers, ...priorEditionNumbers, ...editionNumbers };
}
