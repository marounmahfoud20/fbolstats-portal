import type { ReactNode } from "react";
import Link from "next/link";
import { retryDatabaseRead } from "@/lib/database-read";
import { summarizeMatchAudit } from "@/lib/match-audit";
import prisma from "@/lib/prisma";

export const metadata = { title: "Match Errors" };

const pageSize = 50;
const columns = [
  "Match", "Result", "Starters", "Substitutes", "Goals logged", "Goalkeeper", "Captain",
  "Main referee", "Assistant referee 1", "Assistant referee 2", "Fourth official", "Spectators", "Note",
];

function Pair({ home, away }: { home: ReactNode; away: ReactNode }) {
  return <span className="inline-flex items-center gap-1 whitespace-nowrap">{home}<span className="text-slate-400">/</span>{away}</span>;
}

function Check({ set }: { set: boolean }) {
  return <span className={set ? "font-medium text-emerald-700" : "text-slate-500"}>{set ? "Set" : "Missing"}</span>;
}

function GoalCount({ logged, mismatch }: { logged: number; mismatch: number | null }) {
  return mismatch === null ? logged : (
    <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-800" title={`Lebanon score shows ${mismatch}`}>
      {logged}<span className="sr-only"> logged, Lebanon score shows {mismatch}</span>
    </span>
  );
}

export default async function MatchErrorsPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page: rawPage } = await searchParams;
  const requested = typeof rawPage === "string" ? Number(rawPage) : 1;
  const total = await retryDatabaseRead(() => prisma.match.count());
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Number.isSafeInteger(requested) ? Math.min(Math.max(1, requested), totalPages) : 1;
  const start = (page - 1) * pageSize;
  const matches = await retryDatabaseRead(() => prisma.match.findMany({
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { id: "desc" }],
    skip: start,
    take: pageSize,
    select: {
      id: true, date: true, teamA: true, teamB: true, status: true, note: true,
      group: { select: { season: { select: { name: true, league: { select: { competitionName: true } } } } } },
      meta: { select: { ftA: true, ftB: true, etA: true, etB: true, pkA: true, pkB: true, spectators: true } },
      appearances: { select: { personId: true, role: true, team: { select: { name: true } } } },
      events: {
        where: { eventType: { in: ["goal", "penalty_goal", "own_goal"] } },
        select: { eventType: true, team: { select: { name: true } } },
      },
    },
  }));

  return (
    <section className="min-w-0 text-[#040f4f]">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Match Errors</h1>
          <p className="mt-1 text-xs text-slate-600">
            Team checks are shown home / away. Red numbers mark a mismatch with the Lebanon score.
          </p>
        </div>
        <p className="text-xs tabular-nums text-slate-600">
          {total ? `${start + 1}–${start + matches.length} of ${total} matches` : "0 matches"}
        </p>
      </header>

      <div role="region" aria-label="Match audit log" tabIndex={0} className="overflow-x-auto rounded-md border border-slate-300 bg-white">
        <table className="w-full min-w-[1150px] text-left text-xs">
          <thead className="border-b border-slate-300 bg-slate-100">
            <tr>{columns.map((label, index) => (
              <th key={label} scope="col" className={`px-2 py-2 font-semibold ${index === 0 || index === columns.length - 1 ? "text-left" : "text-center"}`}>{label}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!matches.length && <tr><td colSpan={columns.length} className="p-5 text-center text-slate-600">No matches recorded.</td></tr>}
            {matches.map(match => {
              const { home, away, fullTime, extraTime, penalties, referees } = summarizeMatchAudit(match);
              const { name, league } = match.group.season;
              return (
                <tr key={match.id} className="align-top odd:bg-white even:bg-slate-50">
                  <th scope="row" className="min-w-48 px-2 py-2 font-normal">
                    <Link href={`/admin/matches/${match.id}`} className="font-semibold text-blue-800 hover:underline">{match.teamA} vs {match.teamB}</Link>
                    <div className="mt-0.5 text-slate-600">{match.date ? <time dateTime={match.date}>{match.date}</time> : "Date unknown"} · #{match.id}</div>
                    <div className="mt-0.5 text-slate-600">{league.competitionName} · {name}</div>
                  </th>
                  <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums">
                    {fullTime.every(value => value === null) ? (
                      <span className="text-slate-600">{match.status === "Played" ? "Score missing" : match.status}</span>
                    ) : <span className="font-semibold">{fullTime[0] ?? "—"}–{fullTime[1] ?? "—"}</span>}
                    {extraTime && <div className="text-slate-600">{extraTime.join("–")} AET</div>}
                    {penalties && <div className="text-slate-600">{penalties.join("–")} pens</div>}
                  </td>
                  <td className="px-2 py-2 text-center tabular-nums"><Pair home={home.starters} away={away.starters} /></td>
                  <td className="px-2 py-2 text-center tabular-nums"><Pair home={home.substitutes} away={away.substitutes} /></td>
                  <td className="px-2 py-2 text-center tabular-nums">
                    <Pair home={<GoalCount logged={home.goals} mismatch={home.goalMismatch} />} away={<GoalCount logged={away.goals} mismatch={away.goalMismatch} />} />
                  </td>
                  <td className="px-2 py-2 text-center"><Pair home={<Check set={home.goalkeeper} />} away={<Check set={away.goalkeeper} />} /></td>
                  <td className="px-2 py-2 text-center"><Pair home={<Check set={home.captain} />} away={<Check set={away.captain} />} /></td>
                  <td className="px-2 py-2 text-center"><Check set={referees.main} /></td>
                  <td className="px-2 py-2 text-center"><Check set={referees.assistant1} /></td>
                  <td className="px-2 py-2 text-center"><Check set={referees.assistant2} /></td>
                  <td className="px-2 py-2 text-center"><Check set={referees.fourth} /></td>
                  <td className="px-2 py-2 text-center tabular-nums">{match.meta?.spectators?.trim() || "—"}</td>
                  <td className="min-w-36 max-w-64 px-2 py-2 whitespace-pre-wrap break-words">{match.note?.trim() || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <nav aria-label="Match audit pages" className="mt-4 flex items-center gap-4 text-xs">
          {page > 1 && <Link href={`/admin/errors?page=${page - 1}`} className="font-semibold text-blue-800 hover:underline">Previous</Link>}
          <span className="text-slate-600">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/admin/errors?page=${page + 1}`} className="font-semibold text-blue-800 hover:underline">Next</Link>}
        </nav>
      )}
    </section>
  );
}
