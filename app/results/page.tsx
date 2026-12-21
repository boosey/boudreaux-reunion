import { redirect } from "next/navigation";
import EditLink from "@/components/edit-link";
import { session, editToken } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { BRANCHES, FRIEND_BRANCH, WEEKENDS, weekendFor } from "@/lib/weekends";
import { CONNECTIONS, type Member } from "@/lib/family";

export const dynamic = "force-dynamic";

type Row = {
  voter_name: string;
  user_id: string;
  user_email: string;
  voter_phone: string | null;
  branch: string;
  connection: string | null;
  members: Member[];
  party_size: number;
  party_names: string[];
  weekends: string[];
  preferred: string[] | null;
  favorite: string | null;
  comment: string | null;
  updated_at: string;
};

// A top choice is worth 3 points per person, second 2, third 1.
const WEIGHTS = [3, 2, 1];
const ORDINALS = ["1st", "2nd", "3rd"];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z\s'-]/g, "").replace(/\s+/g, " ").trim();

/** Favorites, best first. Answers from before availability ranked every weekend they listed. */
function ranked(r: Row): string[] {
  if (r.preferred) return r.preferred.slice(0, 3);
  const all = r.favorite && r.weekends.includes(r.favorite) ? [r.favorite, ...r.weekends.filter((w) => w !== r.favorite)] : r.weekends;
  return all.slice(0, 3);
}

