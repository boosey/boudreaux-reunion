import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { FullTree } from "@/components/family-tree";
import { buildTree, placeResponse, type Member, type PlacedPerson } from "@/lib/family";
import { FamilyRecords } from "@/lib/records";
import { loadRecords } from "@/lib/tree-db";
import { isAdmin } from "@/lib/weekends";

export const dynamic = "force-dynamic";

type Row = { user_id: string; voter_name: string; branch: string; connection: string | null; members: Member[] };

export default async function TreePage() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) redirect("/auth/sign-in");

  const rows = (await sql`
    SELECT user_id, voter_name, branch, connection, members FROM ballots ORDER BY created_at
  `) as Row[];
  // The viewer's own response goes first so their entries win when names repeat.
  rows.sort((a, b) => Number(b.user_id === user.id) - Number(a.user_id === user.id));

  const placed: PlacedPerson[] = [];
  let unplaced = 0;
  let friends = 0;
  for (const r of rows) {
    const mine = r.user_id === user.id;
    const res = placeResponse(
      { voterName: r.voter_name, branch: r.branch, connection: r.connection, members: r.members ?? [], mine },
      mine ? "You" : undefined,
    );
    if (res.friend) friends += 1 + (r.members?.length ?? 0);
    placed.push(...res.placed);
    unplaced += res.unplaced.length;
  }
  // Responses come first, so what people said about themselves wins over the records.
  const records = new FamilyRecords(await loadRecords());
  const fromRecords = records.placed();
  const tree = buildTree([...placed, ...fromRecords]);
  const onTree = tree.reduce((n, b) => n + b.generations.reduce((m, g) => m + g.people.length, 0), 0);
  const answered = rows.some((r) => r.user_id === user.id);

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">The family tree</p>
          <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">Alex &amp; Iola&apos;s family, so far</h1>
          <p className="max-w-[620px] text-[17px] leading-relaxed text-body">
            Every response fills in a branch. If someone&apos;s missing or in the wrong place, ask them to add
            themselves, or{" "}
            <Link href="/vote" className="font-semibold">{answered ? "update your own answers" : "add your family"}</Link>.
          </p>
          {isAdmin(user.email) && (
            <p className="text-[15px]">
              <Link href="/tree/import" className="font-semibold">Load the tree from Ancestry or FamilySearch</Link>
            </p>
          )}
        </div>
        <dl className="flex gap-8">
          <div>
            <dt className="text-sm text-muted">On the tree</dt>
            <dd className="font-display text-[32px] font-medium">{onTree}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Responses</dt>
            <dd className="font-display text-[32px] font-medium">{rows.length}</dd>
          </div>
        </dl>
      </section>

      {fromRecords.length > 0 && (
        <div className="-mb-6 flex flex-wrap gap-6 text-sm text-body">
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-7 rounded-md border-[1.5px] border-dashed border-[#8A7B67] bg-white" />From the family records</span>
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-7 rounded-md border border-line bg-white" />Added in a response</span>
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-7 rounded-md border border-peach-line bg-white" />In your response</span>
        </div>
      )}

      <div className="rounded-[18px] border border-line bg-white p-5 sm:p-8">
        <FullTree branches={tree} />
      </div>

      {(unplaced > 0 || friends > 0) && (
        <p className="text-[15px] text-muted">
          {unplaced > 0 && (
            <>
              {unplaced} {unplaced === 1 ? "person isn't" : "people aren't"} on the tree yet because their relationship
              wasn&apos;t given or they married into the family.{" "}
            </>
          )}
          {friends > 0 && (
            <>
              {friends} {friends === 1 ? "friend" : "friends"} of the family {friends === 1 ? "is" : "are"} coming too.
            </>
          )}
        </p>
      )}
    </div>
  );
}
