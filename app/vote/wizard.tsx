"use client";

import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2, UserRound, X } from "lucide-react";
import EditLink from "@/components/edit-link";
import WeekendCalendar from "./weekend-calendar";
import { saveBallot } from "./actions";
import { BRANCHES, FRIEND_BRANCH, MAX_PICKS, weekendFor } from "@/lib/weekends";
import { blank, identity, restore, validate, type Legacy, type Match, type Person } from "@/lib/household";
import { connectionOf, ensure, graph, line, newId, positions, removeAdded, subtree, type TFam, type TNode } from "@/lib/wizard-tree";

export type Ballot = Legacy & {
  weekends: string[];
  preferred: string[] | null;
  favorite: string | null;
  comment: string | null;
};

const STEPS = ["Your branch", "Find yourself", "Your family", "Who's coming", "Weekends"];
const first = (name: string) => name.split(" ")[0] || name;
const ORD = ["1st", "2nd", "3rd"];

type Draft = { kind: "me-child" | "me-spouse" | "child" | "spouse"; ref: string };

export default function Wizard({
  ballot: b,
  household,
  token,
  records,
  heads,
}: {
  ballot: Ballot | null;
  household: string;
  token?: string;
  records: Match[];
  heads: Record<string, string>;
}) {
  const [people, setPeople] = useState<Person[]>(() => {
    const known = new Set(records.map((m) => m.ref));
    return restore(b).map((p) => (p.ref && !known.has(p.ref) ? { ...p, ref: "", uncertain: true } : p));
  });
  const [branch, setBranch] = useState(b && (BRANCHES as readonly string[]).includes(b.branch) ? b.branch : "");
  const [step, setStep] = useState(b ? 4 : 0);
  const [furthest, setFurthest] = useState(step);
  const [focus, setFocus] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftName, setDraftName] = useState("");
  const [available, setAvailable] = useState<string[]>(b?.weekends ?? []);
  const [favorites, setFavorites] = useState<string[]>(
    (b?.preferred ?? (b?.favorite ? [b.favorite, ...b.weekends.filter((d) => d !== b.favorite)] : (b?.weekends ?? []))).slice(0, MAX_PICKS),
  );
  const [comment, setComment] = useState(b?.comment ?? "");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const top = useRef<HTMLDivElement>(null);

  const friend = branch === FRIEND_BRANCH;
  const me = people[0];
  const selfRef = identity(me);
  const g = useMemo(() => graph(records, people), [records, people]);
  const fam = useMemo(() => (branch && !friend ? subtree(g, heads[branch]) : null), [g, branch, friend, heads]);
  const placed = useMemo(() => positions(fam), [fam]);
  const chosen = friend ? !!me.name.trim() : placed.has(selfRef) && !!me.name.trim();
  const mine = useMemo(() => (chosen && !friend ? line(g, selfRef) : new Set<string>()), [g, selfRef, chosen, friend]);
  const coming = people.filter((p) => p.attending);
  const root = records.find((r) => r.ref === heads[branch]);
  const rootParents = (root?.relatives ?? []).filter((r) => r.role === "Parent").map((r) => records.find((x) => x.ref === r.ref)?.name).filter(Boolean) as string[];
  const preferred = favorites.length === 0 && available.length === 1 ? available : favorites;

  const canNext = [!!branch, chosen, true, coming.length > 0, available.length > 0 && preferred.length > 0][step];

  function go(n: number) {
    setError("");
    setFocus(null);
    setDraft(null);
    setStep(n);
    setFurthest((f) => Math.max(f, n));
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function pickBranch(v: string) {
    if (v !== branch) {
      // A different branch means a different place on the tree: keep only your own name and contact details.
      setPeople([{ ...blank("self"), name: v === FRIEND_BRANCH ? me.name : "", email: me.email, phone: me.phone, updates: me.updates, attending: true }]);
      setBranch(v);
    }
  }

  function startDraft(kind: Draft["kind"], ref: string) {
    setDraft({ kind, ref });
    setDraftName("");
  }

  function thatsMe(n: TNode) {
    setPeople([{ ...blank("self"), ref: n.ref, name: n.name, email: me.email, phone: me.phone, updates: me.updates, attending: true }]);
    setFocus(null);
  }

  function submitDraft() {
    const name = draftName.trim();
    if (!draft || !name) return;
    const anchor = g.get(draft.ref)!;
    if (draft.kind === "me-child" || draft.kind === "me-spouse") {
      setPeople([
        { ...blank("self"), name, email: me.email, phone: me.phone, updates: me.updates, attending: true },
        {
          ...blank(newId(), draft.kind === "me-child" ? "Parent" : "Spouse", "self"),
          ref: anchor.ref,
          name: anchor.name,
          dead: anchor.dead,
          attending: false,
        },
      ]);
    } else {
      const r = ensure(people, g, draft.ref);
      setPeople([...r.people, { ...blank(newId(), draft.kind === "child" ? "Child" : "Spouse", r.id), name, attending: true }]);
    }
    setDraft(null);
    setDraftName("");
    setFocus(null);
  }

  function toggleComing(ref: string) {
    const p = people.find((x) => identity(x) === ref);
    if (p) {
      if (p.attending && p.ref && p.id !== me.id && !people.some((x) => x.target === p.id) && ["Other", "Sibling"].includes(p.role)) {
        // A relative who was only here to be counted.
        setPeople(people.filter((x) => x.id !== p.id));
      } else setPeople(people.map((x) => (x.id === p.id ? { ...x, attending: !x.attending } : x)));
      return;
    }
    const r = ensure(people, g, ref);
    setPeople(r.people.map((x) => (x.id === r.id ? { ...x, attending: true } : x)));
  }

  function setMe(field: "email" | "phone", value: string) {
    setPeople(people.map((p, i) => (i === 0 ? { ...p, [field]: value } : p)));
  }

  function toggleAvailable(f: string) {
    if (available.includes(f)) {
      setAvailable(available.filter((x) => x !== f));
      setFavorites(favorites.filter((x) => x !== f));
    } else setAvailable([...available, f].sort());
  }

  function toggleFavorite(f: string) {
    if (favorites.includes(f)) setFavorites(favorites.filter((x) => x !== f));
    else if (favorites.length < MAX_PICKS) setFavorites([...favorites, f]);
  }

  function save() {
    const data = {
      people,
      branch,
      connection: friend ? "" : connectionOf(fam, selfRef),
      available,
      favorites: preferred,
      comment,
    };
    const problem = validate(data);
    if (problem) return setError(problem);
    setError("");
    start(async () => {
      const result = await saveBallot(household, data);
      if (result.token) {
        setSaved(result.token);
        requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
      } else setError(result.error || "Something went wrong. Please try again.");
    });
  }

  if (saved)
    return (
      <section ref={top} className="mx-auto grid max-w-2xl gap-5 rounded-[28px] border border-line bg-white p-8">
        <h1 className="font-display text-4xl">Thank you, {first(me.name)}!</h1>
        <p className="text-body">
          Your response is saved for {coming.length} {coming.length === 1 ? "person" : "people"}. Keep this link private: anyone with it can
          change your answers.
        </p>
        <div className="notice block">
          <EditLink token={saved} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Link className="primary" href="/tree">
            See the family tree <ArrowRight size={18} />
          </Link>
          <Link className="secondary" href="/results">
            Weekend results
          </Link>
        </div>
      </section>
    );

  // ---- The vertical tree ----
  const inLine = (ref: string) => mine.has(ref);
  const personFor = (ref: string) => people.find((p) => identity(p) === ref);

  function chip(n: TNode, spouse?: boolean) {
    const you = n.ref === selfRef && chosen;
    const p = personFor(n.ref);
    const isComing = !!p?.attending;
    const interactive =
      step === 1 ? true : step === 2 ? inLine(n.ref) : step === 3 ? !n.dead : false;
    const pressed = step === 3 ? isComing : focus === n.ref;
    return (
      <button
        key={n.ref}
        type="button"
        disabled={!interactive}
        aria-pressed={interactive ? pressed : undefined}
        onClick={() => {
          if (step === 3) toggleComing(n.ref);
          else {
            setFocus(focus === n.ref ? null : n.ref);
            setDraft(null);
          }
        }}
        className={`flex min-h-12 max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-[15px] leading-tight transition-colors ${
          you
            ? "border-ink bg-ink text-white"
            : n.dead
              ? "border-line bg-[#f1f3ee] text-muted"
              : n.added
                ? "border-dashed border-rust bg-white text-ink"
                : "border-line bg-white text-ink"
        } ${pressed && step !== 3 ? "ring-3 ring-focus" : ""} ${interactive ? "hover:border-rust" : "cursor-default"} ${
          step === 3 && isComing && !you ? "border-rust bg-[#ecf6ee]" : ""
        }`}
      >
        {step === 3 && !n.dead && (
          <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-md border ${isComing ? "border-rust bg-rust text-white" : "border-field bg-white"}`}>
            {isComing && <Check size={14} strokeWidth={3} />}
          </span>
        )}
        <span className="min-w-0">
          <span className="block font-semibold [overflow-wrap:anywhere]">
            {spouse && <span className="sr-only">married to </span>}
            {n.name}
          </span>
          {(you || n.dead || n.added) && (
            <small className={`block text-xs ${you ? "text-white/80" : "text-muted"}`}>
              {you ? "You" : n.dead ? "Passed away" : "Added by you"}
            </small>
          )}
        </span>
      </button>
    );
  }

  function actionBox(n: TNode) {
    const p = personFor(n.ref);
    const nm = first(n.name);
    const spouseOf = fam ? findSpouseNames(fam, n.ref) : [];
    let body: ReactNode = null;
    if (draft && draft.ref === n.ref) {
      const label =
        draft.kind === "me-child"
          ? `Your full name, as ${nm}'s child`
          : draft.kind === "me-spouse"
            ? `Your full name, as ${nm}'s spouse`
            : draft.kind === "child"
              ? `Name of ${[nm, ...spouseOf.map(first)].join(" & ")}'s child`
              : `Name of ${nm}'s spouse`;
      body = (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitDraft();
          }}
        >
          <label className="text-sm font-semibold">
            {label}
            <input autoFocus className="field mt-1.5" value={draftName} maxLength={100} onChange={(e) => setDraftName(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="primary !min-h-11 !py-2" disabled={!draftName.trim()}>
              <Plus size={16} /> Add to the tree
            </button>
            <button type="button" className="text-link" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </form>
      );
    } else if (step === 1) {
      body = (
        <div className="grid gap-2">
          {!n.dead && (
            <button type="button" className="primary !min-h-11 !justify-start !py-2" onClick={() => thatsMe(n)}>
              <UserRound size={17} /> That&apos;s me
            </button>
          )}
          <button type="button" className="secondary !min-h-11 !justify-start !py-2" onClick={() => startDraft("me-child", n.ref)}>
            <Plus size={16} /> I&apos;m {nm}&apos;s child
          </button>
          <button type="button" className="secondary !min-h-11 !justify-start !py-2" onClick={() => startDraft("me-spouse", n.ref)}>
            <Plus size={16} /> I&apos;m {nm}&apos;s husband or wife
          </button>
          {people.length > 1 && chosen && <small className="text-xs text-muted">Choosing again clears the relatives you added.</small>}
        </div>
      );
    } else if (step === 2) {
      body = (
        <div className="grid gap-2">
          {!n.dead && (
            <button type="button" className="secondary !min-h-11 !justify-start !py-2" onClick={() => startDraft("child", n.ref)}>
              <Plus size={16} /> Add a child of {[nm, ...spouseOf.map(first)].join(" & ")}
            </button>
          )}
          {!n.dead && (
            <button type="button" className="secondary !min-h-11 !justify-start !py-2" onClick={() => startDraft("spouse", n.ref)}>
              <Plus size={16} /> Add {nm}&apos;s husband or wife
            </button>
          )}
          {n.added && p && p.id !== me.id && (
            <button type="button" className="text-link !justify-start" onClick={() => { setPeople(removeAdded(people, p.id)); setFocus(null); }}>
              <Trash2 size={16} /> Remove {nm}
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="relative mt-2 mb-1 max-w-sm rounded-2xl border border-rust bg-paper p-3 shadow-sm">
        <button type="button" aria-label="Close" className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full hover:bg-sage" onClick={() => { setFocus(null); setDraft(null); }}>
          <X size={16} />
        </button>
        <p className="mb-2 pr-8 text-sm font-semibold">{n.name}</p>
        {body}
      </div>
    );
  }

  function family(f: TFam): ReactNode {
    const row = [f.node, ...f.spouses];
    const focused = row.find((n) => n.ref === focus);
    return (
      <li key={f.node.ref}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          {chip(f.node)}
          {f.spouses.map((s) => (
            <span key={s.ref} className="flex items-center gap-2">
              <span aria-hidden className="text-sm text-muted">&amp;</span>
              {chip(s, true)}
            </span>
          ))}
        </div>
        {focused && step !== 3 && actionBox(focused)}
        {f.children.length > 0 && (
          <ul aria-label={`Children of ${row.map((n) => n.name).join(" and ")}`}>
            {f.children.map(family)}
          </ul>
        )}
      </li>
    );
  }

  // ---- Step panels ----
  const panels: { title: string; hint: ReactNode }[] = [
    { title: "Which branch of the family are you from?", hint: "Pick the child of Alex and Iola you descend from, or married into." },
    {
      title: friend ? "Tell us your name" : "Find yourself on the tree",
      hint: friend ? null : (
        <>
          Tap your name, then <strong>That&apos;s me</strong>. Not there? Tap your parent and choose <strong>I&apos;m their child</strong>, or tap your
          husband or wife and choose <strong>I&apos;m their husband or wife</strong>.
        </>
      ),
    },
    {
      title: friend ? "Who's coming with you?" : "Fill in your family",
      hint: friend ? "Add the name of everyone coming with you." : (
        <>
          Tap yourself or anyone below you to add a husband or wife, or a child. Once a child is there, tap them to add a grandchild. The tree grows as you go.
        </>
      ),
    },
    {
      title: "Who are you responding for?",
      hint: friend ? "Check everyone you're answering for." : "Check everyone on the tree you're answering for. Leave others unchecked so each person is counted once.",
    },
    { title: "When can you come?", hint: "First mark every weekend that works for your group. Then choose your three favorites, best first." },
  ];

  const stepNav = (
    <nav aria-label="Steps" className="flex flex-wrap gap-1.5">
      {STEPS.map((s, i) => (
        <button
          key={s}
          type="button"
          disabled={busy || i > furthest || (i > 1 && !chosen) || (i > 0 && !branch)}
          aria-current={i === step ? "step" : undefined}
          onClick={() => go(i)}
          className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold disabled:opacity-45 ${
            i === step ? "bg-ink text-white" : "border border-line bg-white text-body enabled:hover:bg-sage"
          }`}
        >
          <span className={`grid size-5 place-items-center rounded-full text-[11px] ${i === step ? "bg-white text-ink" : "bg-sage"}`}>
            {i < step ? <Check size={12} strokeWidth={3} /> : i + 1}
          </span>
          {s}
        </button>
      ))}
    </nav>
  );

  const bar = (
    <div className="sticky bottom-0 z-10 -mx-1 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-cream/95 px-1 py-3 backdrop-blur">
      {step > 0 ? (
        <button type="button" className="text-link" onClick={() => go(step - 1)}>
          <ArrowLeft size={18} /> Back
        </button>
      ) : (
        <span />
      )}
      {error && (
        <p role="alert" className="order-first basis-full rounded-xl bg-red-50 px-3 py-2 text-[15px] text-red-800">
          {error}
        </p>
      )}
      {step < 4 ? (
        <button type="button" className="primary" disabled={!canNext} onClick={() => go(step + 1)} aria-describedby={!canNext ? "why-not" : undefined}>
          Next: {STEPS[step + 1]} <ArrowRight size={18} />
        </button>
      ) : (
        <button type="button" className="primary" disabled={busy || !canNext} onClick={save}>
          {busy ? "Saving…" : "Save my response"} <Check size={18} />
        </button>
      )}
      {!canNext && (
        <p id="why-not" className="basis-full text-right text-sm text-muted">
          {[
            "Choose a branch to continue.",
            friend ? "Enter your name to continue." : "Find yourself on the tree, or add yourself, to continue.",
            "",
            "Check at least one person who's coming.",
            available.length ? "Choose at least your top weekend." : "Mark at least one weekend you can make.",
          ][step]}
        </p>
      )}
    </div>
  );

  const header = (
    <div ref={top} className="mb-6 flex scroll-mt-4 flex-col gap-4">
      {stepNav}
      <div>
        <p className="step-line !justify-start">Step {step + 1} of 5</p>
        <h1 className="mt-1 font-display text-[34px] leading-tight sm:text-[42px]">{panels[step].title}</h1>
        {panels[step].hint && <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-body">{panels[step].hint}</p>}
      </div>
      {token && step === 0 && (
        <div className="notice block text-sm">
          You&apos;ve already responded. Your answers are filled in below. <EditLink token={token} />
        </div>
      )}
    </div>
  );

  // Step 1: branch
  if (step === 0)
    return (
      <div className="mx-auto max-w-4xl">
        {header}
        <div role="radiogroup" aria-label="Branch of the family" className="grid gap-3 sm:grid-cols-2">
          {BRANCHES.map((v) => {
            const head = v === FRIEND_BRANCH ? undefined : records.find((r) => r.ref === heads[v]);
            const spouses = (head?.relatives ?? []).filter((r) => r.role === "Spouse").map((r) => records.find((x) => x.ref === r.ref)?.name).filter(Boolean);
            const kids = (head?.relatives ?? []).filter((r) => r.role === "Child").length;
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={branch === v}
                onClick={() => pickBranch(v)}
                className={`flex min-h-24 flex-col justify-center rounded-2xl border px-5 py-4 text-left ${
                  branch === v ? "border-rust bg-[#ecf6ee] ring-2 ring-rust" : "border-line bg-white hover:border-rust"
                } ${v === FRIEND_BRANCH ? "sm:col-span-2" : ""}`}
              >
                <span className="flex items-center justify-between gap-3 font-display text-2xl">
                  {v === FRIEND_BRANCH ? "Friend of the family" : `${v}'s branch`}
                  {branch === v && <Check size={22} className="text-rust" />}
                </span>
                <small className="mt-1 text-sm text-muted">
                  {v === FRIEND_BRANCH
                    ? "Not a descendant of Alex and Iola, but coming to celebrate"
                    : [head?.name ?? `${v} Boudreaux`, ...spouses].join(" & ") + (kids ? ` · ${kids} ${kids === 1 ? "child" : "children"}` : "")}
                </small>
              </button>
            );
          })}
        </div>
        {bar}
      </div>
    );

  // Steps 2-4 for friends of the family: a simple list instead of the tree.
  const friendPanel = friend && step >= 1 && step <= 3 && (
    <div className="grid max-w-xl gap-4">
      {step === 1 && (
        <label className="text-[15px] font-semibold">
          Your full name
          <input className="field mt-1.5" value={me.name} maxLength={100} onChange={(e) => setPeople(people.map((p, i) => (i === 0 ? { ...p, name: e.target.value } : p)))} />
        </label>
      )}
      {step === 2 && (
        <>
          <ul className="grid gap-2">
            {people.slice(1).map((p) => (
              <li key={p.id} className="flex items-center justify-between rounded-xl border border-line bg-white px-4 py-2">
                {p.name}
                <button type="button" aria-label={`Remove ${p.name}`} className="grid size-10 place-items-center rounded-full hover:bg-sage" onClick={() => setPeople(removeAdded(people, p.id))}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftName.trim()) return;
              setPeople([...people, { ...blank(newId(), "Other", me.id), name: draftName.trim(), attending: true }]);
              setDraftName("");
            }}
          >
            <input className="field" aria-label="Name" placeholder="Full name" value={draftName} maxLength={100} onChange={(e) => setDraftName(e.target.value)} />
            <button className="primary !min-h-[46px] shrink-0" disabled={!draftName.trim()}>
              <Plus size={16} /> Add
            </button>
          </form>
        </>
      )}
      {step === 3 &&
        people.map((p) => (
          <label key={p.id} className="toggle rounded-xl border border-line bg-white px-4 py-2">
            <input type="checkbox" checked={p.attending} onChange={() => setPeople(people.map((x) => (x.id === p.id ? { ...x, attending: !x.attending } : x)))} />
            {p.name || "You"}
          </label>
        ))}
    </div>
  );

  const contact = step === 3 && (
    <section className="mt-8 grid max-w-xl gap-3 rounded-2xl border border-line bg-white p-5">
      <h2 className="font-display text-2xl">How can we reach you?</h2>
      <p className="text-sm text-muted">Only the organizers see this. It&apos;s optional, but it&apos;s how we&apos;ll send reunion details.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[15px] font-semibold">
          Email
          <input type="email" className="field mt-1.5" value={me.email} maxLength={200} onChange={(e) => setMe("email", e.target.value)} />
        </label>
        <label className="text-[15px] font-semibold">
          Phone
          <input type="tel" className="field mt-1.5" value={me.phone} maxLength={40} onChange={(e) => setMe("phone", e.target.value)} />
        </label>
      </div>
      <label className="toggle text-[15px]">
        <input type="checkbox" checked={me.updates} onChange={() => setPeople(people.map((p, i) => (i === 0 ? { ...p, updates: !p.updates } : p)))} />
        Email me reunion updates
      </label>
    </section>
  );

  if (step >= 1 && step <= 3)
    return (
      <div>
        {header}
        {friend ? (
          friendPanel
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <section aria-label={`${branch}'s branch of the family tree`} className="tree-canvas min-w-0 overflow-x-auto rounded-[22px] border border-line p-4 sm:p-6">
              <p className="mb-3 inline-flex rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white">
                {rootParents.length ? rootParents.map(first).join(" & ") + " Boudreaux" : "Alex & Iola Boudreaux"}
              </p>
              {fam ? (
                <ul className="vt">
                  {family(fam)}
                </ul>
              ) : (
                <p className="text-muted">This branch isn&apos;t on the tree yet.</p>
              )}
            </section>
            <aside className="order-first grid gap-3 rounded-[22px] border border-line bg-white p-5 lg:order-none lg:sticky lg:top-6">
              <h2 className="font-display text-xl">{chosen ? `You: ${me.name}` : "Not chosen yet"}</h2>
              {step === 1 && <p className="text-sm text-muted">{chosen ? "Looks good? Go on to fill in your family." : "Tap a name on the tree to start."}</p>}
              {step >= 2 && chosen && (
                <>
                  <p className="text-sm text-muted">
                    {step === 2
                      ? `You've added ${people.filter((p) => !p.ref && p.id !== me.id).length} ${people.filter((p) => !p.ref && p.id !== me.id).length === 1 ? "person" : "people"} to the tree.`
                      : `Responding for ${coming.length} ${coming.length === 1 ? "person" : "people"}:`}
                  </p>
                  {step === 3 && (
                    <>
                      <ul className="grid gap-1 text-[15px]">
                        {coming.map((p) => (
                          <li key={p.id} className="flex items-center gap-2">
                            <Check size={15} className="text-rust" /> {p.name}
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        className="text-link !justify-start"
                        onClick={() => {
                          let ps = people;
                          for (const ref of mine) {
                            const n = g.get(ref);
                            if (!n || n.dead) continue;
                            const r = ensure(ps, g, ref);
                            ps = r.people.map((x) => (x.id === r.id ? { ...x, attending: true } : x));
                          }
                          setPeople(ps);
                        }}
                      >
                        Check my whole family
                      </button>
                    </>
                  )}
                </>
              )}
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted">
                <span className="flex items-center gap-1.5"><span className="h-3.5 w-5 rounded bg-ink" />You</span>
                <span className="flex items-center gap-1.5"><span className="h-3.5 w-5 rounded border border-dashed border-rust bg-white" />Added by you</span>
                <span className="flex items-center gap-1.5"><span className="h-3.5 w-5 rounded border border-line bg-[#f1f3ee]" />Passed away</span>
              </div>
            </aside>
          </div>
        )}
        {contact}
        {bar}
      </div>
    );

  // Step 5: weekends
  return (
    <div>
      {header}
      <h2 className="mb-3 font-display text-2xl">Every weekend you could come</h2>
      <WeekendCalendar available={available} top={preferred} onToggle={toggleAvailable} />
      <section className="mt-8 grid gap-3">
        <h2 className="font-display text-2xl">Your three favorites</h2>
        <p className="text-sm text-muted">
          {available.length === 0
            ? "Mark the weekends you can make above, then choose your favorites here."
            : available.length === 1
              ? "You marked one weekend, so it's your top choice."
              : "Tap up to three, best first. Tap again to take one out."}
        </p>
        {available.length > 1 && (
          <ul className="flex flex-wrap gap-2">
            {available.map((f) => {
              const rank = favorites.indexOf(f);
              return (
                <li key={f}>
                  <button
                    type="button"
                    aria-pressed={rank >= 0}
                    disabled={rank < 0 && favorites.length >= MAX_PICKS}
                    onClick={() => toggleFavorite(f)}
                    className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold disabled:opacity-45 ${
                      rank >= 0 ? "border-rust bg-rust text-white" : "border-line bg-white hover:bg-sage"
                    }`}
                  >
                    {rank >= 0 ? <span className="rounded-full bg-white px-1.5 text-xs text-rust">{ORD[rank]}</span> : <Plus size={15} />}
                    {weekendFor(f)?.label}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <label className="mt-8 grid max-w-2xl gap-1.5 text-[15px] font-semibold">
        Anything we should know? <small className="font-normal text-muted">Optional</small>
        <textarea className="field !h-auto p-3" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      {bar}
    </div>
  );
}

function findSpouseNames(f: TFam, ref: string): string[] {
  if (f.node.ref === ref) return f.spouses.map((s) => s.name);
  if (f.spouses.some((s) => s.ref === ref)) return [f.node.name];
  for (const c of f.children) {
    const r = findSpouseNames(c, ref);
    if (r.length) return r;
  }
  return [];
}
