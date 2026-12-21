"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { saveBallot } from "./actions";
import WeekendCalendar from "./weekend-calendar";
import { FamilyChart } from "@/components/family-chart";
import BrandMark from "@/components/brand-mark";
import { BRANCHES, FRIEND_BRANCH, MAX_PICKS, WEEKENDS, weekendFor } from "@/lib/weekends";
import {
  CONNECTIONS,
  RELATION_NAMES,
  isFamilyBranch,
  type Member,
  type Relation,
} from "@/lib/family";
import { FamilyRecords, type TreeRecord } from "@/lib/records";
import { buildChart, type ChartRecord } from "@/lib/chart";

export type Ballot = {
  voter_name: string;
  voter_phone: string | null;
  branch: string;
  connection: string | null;
  members: Member[];
  party_names: string[];
  weekends: string[];
  preferred: string[] | null;
  favorite: string | null;
  comment: string | null;
  tree_person_id: number | null;
};

type Row = Member & { key: number };
type Step = "family" | "weekends";

const TITLES = ["Top choice", "Second choice", "Third choice"];
const BRANCH_LABEL = (b: string) => (b === FRIEND_BRANCH ? "Friend of the family" : b);

const byDate = (list: string[]) => WEEKENDS.map((w) => w.friday).filter((f) => list.includes(f));

function initialPicks(b: Ballot | null) {
  if (!b) return { available: [] as string[], top: [] as string[] };
  if (b.preferred) return { available: byDate(b.weekends), top: b.preferred.filter((f) => b.weekends.includes(f)).slice(0, MAX_PICKS) };
  // Answers from before availability: the weekends were the ranked picks.
  const ordered = b.favorite && b.weekends.includes(b.favorite) ? [b.favorite, ...b.weekends.filter((w) => w !== b.favorite)] : b.weekends;
  return { available: byDate(b.weekends), top: ordered.slice(0, MAX_PICKS) };
}

function initialMembers(b: Ballot | null): Member[] {
  if (!b) return [];
  if (b.members?.length) return b.members;
  // Ballots from before the family form only have a list of names.
  return b.party_names.filter((n) => n !== b.voter_name).map((name) => ({ name, email: "", phone: "", relation: "" }));
}

const ArrowRight = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" /></svg>
);

