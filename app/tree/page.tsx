import { describe, type Person } from "@/lib/household";
import Link from "next/link";
import { redirect } from "next/navigation";
import { session } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { FamilyChart } from "@/components/family-chart";
import { buildChart } from "@/lib/chart";
import type { Member } from "@/lib/family";
import { loadRecords } from "@/lib/tree-db";

export const dynamic = "force-dynamic";

type Row = {
  household: Person[] | null;
  user_id: string;
  voter_name: string;
  branch: string;
  connection: string | null;
  members: Member[];
  tree_person_id: number | null;
};

export default async function TreePage() {
  const user = await session();
  if (!user) redirect("/auth/sign-in");

  const rows = (await sql`
    SELECT household,user_id, voter_name, branch, connection, members, tree_person_id FROM ballots ORDER BY created_at
  `) as Row[];
  // The viewer's own response goes first so their entries win when names repeat.
  rows.sort(
    (a, b) => Number(b.user_id === user.id) - Number(a.user_id === user.id),
  );

  const chart = buildChart(
    await loadRecords(),
    rows.map((r) => ({
      household: r.household,
      voterName: r.voter_name,
      branch: r.branch,
      connection: r.connection,
      members: r.members ?? [],
      treePersonId: r.tree_person_id,
      mine: r.user_id === user.id,
    })),
  );
  const answered = rows.some((r) => r.user_id === user.id);

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">
            The family tree
          </p>
          <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">
            Alex &amp; Iola’s descendants
          </h1>
          <p className="max-w-[620px] text-[17px] leading-relaxed text-body">
            Every response fills in a branch. If someone&apos;s missing or in
            the wrong place, ask them to add themselves, or{" "}
            <Link href="/vote" className="font-semibold">
              {answered ? "update your own answers" : "add your family"}
            </Link>
            .
          </p>
          {user.admin && (
            <p className="text-[15px]">
              <Link href="/tree/import" className="font-semibold">
                Load the tree from Ancestry or FamilySearch
              </Link>
            </p>
          )}
        </div>
        <dl className="flex gap-8 rounded-2xl bg-sage px-6 py-4">
          <div>
            <dt className="text-sm text-muted">On the tree</dt>
            <dd className="font-display text-[32px] font-medium">
              {chart.count}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Responses</dt>
            <dd className="font-display text-[32px] font-medium">
              {rows.length}
            </dd>
          </div>
        </dl>
      </section>

      <div className="flex flex-col gap-4 rounded-[18px] border border-line bg-white p-4 sm:p-6">
        <FamilyChart chart={chart} />
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-body">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-4 w-7 rounded-md bg-ink" />
            You
          </span>
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 w-7 rounded-md border-2 border-rust bg-white"
            />
            In your response
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="size-4 rounded-full bg-moss" />
            Planning to attend
          </span>
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 w-7 rounded-md border border-line bg-[#F6F1EA]"
            />
            Passed away
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-0.5 w-7 bg-[#B9A68D]" />
            Spouses and descendants
          </span>
        </div>
      </div>

      <section className="grid gap-4">
        <h2 className="font-display text-3xl">Family connections</h2>
        <p>
          These are relatives’ own accounts. Open a household to see
          relationships, including branches still being researched.
        </p>
        {rows.map(
          (r, i) =>
            r.household && (
              <details key={i} className="contact bg-white">
                <summary className="cursor-pointer font-semibold">
                  {r.voter_name} · {r.branch}
                </summary>
                {r.household.slice(1).map((p) => (
                  <p className="mt-3" key={p.id}>
                    {p.name}
                    {p.maiden && " (born " + p.maiden + ")"} ·{" "}
                    {describe(p, r.household!)}
                    {p.dead ? " · deceased" : ""}
                    {p.uncertain ? " · unconfirmed" : ""}
                  </p>
                ))}
              </details>
            ),
        )}
      </section>
      {(chart.loose.length > 0 || chart.friends > 0) && (
        <div className="flex flex-col gap-2 text-[15px] text-muted">
          {chart.loose.length > 0 && (
            <p>
              Not on the chart yet, because we can&apos;t tell who their parents
              are:{" "}
              {chart.loose
                .map(
                  (p) =>
                    `${p.name}${p.branch ? ` (${p.branch}'s branch)` : ""}`,
                )
                .join(", ")}
              . Choosing yourself on the tree in your response, or adding a
              parent, puts them in place.
            </p>
          )}
          {chart.friends > 0 && (
            <p>
              {chart.friends} {chart.friends === 1 ? "friend" : "friends"} of
              the family {chart.friends === 1 ? "is" : "are"} coming too.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
