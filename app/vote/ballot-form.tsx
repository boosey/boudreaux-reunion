"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { saveBallot } from "./actions";
import { BRANCHES, WEEKENDS } from "@/lib/weekends";

export type Ballot = {
  voter_name: string;
  branch: string;
  party_size: number;
  party_names: string[];
  weekends: string[];
  favorite: string | null;
  comment: string | null;
};

export default function BallotForm({ ballot, defaultName }: { ballot: Ballot | null; defaultName: string }) {
  const [state, action, pending] = useActionState(saveBallot, null);
  const [picked, setPicked] = useState<Set<string>>(new Set(ballot?.weekends ?? []));
  const [favorite, setFavorite] = useState<string>(ballot?.favorite ?? "");

  function toggle(friday: string) {
    const next = new Set(picked);
    if (next.has(friday)) {
      next.delete(friday);
      if (favorite === friday) setFavorite("");
    } else next.add(friday);
    setPicked(next);
  }

  const input = "w-full rounded-md border border-amber-900/30 bg-white px-3 py-2";

  return (
    <form action={action} className="space-y-8">
      <section className="space-y-4 rounded-lg border border-amber-900/15 bg-white p-5">
        <h2 className="text-lg font-semibold">Who you&apos;re voting for</h2>
        <label className="block">
          <span className="mb-1 block font-medium">Your name</span>
          <input name="voter_name" required defaultValue={ballot?.voter_name ?? defaultName} className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Your branch of the family</span>
          <select name="branch" required defaultValue={ballot?.branch ?? ""} className={input}>
            <option value="" disabled>Choose one…</option>
            {BRANCHES.map((b) => (
              <option key={b} value={b}>
                {b === "Other / friend of the family" ? b : `${b} Boudreaux`}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">How many people are you voting for, including you?</span>
          <input
            name="party_size"
            type="number"
            min={1}
            max={50}
            required
            defaultValue={ballot?.party_size ?? 1}
            className={`${input} max-w-28`}
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Their names (optional, but it helps)</span>
          <span className="mb-1 block text-sm text-amber-950/70">One per line, including yourself.</span>
          <textarea
            name="party_names"
            rows={4}
            defaultValue={(ballot?.party_names ?? []).join("\n")}
            className={input}
          />
        </label>
      </section>

      <section className="space-y-3 rounded-lg border border-amber-900/15 bg-white p-5">
        <h2 className="text-lg font-semibold">Which weekends work?</h2>
        <p className="text-sm text-amber-950/70">
          Check every weekend your group could come. Each one is Friday through Sunday. Then tap the star on your favorite.
        </p>
        <ul className="divide-y divide-amber-900/10">
          {WEEKENDS.map((w) => {
            const on = picked.has(w.friday);
            const fav = favorite === w.friday;
            return (
              <li key={w.friday} className="flex items-center gap-3 py-2.5">
                <label className="flex flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    name="weekends"
                    value={w.friday}
                    checked={on}
                    onChange={() => toggle(w.friday)}
                    className="h-5 w-5 accent-amber-800"
                  />
                  <span>
                    {w.label}, 2027
                    {w.note && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">{w.note}</span>}
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!on}
                  onClick={() => setFavorite(fav ? "" : w.friday)}
                  aria-label={fav ? "Remove favorite" : "Mark as favorite"}
                  className={`text-2xl leading-none ${fav ? "text-amber-600" : "text-amber-900/25"} disabled:opacity-0`}
                >
                  ★
                </button>
              </li>
            );
          })}
        </ul>
        <input type="hidden" name="favorite" value={favorite} />
      </section>

      <label className="block">
        <span className="mb-1 block font-medium">Anything else we should know? (optional)</span>
        <textarea name="comment" rows={3} defaultValue={ballot?.comment ?? ""} className={input} />
      </label>

      {state?.error && <p className="rounded-md bg-red-50 px-3 py-2 text-red-800">{state.error}</p>}
      {state?.saved && (
        <p className="rounded-md bg-green-50 px-3 py-2 text-green-900">
          Your vote is saved. You can change it any time. <Link href="/results" className="underline">See the results</Link>
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-amber-800 px-6 py-3 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
      >
        {pending ? "Saving…" : ballot ? "Update my vote" : "Save my vote"}
      </button>
    </form>
  );
}
