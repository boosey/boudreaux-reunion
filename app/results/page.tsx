import { redirect } from "next/navigation";
import Link from "next/link";
import { session } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { BRANCHES, FRIEND_BRANCH, WEEKENDS } from "@/lib/weekends";
import { countOnce } from "@/lib/count-once";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  voter: string;
  updated: string;
  coming: string[] | null;
  branch: string;
  party_size: number;
  weekends: string[];
  preferred: string[] | null;
  favorite: string | null;
};

// A top choice is worth 3 points per person, second 2, third 1.
const WEIGHTS = [3, 2, 1];
const ORDINALS = ["1st", "2nd", "3rd"];

/** Favorites, best first. Answers from before availability ranked every weekend they listed. */
function ranked(r: Row): string[] {
  if (r.preferred) return r.preferred.slice(0, 3);
  const all =
    r.favorite && r.weekends.includes(r.favorite)
      ? [r.favorite, ...r.weekends.filter((w) => w !== r.favorite)]
      : r.weekends;
  return all.slice(0, 3);
}

export default async function ResultsPage() {
  const user = await session();
  if (!user) redirect("/auth/sign-in");
  const admin = user.admin;

  const rows = (await sql`
    SELECT user_id AS id, voter_name AS voter, to_char(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') AS updated,
           CASE WHEN jsonb_typeof(household) = 'array' THEN
             COALESCE((SELECT array_agg(p->>'name') FROM jsonb_array_elements(household) p WHERE (p->>'attending')::boolean), '{}')
           END AS coming,
           branch,party_size,
           ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(weekends) WITH ORDINALITY AS u(d, i) ORDER BY i) AS weekends,
           CASE WHEN preferred IS NULL THEN NULL ELSE
             ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(preferred) WITH ORDINALITY AS u(d, i) ORDER BY i) END AS preferred,
           to_char(favorite, 'YYYY-MM-DD') AS favorite
    FROM ballots ORDER BY updated_at DESC
  `) as Row[];

  // Names only: no emails, phones, birth dates or links leave the database for this list.
  const respondents = (await sql`
    SELECT voter_name AS name, branch,
           COALESCE(
             (SELECT array_agg(p->>'name' ORDER BY i)
                FROM jsonb_array_elements(CASE WHEN jsonb_typeof(household) = 'array' THEN household ELSE '[]'::jsonb END)
                     WITH ORDINALITY AS e(p, i)
               WHERE (p->>'attending')::boolean),
             party_names
           ) AS coming
    FROM ballots ORDER BY lower(voter_name)
  `) as { name: string; branch: string; coming: string[] }[];

  // Someone in two responses counts once, from the newest one.
  const { counted, overlaps } = countOnce(rows);
  for (const r of rows) r.party_size = counted.get(r.id) ?? 0;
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
  const order = [...tallies].sort(
    (a, b) => b.people - a.people || b.points - a.points,
  );
  const leaders = order.filter((t) => t.people > 0).slice(0, 3);
  const best = leaders[0];

  return (
    <div className="flex flex-col gap-10">
      {admin && (
        <Link href="/organizer" className="primary self-start">
          Open organizer dashboard →
        </Link>
      )}
      <div className="flex flex-col gap-3">
        <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">
          Weekend poll
        </p>
        <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">
          Which weekend works best?
        </h1>
        <p className="text-[17px] text-body">
          {rows.length} {rows.length === 1 ? "response" : "responses"}, with{" "}
          {totalPeople} attending.
        </p>
      </div>

      {overlaps.length > 0 && (
        <section aria-label="People in more than one response" className="notice block rounded-[14px] border border-peach-line bg-white px-5 py-4 text-[15px]">
          <p className="font-semibold">Some people are in more than one response</p>
          <p className="mt-1 text-sm text-muted">They&apos;re counted once, using the weekends from the newest response that includes them.</p>
          <ul className="mt-2 grid gap-1 text-sm">
            {overlaps.map((o) => (
              <li key={o.name}>
                <span className="font-semibold">{o.name}</span>: in responses from {o.voters.join(" and ")}; counted with {o.used}&apos;s
              </li>
            ))}
          </ul>
        </section>
      )}

      {!best && (
        <a
          href="/vote"
          className="self-start rounded-full bg-ink px-6 py-3 text-white"
        >
          Choose your weekends →
        </a>
      )}
      {leaders.length > 0 && (
        <section
          aria-label="Leading weekends"
          className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]"
        >
          {leaders.map((t, i) => (
            <div
              key={t.friday}
              className={`flex flex-col gap-1 rounded-[14px] px-5 py-4 ${i === 0 ? "bg-rust text-white" : "border border-peach-line bg-white"}`}
            >
              <span
                className={`text-xs font-semibold uppercase tracking-[0.08em] ${i === 0 ? "text-white/85" : "text-rust"}`}
              >
                {i === 0 ? "Leading" : i === 1 ? "Runner-up" : "Third"}
              </span>
              <span className="text-[17px] font-semibold">{t.label}</span>
              <span
                className={`text-sm ${i === 0 ? "text-white/85" : "text-muted"}`}
              >
                {t.people} of {totalPeople} can come · {t.points} favorite pts
              </span>
            </div>
          ))}
        </section>
      )}

      <div className="rounded-[18px] border border-line bg-white p-5 sm:p-8">
        <p className="mb-5 text-sm text-muted">
          Attendance comes first. Each bar counts everyone who can come, with
          favorites in dark green. Favorites break ties with 3 points per person
          for first place, 2 for second and 1 for third.
        </p>
        <ul className="flex flex-col gap-4">
          {tallies.map((t) => {
            const top = best?.friday === t.friday;
            const fav = rows.reduce(
              (n, r) => n + (ranked(r).includes(t.friday) ? r.party_size : 0),
              0,
            );
            return (
              <li key={t.friday}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
                  <span className={top ? "font-semibold" : ""}>
                    {t.label}
                    {t.note && (
                      <span className="ml-2 text-xs text-moss">{t.note}</span>
                    )}
                  </span>
                  <span className="text-sm whitespace-nowrap text-muted tabular-nums">
                    {t.people} of {totalPeople} can come
                    {t.ranks.some(Boolean) &&
                      ` · ${t.ranks
                        .map((n, i) => (n ? `${n}× ${ORDINALS[i]}` : ""))
                        .filter(Boolean)
                        .join(", ")}`}
                  </span>
                </div>
                <div className="relative mt-1.5 h-3 overflow-hidden rounded-full bg-sage">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[#add4bc]"
                    style={{
                      width: `${(t.people / Math.max(1, totalPeople)) * 100}%`,
                    }}
                  />
                  <div
                    className={`absolute inset-y-0 left-0 rounded-full ${top ? "bg-rust" : "bg-[#47876b]"}`}
                    style={{
                      width: `${(fav / Math.max(1, totalPeople)) * 100}%`,
                    }}
                  />
                </div>
                {t.people > 0 && (
                  <p className="mt-1 text-xs text-muted">
                    {[...BRANCHES, "Not sure yet"]
                      .filter((b) => t.byBranch[b] > 0)
                      .map(
                        (b) =>
                          `${b === FRIEND_BRANCH ? "Extended family or friends" : b}: ${t.byBranch[b]}`,
                      )
                      .join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {respondents.length > 0 && (
        <section aria-labelledby="who-responded" className="flex flex-col gap-4">
          <h2 id="who-responded" className="font-display text-[28px] leading-tight font-medium">
            Who has responded
          </h2>
          <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
            {respondents.map((r, i) => (
              <li key={i} className="rounded-[14px] border border-line bg-white px-5 py-4">
                <p className="font-semibold">{r.name}</p>
                <p className="text-xs text-muted">
                  {r.branch === FRIEND_BRANCH ? "Extended family or friend" : `${r.branch}'s branch`}
                </p>
                <p className="mt-2 text-sm text-body">
                  {r.coming.length ? (
                    <>
                      <span className="font-semibold">Responding for {r.coming.length}:</span> {r.coming.join(", ")}
                    </>
                  ) : (
                    "Not responding for anyone yet"
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
