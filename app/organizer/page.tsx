import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { session, editToken } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { restore, type Legacy } from "@/lib/household";
import { grandchildWeight, saveGrandchildWeight } from "@/lib/settings";
import { MAX_WEIGHT, MIN_WEIGHT, parseWeight } from "@/lib/weighting";
import Weighting from "./weighting";
import Dashboard from "./dashboard";

async function setWeight(form: FormData) {
  "use server";
  if (!(await session())?.admin) throw new Error("Organizer access required");
  const weight = parseWeight(form.get("weight"));
  if (weight === null) throw new Error(`Enter a number from ${MIN_WEIGHT} to ${MAX_WEIGHT}`);
  await saveGrandchildWeight(weight);
  revalidatePath("/organizer");
  revalidatePath("/results");
}

async function review(form: FormData) {
  "use server";
  if (!(await session())?.admin) throw new Error("Organizer access required");
  await sql`UPDATE ballots SET reviewed_at=CASE WHEN reviewed_at IS NULL THEN now() ELSE NULL END WHERE id=${Number(form.get("id"))}`;
  revalidatePath("/organizer");
}

export default async function Organizer() {
  const user = await session();
  if (!user?.admin) redirect("/");
  const rows =
    (await sql`SELECT id,user_id,household,user_email,voter_name,voter_phone,branch,connection,members,party_names,tree_person_id,comment,
 reviewed_at IS NOT NULL AS reviewed,
 ARRAY(SELECT to_char(d,'YYYY-MM-DD') FROM unnest(weekends) AS d) AS dates,
 ARRAY(SELECT to_char(d,'YYYY-MM-DD') FROM unnest(coalesce(preferred,ARRAY[favorite])) WITH ORDINALITY AS w(d,i) WHERE d IS NOT NULL ORDER BY i) AS favorites
 FROM ballots ORDER BY updated_at DESC`) as (Legacy & {
      id: number;
      user_id: string;
      comment: string | null;
      reviewed: boolean;
      dates: string[];
      favorites: string[];
    })[];
  const groups = await Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      people: restore(row),
      branch: row.branch,
      connection: row.connection || "",
      comment: row.comment || "",
      reviewed: row.reviewed,
      token: await editToken(row.user_id),
      dates: row.dates,
      favorites: row.favorites,
    })),
  );
  const weight = await grandchildWeight();
  return (
    <div className="flex flex-col gap-8">
      <Dashboard groups={groups} review={review} />
      <Weighting weight={weight} save={setWeight} />
    </div>
  );
}
