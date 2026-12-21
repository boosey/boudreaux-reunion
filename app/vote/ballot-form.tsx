"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { saveBallot } from "./actions";
import WeekendCalendar from "./weekend-calendar";
import { TreePreview } from "@/components/family-tree";
import BrandMark from "@/components/brand-mark";
import { BRANCHES, FRIEND_BRANCH, MAX_PICKS, weekendFor } from "@/lib/weekends";
import {
  CONNECTIONS,
  RELATION_NAMES,
  buildTree,
  isFamilyBranch,
  placeResponse,
  type Member,
  type Relation,
} from "@/lib/family";

export type Ballot = {
  voter_name: string;
  voter_phone: string | null;
  branch: string;
  connection: string | null;
  members: Member[];
  party_names: string[];
  weekends: string[];
  favorite: string | null;
  comment: string | null;
};

type Row = Member & { key: number };

const TITLES = ["Top choice", "Second choice", "Third choice"];
const BRANCH_LABEL = (b: string) => (b === FRIEND_BRANCH ? "Friend of the family" : b);

function initialPicks(b: Ballot | null) {
  if (!b) return { picks: [] as string[], trimmed: false };
  const ordered = b.favorite && b.weekends.includes(b.favorite) ? [b.favorite, ...b.weekends.filter((w) => w !== b.favorite)] : b.weekends;
  return { picks: ordered.slice(0, MAX_PICKS), trimmed: ordered.length > MAX_PICKS };
}

function initialMembers(b: Ballot | null): Member[] {
  if (!b) return [];
  if (b.members?.length) return b.members;
  // Ballots from before the family form only have a list of names.
  return b.party_names.filter((n) => n !== b.voter_name).map((name) => ({ name, email: "", phone: "", relation: "" }));
}

