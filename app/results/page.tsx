import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { BRANCHES, WEEKENDS, isAdmin } from "@/lib/weekends";

export const dynamic = "force-dynamic";

type Row = {
  voter_name: string;
  user_email: string;
  branch: string;
  party_size: number;
  party_names: string[];
  weekends: string[];
  favorite: string | null;
  comment: string | null;
  updated_at: string;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z\s'-]/g, "").replace(/\s+/g, " ").trim();

export default async function ResultsPage() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) redirect("/auth/sign-in");
  const admin = isAdmin(user.email);

  const rows = (await sql`
    SELECT voter_name, user_email, branch, party_size, party_names,
           ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(weekends) d) AS weekends,
           to_char(favorite, 'YYYY-MM-DD') AS favorite, comment,
           to_char(updated_at AT TIME ZONE 'America/Chicago', 'Mon DD, HH12:MI AM') AS updated_at
    FROM ballots ORDER BY updated_at DESC
  `) as Row[];

  const totalPeople = rows.reduce((n, r) => n + r.party_size, 0);
  const tallies = WEEKENDS.map((w) => {
    const yes = rows.filter((r) => r.weekends.includes(w.friday));
    const byBranch = Object.fromEntries(
      BRANCHES.map((b) => [b, yes.filter((r) => r.branch === b).reduce((n, r) => n + r.party_size, 0)]),
    );
    return {
      ...w,
      people: yes.reduce((n, r) => n + r.party_size, 0),
      ballots: yes.length,
      favorites: rows.filter((r) => r.favorite === w.friday).length,
      byBranch,
    };
  });
  const max = Math.max(1, ...tallies.map((t) => t.people));
  const best = Math.max(...tallies.map((t) => t.people));

  // People named on more than one ballot.
  const seen = new Map<string, { display: string; voters: string[] }>();
  for (const r of rows) {
    const names = new Set([...r.party_names, r.voter_name].map(norm).filter(Boolean));
    for (const n of names) {
      const entry = seen.get(n) ?? { display: n, voters: [] };
      entry.voters.push(`${r.voter_name} (${r.user_email})`);
      seen.set(n, entry);
    }
  }
  const dupes = [...seen.values()].filter((e) => e.voters.length > 1);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Weekend poll results</h1>
        <p className="mt-1 text-amber-950/80">
          {rows.length} {rows.length === 1 ? "vote" : "votes"} so far, covering {totalPeople}{" "}
          {totalPeople === 1 ? "person" : "people"}.
        </p>
      </div>

      <div className="rounded-lg border border-amber-900/15 bg-white p-5">
        <p className="mb-4 text-sm text-amber-950/70">
          Bars show how many people can make each weekend. ★ counts how many voters picked it as their favorite.
        </p>
        <ul className="space-y-3">
          {tallies.map((t) => (
            <li key={t.friday}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={t.people === best && best > 0 ? "font-semibold" : ""}>
                  {t.label}
                  {t.note && <span className="ml-2 text-xs text-amber-900/70">{t.note}</span>}
                </span>
                <span className="whitespace-nowrap tabular-nums">
                  {t.people} {t.people === 1 ? "person" : "people"}
                  {t.favorites > 0 && <span className="ml-2 text-amber-700">★ {t.favorites}</span>}
                </span>
              </div>
              <div className="mt-1 h-3 rounded bg-amber-100">
                <div
                  className={`h-3 rounded ${t.people === best && best > 0 ? "bg-amber-700" : "bg-amber-400"}`}
                  style={{ width: `${(t.people / max) * 100}%` }}
                />
              </div>
              {t.people > 0 && (
                <p className="mt-1 text-xs text-amber-950/60">
                  {BRANCHES.filter((b) => t.byBranch[b] > 0)
                    .map((b) => `${b}: ${t.byBranch[b]}`)
                    .join(" · ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>

      {admin && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Organizer view</h2>
          <div className="rounded-lg border border-red-900/20 bg-red-50 p-5">
            <h3 className="font-semibold">Names on more than one vote ({dupes.length})</h3>
            {dupes.length === 0 ? (
              <p className="text-sm">None so far.</p>
            ) : (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {dupes.map((d) => (
                  <li key={d.display}>
                    <strong className="capitalize">{d.display}</strong> is named by {d.voters.join(" and ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="overflow-x-auto rounded-lg border border-amber-900/15 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-amber-50">
                <tr>
                  <th className="p-2">Voter</th>
                  <th className="p-2">Branch</th>
                  <th className="p-2">People</th>
                  <th className="p-2">Weekends</th>
                  <th className="p-2">Note</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.user_email} className="border-t border-amber-900/10 align-top">
                    <td className="p-2">
                      {r.voter_name}
                      <div className="text-xs text-amber-950/60">{r.user_email}</div>
                      <div className="text-xs text-amber-950/60">{r.updated_at}</div>
                    </td>
                    <td className="p-2">{r.branch}</td>
                    <td className="p-2">
                      {r.party_size}
                      {r.party_names.length > 0 && (
                        <div className="text-xs text-amber-950/70">{r.party_names.join(", ")}</div>
                      )}
                    </td>
                    <td className="p-2 text-xs">
                      {r.weekends
                        .map((f) => {
                          const w = WEEKENDS.find((x) => x.friday === f);
                          return (w?.label ?? f) + (r.favorite === f ? " ★" : "");
                        })
                        .join("; ")}
                    </td>
                    <td className="p-2 text-xs">{r.comment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