export default async function ResultsPage() {
  const user = await session();
  if (!user) redirect("/auth/sign-in");
  const admin = user.admin;

  const rows = (await sql`
    SELECT user_id, voter_name, user_email, voter_phone, branch, connection, members, party_size, party_names,
           ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(weekends) WITH ORDINALITY AS u(d, i) ORDER BY i) AS weekends,
           CASE WHEN preferred IS NULL THEN NULL ELSE
             ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(preferred) WITH ORDINALITY AS u(d, i) ORDER BY i) END AS preferred,
           to_char(favorite, 'YYYY-MM-DD') AS favorite, comment,
           to_char(updated_at AT TIME ZONE 'America/Chicago', 'Mon DD, HH12:MI AM') AS updated_at
    FROM ballots ORDER BY updated_at DESC
  `) as Row[];

  const links = admin ? await Promise.all(rows.map(r => editToken(r.user_id))) : [];
  const totalPeople = rows.reduce((n, r) => n + r.party_size, 0);
  const tallies = WEEKENDS.map((w) => {
    const ranks = [0, 0, 0];
    let points = 0;
    let people = 0;
    const byBranch: Record<string, number> = {};
    for (const r of rows) {
      if (!r.weekends.includes(w.friday)) continue;
      people += r.party_size;
      byBranch[r.branch] = (byBranch[r.branch] ?? 0) + r.party_size;
      const i = ranked(r).indexOf(w.friday);
      if (i < 0) continue;
      ranks[i]++;
      points += r.party_size * WEIGHTS[i];
    }
    return { ...w, ranks, points, people, byBranch };
  });
  // Most people able to come wins; favorites break ties.
  const order = [...tallies].sort((a, b) => b.people - a.people || b.points - a.points);
  const leaders = order.filter((t) => t.people > 0).slice(0, 3);
  const best = leaders[0];

  // People named on more than one response.
  const seen = new Map<string, { display: string; voters: string[] }>();
  for (const r of rows) {
    const names = new Set([...r.party_names, r.voter_name].map(norm).filter(Boolean));
    for (const n of names) {
      const entry = seen.get(n) ?? { display: n, voters: [] };
      entry.voters.push(!r.user_email ? r.voter_name : `${r.voter_name} (${r.user_email})`);
      seen.set(n, entry);
    }
  }
  const dupes = [...seen.values()].filter((e) => e.voters.length > 1);

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">Weekend poll</p>
        <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">Which weekend works best?</h1>
        <p className="text-[17px] text-body">
          {rows.length} {rows.length === 1 ? "response" : "responses"}, representing {totalPeople}{" "}
          {totalPeople === 1 ? "person" : "people"}.
        </p>
      </div>

      {!best && <a href="/vote" className="self-start rounded-full bg-ink px-6 py-3 text-white">Choose your weekends →</a>}
      {leaders.length > 0 && (
        <section aria-label="Leading weekends" className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
          {leaders.map((t, i) => (
            <div key={t.friday} className={`flex flex-col gap-1 rounded-[14px] px-5 py-4 ${i === 0 ? "bg-rust text-white" : "border border-peach-line bg-white"}`}>
              <span className={`text-xs font-semibold uppercase tracking-[0.08em] ${i === 0 ? "text-white/85" : "text-rust"}`}>
                {i === 0 ? "Leading" : i === 1 ? "Runner-up" : "Third"}
              </span>
              <span className="text-[17px] font-semibold">{t.label}</span>
              <span className={`text-sm ${i === 0 ? "text-white/85" : "text-muted"}`}>
                {t.people} of {totalPeople} can come · {t.points} favorite pts
              </span>
            </div>
          ))}
        </section>
      )}

      <div className="rounded-[18px] border border-line bg-white p-5 sm:p-8">
        <p className="mb-5 text-sm text-muted">
          Attendance comes first. Each bar counts everyone who can come, with favorites in dark green.
          Favorites break ties with 3 points per person for first place, 2 for second and 1 for third.
        </p>
        <ul className="flex flex-col gap-4">
          {tallies.map((t) => {
            const top = best?.friday === t.friday;
            const fav = rows.reduce((n, r) => n + (ranked(r).includes(t.friday) ? r.party_size : 0), 0);
            return (
              <li key={t.friday}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
                  <span className={top ? "font-semibold" : ""}>
                    {t.label}
                    {t.note && <span className="ml-2 text-xs text-moss">{t.note}</span>}
                  </span>
                  <span className="text-sm whitespace-nowrap text-muted tabular-nums">
                    {t.people} of {totalPeople} can come
                    {t.ranks.some(Boolean) &&
                      ` · ${t.ranks.map((n, i) => (n ? `${n}× ${ORDINALS[i]}` : "")).filter(Boolean).join(", ")}`}
                  </span>
                </div>
                <div className="relative mt-1.5 h-3 overflow-hidden rounded-full bg-sage">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-[#add4bc]" style={{ width: `${(t.people / Math.max(1, totalPeople)) * 100}%` }} />
                  <div className={`absolute inset-y-0 left-0 rounded-full ${top ? "bg-rust" : "bg-[#47876b]"}`} style={{ width: `${(fav / Math.max(1, totalPeople)) * 100}%` }} />
                </div>
                {t.people > 0 && (
                  <p className="mt-1 text-xs text-muted">
                    {BRANCHES.filter((b) => t.byBranch[b] > 0)
                      .map((b) => `${b === FRIEND_BRANCH ? "Friends" : b}: ${t.byBranch[b]}`)
                      .join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {admin && (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-medium">Organizer view</h2>
          <p>Only share each private edit link with the verified household. Anyone with it can read and change their response.</p>
          <div className="rounded-2xl border border-red-900/20 bg-red-50 p-5">
            <h3 className="font-semibold">Names on more than one response ({dupes.length})</h3>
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
          <div className="overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-peach">
                <tr>
                  <th className="p-3">Responder</th>
                  <th className="p-3">Branch</th>
                  <th className="p-3">Responding for</th>
                  <th className="p-3">Favorites</th>
                  <th className="p-3">Can make</th>
                  <th className="p-3">Note</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => (
                  <tr key={r.user_id} className="border-t border-line align-top">
                    <td className="p-3">
                      {r.voter_name}
                      <div className="text-xs text-muted">{r.user_email}</div>
                      {r.voter_phone && <div className="text-xs text-muted">{r.voter_phone}</div>}
                      <div className="text-xs text-muted">{r.updated_at}</div>
                      <EditLink token={links[index]} />
                    </td>
                    <td className="p-3">
                      {r.branch === FRIEND_BRANCH ? "Friend" : r.branch}
                      {r.connection && (
                        <div className="text-xs text-muted">{CONNECTIONS.find((c) => c.value === r.connection)?.label}</div>
                      )}
                    </td>
                    <td className="p-3">
                      {r.members?.length ? (
                        <ul className="space-y-1">
                          {r.members.map((m, i) => (
                            <li key={i}>
                              {m.name}
                              {m.relation && <span className="text-muted"> · {m.relation}</span>}
                              {(m.email || m.phone) && (
                                <div className="text-xs text-muted">{[m.email, m.phone].filter(Boolean).join(" · ")}</div>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : r.party_names.length ? (
                        <span className="text-xs">{r.party_names.join(", ")}</span>
                      ) : (
                        <span className="text-xs text-muted">Just themselves</span>
                      )}
                    </td>
                    <td className="p-3 text-xs">
                      <ol className="space-y-0.5">
                        {ranked(r).map((f, i) => (
                          <li key={f}>
                            {ORDINALS[i]}: {weekendFor(f)?.label ?? f}
                          </li>
                        ))}
                      </ol>
                    </td>
                    <td className="p-3 text-xs">
                      <ul className="space-y-0.5">
                        {r.weekends.map((f) => (
                          <li key={f}>{weekendFor(f)?.label ?? f}</li>
                        ))}
                      </ul>
                    </td>
                    <td className="p-3 text-xs">{r.comment}</td>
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