export default function BallotForm({ ballot, email, defaultName }: { ballot: Ballot | null; email: string; defaultName: string }) {
  const [state, action, pending] = useActionState(saveBallot, null);
  const start = useMemo(() => initialPicks(ballot), [ballot]);
  const [step, setStep] = useState<"weekends" | "family">("weekends");
  const [picks, setPicks] = useState<string[]>(start.picks);
  const [warn, setWarn] = useState<"" | "full" | "none">("");
  const [name, setName] = useState(ballot?.voter_name ?? defaultName);
  const [branch, setBranch] = useState(ballot?.branch ?? "");
  const [connection, setConnection] = useState(ballot?.connection ?? "");
  const [rows, setRows] = useState<Row[]>(() => initialMembers(ballot).map((m, i) => ({ ...m, key: i })));
  const nextKey = useRef(rows.length);
  const topRef = useRef<HTMLDivElement>(null);

  function toggle(friday: string) {
    if (picks.includes(friday)) {
      setPicks(picks.filter((p) => p !== friday));
      setWarn("");
    } else if (picks.length >= MAX_PICKS) setWarn("full");
    else {
      setPicks([...picks, friday]);
      setWarn("");
    }
  }

  function moveUp(i: number) {
    const p = [...picks];
    [p[i - 1], p[i]] = [p[i], p[i - 1]];
    setPicks(p);
  }

  function go(next: "weekends" | "family") {
    if (next === "family" && picks.length === 0) {
      setWarn("none");
      return;
    }
    setStep(next);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    topRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }

  const setRow = (key: number, field: keyof Member, value: string) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  const members: Member[] = rows.map((r) => ({ name: r.name, email: r.email, phone: r.phone, relation: r.relation }));
  const inFamily = isFamilyBranch(branch);
  const preview = placeResponse({ voterName: name, branch, connection: inFamily ? connection : null, members, mine: true }, "You");
  const tree = buildTree(preview.placed);

  const pill = (on: boolean) =>
    `flex min-h-10 items-center rounded-full px-4 text-sm ${on ? "bg-ink font-semibold text-white" : "border border-line text-muted hover:bg-blush"}`;

  return (
    <form action={action}>
      <div ref={topRef} className="mb-8 flex scroll-mt-6 flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-muted">
          Signed in as <strong className="text-ink">{email}</strong>
        </p>
        <nav aria-label="Steps" className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => go("weekends")} aria-current={step === "weekends" ? "step" : undefined} className={pill(step === "weekends")}>
            1 · Weekends
          </button>
          <button type="button" onClick={() => go("family")} aria-current={step === "family" ? "step" : undefined} className={pill(step === "family")}>
            2 · Your family
          </button>
        </nav>
      </div>

      {picks.map((p) => (
        <input key={p} type="hidden" name="weekends" value={p} />
      ))}
      <input type="hidden" name="members" value={JSON.stringify(members)} />

      {/* Step 1: weekends */}
      <div className={step === "weekends" ? "flex flex-col gap-9" : "hidden"}>
        <section className="flex flex-wrap items-end justify-between gap-8">
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
            <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">Step 1 of 2</p>
            <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">Which weekends work best?</h1>
            <p className="max-w-[560px] text-[17px] leading-relaxed text-body">
              Every weekend runs Friday through Sunday. Tap up to three on the calendar. Your first pick is your top
              choice, and you can reorder them below.
            </p>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted">
            <strong className="font-display text-[28px] font-medium text-ink">{picks.length}</strong> of {MAX_PICKS} chosen
          </p>
        </section>

        {start.trimmed && (
          <p className="rounded-xl border border-focus bg-[#FDF1E3] px-4 py-3.5 text-[15px]">
            Your earlier answer had more than three weekends. We kept your favorite and the next ones on your list.
            Please check them and save again.
          </p>
        )}

        <section aria-label="Your choices" className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
          {TITLES.map((title, i) => {
            const fri = picks[i];
            const w = fri ? weekendFor(fri) : undefined;
            return (
              <div
                key={title}
                className={`flex min-h-[92px] items-center gap-3.5 rounded-[14px] px-[18px] py-4 ${w ? "border border-peach-line bg-white" : "border-[1.5px] border-dashed border-[#D6C7B2]"}`}
              >
                <div className={`flex size-11 flex-none items-center justify-center rounded-full font-display font-semibold ${w ? "bg-rust text-white" : "bg-[#F1E8DC] text-muted"}`}>
                  {i + 1}
                </div>
                {w ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold uppercase tracking-[0.08em] text-rust">{title}</div>
                      <div className="mt-0.5 text-[17px] font-semibold">{w.label}</div>
                      <div className="mt-0.5 text-[13px] text-muted">{w.note ?? "Friday through Sunday"}</div>
                    </div>
                    <div className="flex gap-1">
                      {i > 0 && (
                        <button type="button" onClick={() => moveUp(i)} aria-label={`Make ${w.label} your ${TITLES[i - 1].toLowerCase()}`} className="flex size-11 items-center justify-center rounded-[10px] border border-line bg-white hover:bg-blush">
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
                        </button>
                      )}
                      <button type="button" onClick={() => toggle(fri)} aria-label={`Remove ${w.label}`} className="flex size-11 items-center justify-center rounded-[10px] border border-line bg-white hover:bg-blush">
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-[15px] leading-snug text-muted">
                    {title}
                    <br />
                    <span className="text-[13px]">Tap a weekend on the calendar</span>
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {warn && (
          <p role="status" className="rounded-xl border border-focus bg-[#FDF1E3] px-4 py-3.5 text-[15px]">
            {warn === "full"
              ? "You've already chosen three. Remove one above to pick a different weekend."
              : "Please pick at least one weekend on the calendar first."}
          </p>
        )}

        <WeekendCalendar picks={picks} onToggle={toggle} />

        <div className="-mt-4 flex flex-wrap gap-6 text-sm text-body">
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-7 rounded-md border border-peach-line bg-peach" />Open weekend</span>
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-7 rounded-md bg-rust" />Your pick</span>
          <span className="flex items-center gap-2"><span aria-hidden="true" className="size-[7px] rounded-full bg-moss" />Holiday weekend: Easter (Mar 26), Mother&apos;s Day (May 7), Memorial Day (May 28)</span>
        </div>

        <section className="flex flex-wrap items-end gap-6 border-t border-line pt-8">
          <label className="flex flex-[999_1_420px] flex-col gap-2">
            <span className="text-[15px] font-semibold">
              Anything we should know? <span className="font-normal text-muted">(optional)</span>
            </span>
            <textarea name="comment" rows={3} maxLength={1000} defaultValue={ballot?.comment ?? ""} placeholder="For example: we can't travel the week of spring break." className="field resize-y" />
          </label>
          <button type="button" onClick={() => go("family")} className="flex h-[54px] flex-[1_1_240px] items-center justify-center gap-2.5 rounded-xl bg-rust font-semibold text-white hover:bg-rust-dark">
            Continue
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" /></svg>
          </button>
        </section>
      </div>

      {/* Step 2: family */}
      <div className={step === "family" ? "flex flex-wrap items-start gap-10" : "hidden"}>
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-7">
          <div className="flex flex-col gap-3">
            <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">Step 2 of 2</p>
            <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">Who are you responding for?</h1>
          </div>

          <div className="flex gap-4 rounded-[14px] border border-sage-line bg-sage px-[22px] py-5">
            <span className="mt-0.5 flex-none"><BrandMark size={28} color="#3F6B4E" /></span>
            <div className="flex flex-col gap-1.5">
              <h2 className="font-semibold text-moss-dark">Help us complete the family tree</h2>
              <p className="text-[15px] leading-relaxed text-[#2F4A37]">
                We&apos;re piecing together the whole Boudreaux family tree, and every answer fills in a branch. Please
                add everyone you&apos;re responding for: spouse, children, parents, grandchildren. Only names are
                required. Email and phone help us send reunion updates.
              </p>
            </div>
          </div>

          <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-6 sm:p-7">
            <h2 className="font-display text-2xl font-medium">About you</h2>
            <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Your name <span className="text-rust">(required)</span></span>
                <input name="voter_name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field" />
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Email</span>
                <span className="flex h-[46px] items-center truncate text-[15px] text-muted">{email}</span>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Phone</span>
                <input name="voter_phone" type="tel" maxLength={40} autoComplete="tel" defaultValue={ballot?.voter_phone ?? ""} className="field" />
              </label>
            </div>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2.5 text-sm font-semibold">Which branch of the family are you from?</legend>
              <div className="flex flex-wrap gap-2">
                {BRANCHES.map((b) => {
                  const on = branch === b;
                  return (
                    <label key={b} className="relative cursor-pointer">
                      <input type="radio" name="branch" value={b} required checked={on} onChange={() => setBranch(b)} className="peer absolute size-px opacity-0" />
                      <span className={`flex min-h-[46px] items-center rounded-full border px-[18px] text-[15px] font-semibold peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${on ? "border-rust bg-rust text-white" : "border-field bg-white text-ink hover:bg-blush"}`}>
                        {BRANCH_LABEL(b)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {inFamily && (
              <label className="flex max-w-[420px] flex-col gap-1.5">
                <span className="text-sm font-semibold">How are you related to {branch}?</span>
                <select name="connection" required value={connection} onChange={(e) => setConnection(e.target.value)} className="field">
                  <option value="" disabled>Choose one…</option>
                  {CONNECTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.value === "married-in" ? `I married into ${branch}'s family` : `I'm ${branch}'s ${c.label}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>

          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-display text-2xl font-medium">People you&apos;re responding for</h2>
              <span className="text-sm text-muted">You + {rows.length} {rows.length === 1 ? "person" : "people"}</span>
            </div>
            {rows.map((r, i) => {
              const heading = r.name || (r.relation ? `Your ${r.relation.toLowerCase()}` : "New person");
              return (
                <fieldset key={r.key} aria-label={`Person ${i + 2}: ${heading}`} className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white px-6 py-[22px]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3">
                      <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-blush font-display font-semibold text-rust">{i + 2}</span>
                      <span className="font-semibold">{heading}</span>
                    </span>
                    <button type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label={`Remove ${heading}`} className="min-h-11 px-3 text-sm font-semibold text-[#8A3B12] hover:text-rust-dark">
                      Remove
                    </button>
                  </div>
                  <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-semibold">Name <span className="text-rust">(required)</span></span>
                      <input required maxLength={100} value={r.name} onChange={(e) => setRow(r.key, "name", e.target.value)} className="field" />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-semibold">Relationship to you</span>
                      <select value={r.relation} onChange={(e) => setRow(r.key, "relation", e.target.value as Relation)} className="field">
                        <option value="">Choose one…</option>
                        {RELATION_NAMES.map((rel) => (
                          <option key={rel}>{rel}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-semibold">Email</span>
                      <input type="email" maxLength={200} value={r.email} onChange={(e) => setRow(r.key, "email", e.target.value)} className="field" />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-semibold">Phone</span>
                      <input type="tel" maxLength={40} value={r.phone} onChange={(e) => setRow(r.key, "phone", e.target.value)} className="field" />
                    </label>
                  </div>
                </fieldset>
              );
            })}
            <button
              type="button"
              onClick={() => setRows([...rows, { key: nextKey.current++, name: "", email: "", phone: "", relation: "" }])}
              className="flex min-h-14 items-center justify-center gap-2.5 rounded-2xl border-[1.5px] border-dashed border-[#C9A27E] bg-[#FFFBF5] font-semibold text-rust hover:bg-blush"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
              Add another person
            </button>
          </section>

          <div className="flex flex-wrap items-center gap-4 border-t border-line pt-7">
            <button type="submit" disabled={pending} className="min-h-[54px] rounded-xl bg-rust px-8 font-semibold text-white hover:bg-rust-dark disabled:opacity-60">
              {pending ? "Saving…" : "Save my answers"}
            </button>
            <button type="button" onClick={() => go("weekends")} className="min-h-11 text-[15px] font-semibold text-rust hover:text-rust-dark">
              Back to weekends
            </button>
            {state?.error && (
              <p role="alert" className="basis-full rounded-lg border border-red-800/20 bg-red-50 px-3 py-2 text-[15px] text-red-800">
                {state.error}
              </p>
            )}
            {state?.saved && !pending && (
              <p role="status" className="basis-full font-semibold text-moss-dark">
                Saved. Thank you! You can come back and change anything.{" "}
                <Link href="/tree" className="text-rust underline hover:text-rust-dark">See the whole family tree</Link>
              </p>
            )}
          </div>
        </div>

        <aside aria-label="Family tree preview" className="box-border flex w-full max-w-[460px] min-w-0 flex-[1_1_380px] flex-col gap-5 rounded-[18px] border border-line bg-white px-6 py-7">
          <div>
            <h2 className="mb-1 font-display text-2xl font-medium">The family tree</h2>
            <p className="text-sm leading-normal text-muted">
              Updates as you fill in the form. Everyone&apos;s answers come together on the{" "}
              <Link href="/tree" className="font-semibold">family tree page</Link>.
            </p>
          </div>
          <TreePreview branches={tree} focus={branch} />
          {branch === FRIEND_BRANCH && (
            <p className="rounded-xl bg-[#F6F1EA] p-3.5 text-sm leading-normal text-body">
              Friends of the family aren&apos;t placed on the tree, but we&apos;re so glad you&apos;re coming.
            </p>
          )}
          {inFamily && connection === "married-in" && (
            <p className="rounded-xl bg-[#F6F1EA] p-3.5 text-sm leading-normal text-body">
              Thanks! We&apos;ll place you next to your spouse once they&apos;re on the tree.
            </p>
          )}
          {!preview.friend && preview.unplaced.length > 0 && (
            <div className="rounded-[14px] border-[1.5px] border-dashed border-[#D6C7B2] p-3.5">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Not placed yet</h3>
              <p className="mb-2.5 text-[13px] text-muted">Choose a branch and relationship so we know where they go.</p>
              <ul className="flex flex-wrap gap-2">
                {preview.unplaced.map((p, i) => (
                  <li key={i} className="rounded-lg bg-[#F6F1EA] px-2.5 py-1.5 text-[13px] font-semibold">{p.name}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </form>
  );
}
