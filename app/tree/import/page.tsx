import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { isAdmin } from "@/lib/weekends";
import ImportForm from "./import-form";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) redirect("/auth/sign-in");

  if (!isAdmin(user.email)) {
    return (
      <div className="flex max-w-[620px] flex-col gap-4">
        <h1 className="font-display text-[36px] leading-[1.1] font-medium">Loading the family tree</h1>
        <p className="text-[17px] leading-relaxed text-body">
          Only reunion organizers can load family-tree files. If you have a tree on Ancestry or FamilySearch,
          please send it to an organizer. Meanwhile you can{" "}
          <Link href="/vote" className="font-semibold">add your family in your response</Link>.
        </p>
      </div>
    );
  }

  const [counts] = (await sql`
    SELECT count(*)::int AS people, count(*) FILTER (WHERE NOT dead)::int AS living FROM tree_people
  `) as { people: number; living: number }[];

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">Organizers</p>
          <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">Load the family tree</h1>
          <p className="max-w-[640px] text-[17px] leading-relaxed text-body">
            Start the tree from what the family already has on Ancestry or FamilySearch. Once people are on the tree,
            everyone who responds can find themselves and tick the relatives they&apos;re answering for.
          </p>
        </div>
        <dl className="flex gap-8">
          <div>
            <dt className="text-sm text-muted">On the tree now</dt>
            <dd className="font-display text-[32px] font-medium">{counts.people}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Living</dt>
            <dd className="font-display text-[32px] font-medium">{counts.living}</dd>
          </div>
        </dl>
      </section>
      <ImportForm treeSize={counts.people} />
    </div>
  );
}