export default function BallotForm({
  ballot,
  email,
  defaultName,
  records,
}: {
  ballot: Ballot | null;
  email: string;
  defaultName: string;
  records: ChartRecord[];
}) {
  const [state, action, pending] = useActionState(saveBallot, null);
  const start = useMemo(() => initialPicks(ballot), [ballot]);
  const fam = useMemo(() => new FamilyRecords(records), [records]);
  const hasTree = records.length > 0;

  const [step, setStep] = useState<Step>("family");
  const [available, setAvailable] = useState<string[]>(start.available);
  const [top, setTop] = useState<string[]>(start.top);
  const [warn, setWarn] = useState<"" | "full" | "none" | "top" | "who">("");
  const [meId, setMeId] = useState<number | null>(
    ballot?.tree_person_id && fam.byId.has(ballot.tree_person_id) ? ballot.tree_person_id : null,
  );
  // Answering without picking anyone from the tree: no tree yet, or "I'm not on the tree yet".
  const [manual, setManual] = useState(!hasTree || (!!ballot && !ballot.tree_person_id));
  const [query, setQuery] = useState("");
  const [name, setName] = useState(ballot?.voter_name ?? defaultName);
  const [branch, setBranch] = useState(ballot?.branch ?? "");
  const [connection, setConnection] = useState(ballot?.connection ?? "");
  const [rows, setRows] = useState<Row[]>(() => initialMembers(ballot).map((m, i) => ({ ...m, key: i })));
  const nextKey = useRef(rows.length);
  const topRef = useRef<HTMLDivElement>(null);
  const familyRef = useRef<HTMLDivElement>(null);

  const me = meId !== null ? fam.byId.get(meId) : undefined;
  const answering = !!me || manual;
  const relatives = meId !== null ? fam.relatives(meId) : [];
  const relativeIds = new Set(relatives.map((r) => r.person.id));
  const results = query.trim().length >= 2 ? fam.search(query) : [];

  // Only one weekend works: it's the top choice without asking.
  const preferred = top.length === 0 && available.length === 1 ? available : top;

  function toggleAvailable(friday: string) {
    if (available.includes(friday)) {
      setAvailable(available.filter((p) => p !== friday));
      setTop(top.filter((p) => p !== friday));
    } else setAvailable(byDate([...available, friday]));
    setWarn("");
  }

  function toggleTop(friday: string) {
    if (top.includes(friday)) {
      setTop(top.filter((p) => p !== friday));
      setWarn("");
    } else if (top.length >= MAX_PICKS) setWarn("full");
    else {
      setTop([...top, friday]);
      setWarn("");
    }
  }

  function moveUp(i: number) {
    const p = [...top];
    [p[i - 1], p[i]] = [p[i], p[i - 1]];
    setTop(p);
  }

  function scrollTop() {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    topRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }

  function go(next: Step) {
    if (next === "weekends" && step === "family") {
      if (!answering) {
        setWarn("who");
        return;
      }
      const fields = familyRef.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select") ?? [];
      const bad = [...fields].find((f) => !f.checkValidity());
      if (bad) {
        bad.reportValidity();
        return;
      }
    }
    setWarn("");
    setStep(next);
    scrollTop();
  }

  function pickMe(r: TreeRecord) {
    setMeId(r.id);
    setManual(false);
    setQuery("");
    setName(r.name);
    const at = fam.locate(r.id);
    if (at) {
      setBranch(at.branch);
      setConnection(at.connection);
    }
    setRows((rs) => rs.filter((x) => x.personId === undefined));
    setWarn("");
  }

  function notMe() {
    setMeId(null);
    setManual(false);
    setRows((rs) => rs.filter((x) => x.personId === undefined));
  }

  function toggleRelative(r: TreeRecord, relation: Relation | "") {
    setRows((rs) =>
      rs.some((x) => x.personId === r.id)
        ? rs.filter((x) => x.personId !== r.id)
        : [...rs, { key: nextKey.current++, personId: r.id, name: r.name, email: "", phone: "", relation }],
    );
  }

  const setRow = (key: number, field: keyof Member, value: string) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  const members: Member[] = rows.map((r) => ({ name: r.name, email: r.email, phone: r.phone, relation: r.relation, ...(r.personId !== undefined && { personId: r.personId }) }));
  const treeRows = rows.filter((r) => r.personId !== undefined && relativeIds.has(r.personId));
  const otherRows = rows.filter((r) => !treeRows.includes(r));
  const inFamily = isFamilyBranch(branch);
  const chart = buildChart(records, [
    { voterName: name, branch, connection: inFamily ? connection : null, members, treePersonId: meId, mine: true },
  ]);

  const pill = (on: boolean) =>
    `flex min-h-10 items-center rounded-full px-4 text-sm ${on ? "bg-ink font-semibold text-white" : "border border-line text-muted hover:bg-blush"}`;

  const contactFields = (r: Row) => (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Email</span>
        <input type="email" maxLength={200} value={r.email} onChange={(e) => setRow(r.key, "email", e.target.value)} className="field" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Phone</span>
        <input type="tel" maxLength={40} value={r.phone} onChange={(e) => setRow(r.key, "phone", e.target.value)} className="field" />
      </label>
    </>
  );

  const relationSelect = (r: Row, label: string) => (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <select value={r.relation} onChange={(e) => setRow(r.key, "relation", e.target.value as Relation)} className="field">
        <option value="">Choose one…</option>
        {RELATION_NAMES.map((rel) => (
          <option key={rel}>{rel}</option>
        ))}
      </select>
    </label>
  );

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (available.length === 0) {
          e.preventDefault();
          setWarn("none");
        } else if (preferred.length === 0) {
          e.preventDefault();
          setWarn("top");
        }
      }}
    >
      <div ref={topRef} className="mb-8 flex scroll-mt-6 flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-muted">
          Signed in as <strong className="text-ink">{email}</strong>
        </p>
        <nav aria-label="Steps" className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => go("family")} aria-current={step === "family" ? "step" : undefined} className={pill(step === "family")}>
            1 · Your family
          </button>
          <button type="button" onClick={() => go("weekends")} aria-current={step === "weekends" ? "step" : undefined} className={pill(step === "weekends")}>
            2 · Weekends
          </button>
        </nav>
      </div>

      {available.map((p) => (
        <input key={p} type="hidden" name="weekends" value={p} />
      ))}
      {preferred.map((p) => (
        <input key={p} type="hidden" name="preferred" value={p} />
      ))}
      <input type="hidden" name="members" value={JSON.stringify(members)} />
      <input type="hidden" name="tree_person_id" value={meId ?? ""} />

      {/* Step 1: family */}
      <div className={step === "family" ? "flex flex-wrap items-start gap-10" : "hidden"}>
        <div ref={familyRef} className="flex min-w-0 flex-[999_1_560px] flex-col gap-7">
          <div className="flex flex-col gap-3">
            <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">Step 1 of 2</p>
            <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">Who are you responding for?</h1>
          </div>

          <div className="flex gap-4 rounded-[14px] border border-sage-line bg-sage px-[22px] py-5">
            <span className="mt-0.5 flex-none"><BrandMark size={28} color="#3F6B4E" /></span>
            <div className="flex flex-col gap-1.5">
              <h2 className="font-semibold text-moss-dark">
                {hasTree ? "We've started the family tree for you" : "Help us complete the family tree"}
              </h2>
              <p className="text-[15px] leading-relaxed text-[#2F4A37]">
                {hasTree
                  ? "Find yourself on the tree, tick the relatives you're answering for, and add anyone who's missing. Every answer helps us complete the Boudreaux family tree. Only names are required. Email and phone help us send reunion updates."
                  : "We're piecing together the whole Boudreaux family tree, and every answer fills in a branch. Please add everyone you're responding for: spouse, children, parents, grandchildren. Only names are required. Email and phone help us send reunion updates."}
              </p>
            </div>
          </div>

          {hasTree && !answering && (
            <section className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6 sm:p-7">
              <h2 className="font-display text-2xl font-medium">Find yourself on the tree</h2>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Your name</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Start typing your first or last name"
                  autoComplete="off"
                  className="field"
                />
              </label>
              {query.trim().length >= 2 && (
                <ul aria-live="polite" className="flex flex-col divide-y divide-line rounded-xl border border-line">
                  {results.length === 0 && <li className="px-4 py-3.5 text-[15px] text-muted">No one on the tree matches that name yet.</li>}
                  {results.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <span className="flex flex-col">
                        <span className="font-semibold">{r.name}</span>
                        <span className="text-[13px] text-muted">{fam.hint(r.id)}</span>
                      </span>
                      <button type="button" onClick={() => pickMe(r)} className="min-h-11 rounded-[10px] border border-rust px-4 text-sm font-semibold text-rust hover:bg-blush">
                        That&apos;s me
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" onClick={() => setManual(true)} className="min-h-11 self-start text-[15px] font-semibold text-rust underline hover:text-rust-dark">
                I&apos;m not on the tree yet
              </button>
              {warn === "who" && (
                <p role="status" className="rounded-xl border border-focus bg-[#FDF1E3] px-4 py-3.5 text-[15px]">
                  Find yourself on the tree first, or choose &ldquo;I&apos;m not on the tree yet&rdquo;.
                </p>
              )}
            </section>
          )}

          {answering && (
            <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-6 sm:p-7">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-2xl font-medium">About you</h2>
                {hasTree && (
                  <span className="text-sm text-muted">
                    {me ? <>On the tree as <strong className="text-ink">{me.name}</strong>. </> : "Not on the tree yet. "}
                    <button type="button" onClick={notMe} className="min-h-11 font-semibold text-rust underline hover:text-rust-dark">
                      {me ? "Not you?" : "Find yourself instead"}
                    </button>
                  </span>
                )}
              </div>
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
          )}

          {answering && relatives.length > 0 && (
            <section className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-2xl font-medium">Already on the tree</h2>
                <p className="text-[15px] text-muted">Tick everyone you&apos;re answering for.</p>
              </div>
              <ul className="flex flex-col gap-3">
                {relatives.map(({ person, relation }) => {
                  const row = treeRows.find((r) => r.personId === person.id);
                  return (
                    <li key={person.id} className={`rounded-2xl border bg-white px-5 py-4 ${row ? "border-rust" : "border-line"}`}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3.5">
                        <input type="checkbox" checked={!!row} onChange={() => toggleRelative(person, relation)} className="size-5 accent-[#9A4A16]" />
                        <span className="flex flex-col">
                          <span className="font-semibold">{person.name}</span>
                          <span className="text-[13px] text-muted">{relation ? `Your ${relation.toLowerCase()}` : fam.hint(person.id)}</span>
                        </span>
                      </label>
                      {row && (
                        <div className="mt-3 grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
                          {!relation && relationSelect(row, "Relationship to you")}
                          {contactFields(row)}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {answering && (
            <section className="flex flex-col gap-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-2xl font-medium">
                  {hasTree ? "Add someone who isn't on the tree" : "People you're responding for"}
                </h2>
                <span className="text-sm text-muted">You + {rows.length} {rows.length === 1 ? "person" : "people"}</span>
              </div>
              {otherRows.map((r, i) => {
                const heading = r.name || (r.relation ? `Your ${r.relation.toLowerCase()}` : "New person");
                return (
                  <fieldset key={r.key} aria-label={`Added person ${i + 1}: ${heading}`} className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white px-6 py-[22px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{heading}</span>
                      <button type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label={`Remove ${heading}`} className="min-h-11 px-3 text-sm font-semibold text-[#8A3B12] hover:text-rust-dark">
                        Remove
                      </button>
                    </div>
                    <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold">Name <span className="text-rust">(required)</span></span>
                        <input required maxLength={100} value={r.name} onChange={(e) => setRow(r.key, "name", e.target.value)} className="field" />
                      </label>
                      {relationSelect(r, "Relationship to you")}
                      {contactFields(r)}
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
                {hasTree ? "Add someone who isn't on the tree" : "Add another person"}
              </button>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-4 border-t border-line pt-7">
            <button type="button" onClick={() => go("weekends")} className="flex min-h-[54px] items-center gap-2.5 rounded-xl bg-rust px-8 font-semibold text-white hover:bg-rust-dark">
              Continue to weekends
              <ArrowRight />
            </button>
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
          {inFamily ? (
            <>
              <FamilyChart chart={chart} focus={branch} height="460px" minZoom={0.75} />
              <div className="flex flex-wrap gap-4 text-[13px] text-body">
                <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-6 rounded-md bg-ink" />You</span>
                <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-6 rounded-md border-2 border-rust bg-white" />You&apos;re answering for them</span>
              </div>
            </>
          ) : (
            branch !== FRIEND_BRANCH && (
              <p className="rounded-xl bg-[#F6F1EA] p-3.5 text-sm leading-normal text-body">
                Find yourself on the tree, or choose your branch, and your part of the family shows up here.
              </p>
            )
          )}
          {branch === FRIEND_BRANCH && (
            <p className="rounded-xl bg-[#F6F1EA] p-3.5 text-sm leading-normal text-body">
              Friends of the family aren&apos;t placed on the tree, but we&apos;re so glad you&apos;re coming.
            </p>
          )}
          {inFamily && chart.loose.length > 0 && (
            <div className="rounded-[14px] border-[1.5px] border-dashed border-[#D6C7B2] p-3.5">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Not placed yet</h3>
              <p className="mb-2.5 text-[13px] text-muted">
                We can&apos;t tell who their parents are yet. Find yourself on the tree, or give each person a
                relationship to you.
              </p>
              <ul className="flex flex-wrap gap-2">
                {chart.loose.map((p, i) => (
                  <li key={i} className="rounded-lg bg-[#F6F1EA] px-2.5 py-1.5 text-[13px] font-semibold">{p.name}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {/* Step 2: weekends */}
      <div className={step === "weekends" ? "flex flex-col gap-9" : "hidden"}>
        <section className="flex flex-wrap items-end justify-between gap-8">
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
            <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">Step 2 of 2</p>
            <h1 className="font-display text-[36px] leading-[1.1] font-medium sm:text-[44px]">Which weekends can you make?</h1>
            <p className="max-w-[600px] text-[17px] leading-relaxed text-body">
              Every weekend runs Friday through Sunday. First, tap <strong>every</strong> weekend on the calendar that
              would work for you. Then choose your three favorites from those, in order.
            </p>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted">
            <strong className="font-display text-[28px] font-medium text-ink">{available.length}</strong>
            {available.length === 1 ? "weekend works" : "weekends work"}
          </p>
        </section>

        <div className="flex flex-col gap-4">
          <h2 className="flex items-center gap-3 font-display text-2xl font-medium">
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-ink font-sans text-sm font-semibold text-white">A</span>
            Mark every weekend you could come
          </h2>
          {warn === "none" && (
            <p role="status" className="rounded-xl border border-focus bg-[#FDF1E3] px-4 py-3.5 text-[15px]">
              Please tap at least one weekend you could come on the calendar.
            </p>
          )}
          <WeekendCalendar available={available} top={preferred} onToggle={toggleAvailable} />
          <div className="flex flex-wrap gap-6 text-sm text-body">
            <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-7 rounded-md border border-peach-line bg-peach" />Not marked</span>
            <span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-7 rounded-md bg-rust" />You can come</span>
            <span className="flex items-center gap-2"><span aria-hidden="true" className="flex h-5 min-w-[30px] items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-semibold text-white">1st</span>One of your favorites</span>
            <span className="flex items-center gap-2"><span aria-hidden="true" className="size-[7px] rounded-full bg-moss" />Holiday weekend: Easter (Mar 26), Mother&apos;s Day (May 7), Memorial Day (May 28)</span>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-line pt-8">
          <h2 className="flex items-center gap-3 font-display text-2xl font-medium">
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-ink font-sans text-sm font-semibold text-white">B</span>
            Choose your top three
          </h2>
          <p className="max-w-[600px] text-[15px] leading-relaxed text-body">
            {available.length === 0
              ? "Once you've marked the weekends you can make, they'll show up here to choose from."
              : available.length === 1
                ? "You marked one weekend, so it's your top choice."
                : "Tap the weekends you'd like most, best first. You can reorder them."}
          </p>

          <section aria-label="Your favorites" className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
            {TITLES.map((title, i) => {
              const fri = preferred[i];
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
                      {top.length > 0 && (
                        <div className="flex gap-1">
                          {i > 0 && (
                            <button type="button" onClick={() => moveUp(i)} aria-label={`Make ${w.label} your ${TITLES[i - 1].toLowerCase()}`} className="flex size-11 items-center justify-center rounded-[10px] border border-line bg-white hover:bg-blush">
                              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
                            </button>
                          )}
                          <button type="button" onClick={() => toggleTop(fri)} aria-label={`Take ${w.label} out of your favorites`} className="flex size-11 items-center justify-center rounded-[10px] border border-line bg-white hover:bg-blush">
                            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-[15px] leading-snug text-muted">
                      {title}
                      <br />
                      <span className="text-[13px]">{available.length > 1 ? "Pick one of your weekends below" : "Optional"}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {available.length > 1 && (
            <div className="flex flex-col gap-2.5">
              <h3 className="text-[15px] font-semibold">Weekends you can make</h3>
              <ul className="flex flex-wrap gap-2">
                {available.map((f) => {
                  const w = weekendFor(f)!;
                  const rank = top.indexOf(f);
                  return (
                    <li key={f}>
                      <button
                        type="button"
                        onClick={() => toggleTop(f)}
                        aria-pressed={rank >= 0}
                        className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold ${
                          rank >= 0 ? "border-rust bg-rust text-white" : "border-peach-line bg-white text-ink hover:bg-blush"
                        }`}
                      >
                        {rank >= 0 ? (
                          <span className="flex h-5 min-w-[30px] items-center justify-center rounded-full bg-white px-1.5 text-[11px] text-rust">{["1st", "2nd", "3rd"][rank]}</span>
                        ) : (
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
                        )}
                        {w.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {(warn === "full" || warn === "top") && (
            <p role="status" className="rounded-xl border border-focus bg-[#FDF1E3] px-4 py-3.5 text-[15px]">
              {warn === "full"
                ? "You've already chosen three favorites. Take one out above to choose a different weekend."
                : "Please choose at least your top choice from the weekends you can make."}
            </p>
          )}
        </div>

        <section className="flex flex-col gap-6 border-t border-line pt-8">
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-semibold">
              Anything we should know? <span className="font-normal text-muted">(optional)</span>
            </span>
            <textarea name="comment" rows={3} maxLength={1000} defaultValue={ballot?.comment ?? ""} placeholder="For example: we can't travel the week of spring break." className="field resize-y" />
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" disabled={pending} className="min-h-[54px] rounded-xl bg-rust px-8 font-semibold text-white hover:bg-rust-dark disabled:opacity-60">
              {pending ? "Saving…" : "Save my response"}
            </button>
            <button type="button" onClick={() => go("family")} className="min-h-11 text-[15px] font-semibold text-rust hover:text-rust-dark">
              Back to your family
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
        </section>
      </div>
    </form>
  );
}
