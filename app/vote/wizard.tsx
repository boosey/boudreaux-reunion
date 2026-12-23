"use client";

import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Baby, Check, Heart, Plus, Trash2, X } from "lucide-react";
import EditLink from "@/components/edit-link";
import WeekendCalendar from "./weekend-calendar";
import { saveBallot } from "./actions";
import { BRANCHES, FRIEND_BRANCH, MAX_PICKS, weekendFor } from "@/lib/weekends";
import { blank, identity, restore, validate, type Legacy, type Match, type Person } from "@/lib/household";
import { personKey } from "@/lib/count-once";
import { answerable, connectionOf, ensure, graph, line, newId, positions, removeAdded, subtree, type TFam, type TNode } from "@/lib/wizard-tree";

export type Ballot = Legacy & {
  weekends: string[];
  preferred: string[] | null;
  favorite: string | null;
  comment: string | null;
};

const STEPS = ["Your branch", "Find yourself", "Your family", "Who's coming", "Contact info", "Weekends", "Top 3"];
const LAST = STEPS.length - 1;
const first = (name: string) => name.split(" ")[0] || name;
const ORD = ["1st", "2nd", "3rd"];

/**
 * Phones: keep a fixed panel inside the visible area while the keyboard is open. iOS Safari scrolls the
 * page under fixed elements when the keyboard opens, so follow visualViewport rather than a fixed offset.
 * The panel sits in the middle of the visible area, clear of Safari's bar at the top and of the keyboard
 * and its floating autofill buttons at the bottom.
 */
function pinToVisibleArea(el: HTMLElement | null) {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  if (!el || !vv) return;
  const place = () => {
    if (window.innerWidth >= 640) return el.style.removeProperty("top");
    const room = vv.height - el.offsetHeight;
    const top = Math.max(12, Math.min(room / 2, room - 64));
    el.style.top = `${Math.round(vv.offsetTop + top)}px`;
  };
  place();
  vv.addEventListener("resize", place);
  vv.addEventListener("scroll", place);
  return () => {
    vv.removeEventListener("resize", place);
    vv.removeEventListener("scroll", place);
  };
}

/** Round "add" icon: a child (baby) or spouse (heart) with a small plus badge at its top right. */
function AddIcon({ kind, size = 36 }: { kind: "child" | "spouse"; size?: number }) {
  const Icon = kind === "child" ? Baby : Heart;
  return (
    <span className="relative inline-grid shrink-0 place-items-center rounded-full border-2 align-middle border-rust bg-white text-rust" style={{ width: size, height: size }}>
      <Icon size={Math.round(size * 0.5)} aria-hidden />
      <span
        aria-hidden
        className="absolute grid place-items-center rounded-full bg-rust text-white"
        style={{ width: Math.round(size * 0.42), height: Math.round(size * 0.42), top: -size * 0.12, right: -size * 0.12 }}
      >
        <Plus size={Math.round(size * 0.3)} strokeWidth={3.5} />
      </span>
    </span>
  );
}

const icons = (
  <span className="mt-3 grid gap-2 text-[15px]">
    <span className="flex items-center gap-2.5"><AddIcon kind="child" size={30} /> adds a child</span>
    <span className="flex items-center gap-2.5"><AddIcon kind="spouse" size={30} /> adds a husband or wife</span>
  </span>
);

const INTROS: ((friend: boolean) => [string, ReactNode])[] = [
  () => ["Your branch", "Pick which of Alex and Iola's children your family comes from."],
  (f) => (f ? ["Your name", "Tell us who you are."] : ["Find yourself", <>Tap <strong>your name</strong> on the tree. Not there? Tap a parent or your husband or wife, and pick <strong>I&apos;m their child</strong> or <strong>I&apos;m their husband or wife</strong>.</>]),
  (f) => (f ? ["Your group", "Add everyone coming with you."] : ["Your family", <>Add as much of your family as you like, but at least everyone you&apos;re responding for.{icons}</>]),
  () => ["Who's coming", <>Check everyone you&apos;re <strong>answering for</strong>.</>],
  () => ["Contact info", "Add an email or phone number for anyone you're answering for. It's optional."],
  () => ["Weekends", <>Mark every weekend you <strong>could</strong> come.</>],
  () => ["Top 3", "Rank your favorite weekends, best first."],
];

type Draft = { kind: "me-child" | "me-spouse" | "child" | "spouse"; ref: string };

export default function Wizard({
  ballot: b,
  household,
  token,
  records,
  heads,
  email = "",
  taken = {},
}: {
  ballot: Ballot | null;
  household: string;
  token?: string;
  records: Match[];
  heads: Record<string, string>;
  email?: string;
  /** People other responses already count as coming: name key → that respondent's name. */
  taken?: Record<string, string>;
}) {
  const [people, setPeople] = useState<Person[]>(() => {
    const known = new Set(records.map((m) => m.ref));
    const restored = restore(b).map((p) => (p.ref && !known.has(p.ref) ? { ...p, ref: "", uncertain: true } : p));
    // The email from the front page fills in yours if the response doesn't have one yet.
    return restored.map((p, i) => (i === 0 && !p.email && email ? { ...p, email } : p));
  });
  const [branch, setBranch] = useState(b && (BRANCHES as readonly string[]).includes(b.branch) ? b.branch : "");
  const [step, setStep] = useState(b ? 5 : 0);
  const [furthest, setFurthest] = useState(b ? LAST : 0);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Step 2: the "This is me / I'm their child / I'm their husband or wife" menu under a tapped name.
  const [menu, setMenu] = useState<{ fam: string; who: string } | null>(null);
  // A short explainer opens the first time each step is shown.
  const [seen, setSeen] = useState<number[]>(b ? STEPS.map((_, i) => i) : []);
  const [draftName, setDraftName] = useState("");
  const [draftBirth, setDraftBirth] = useState("");
  const today = new Date().toISOString().slice(0, 10);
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
  const allowed = useMemo(() => (chosen && !friend ? answerable(g, selfRef) : new Set<string>()), [g, selfRef, chosen, friend]);
  // On "Your family", show only the responder's direct line: ancestors, spouses and descendants.
  const direct = useMemo(() => {
    const keep = new Set(mine);
    const seen = new Set<string>();
    const up = [selfRef, ...(g.get(selfRef)?.spouses ?? [])];
    while (up.length) {
      const r = up.pop()!;
      if (seen.has(r)) continue;
      seen.add(r);
      keep.add(r);
      up.push(...(g.get(r)?.parents ?? []));
    }
    return keep;
  }, [g, selfRef, mine]);
  const coming = people.filter((p) => p.attending);
  const root = records.find((r) => r.ref === heads[branch]);
  const rootParents = (root?.relatives ?? []).filter((r) => r.role === "Parent").map((r) => records.find((x) => x.ref === r.ref)?.name).filter(Boolean) as string[];
  const preferred = favorites.length === 0 && available.length === 1 ? available : favorites;

  const canNext = [!!branch, chosen, true, coming.length > 0, true, available.length > 0, preferred.length > 0][step];

  function go(n: number) {
    setError("");
    setDraft(null);
    setMenu(null);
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
    setMenu(null);
    setDraft({ kind, ref });
    setDraftName("");
  }

  function thatsMe(n: TNode) {
    setPeople([{ ...blank("self"), ref: n.ref, name: n.name, email: me.email, phone: me.phone, updates: me.updates, attending: true }]);
    setDraft(null);
    setMenu(null);
  }

  function submitDraft() {
    const name = draftName.trim();
    if (!draft || !name) return;
    const anchor = g.get(draft.ref)!;
    if (draft.kind === "me-child" || draft.kind === "me-spouse") {
      setPeople([
        { ...blank("self"), name, birth: draftBirth, email: me.email, phone: me.phone, updates: me.updates, attending: true },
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
      setPeople([...r.people, { ...blank(newId(), draft.kind === "child" ? "Child" : "Spouse", r.id), name, birth: draftBirth, attending: false }]);
    }
    setDraft(null);
    setDraftName("");
    setDraftBirth("");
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

  function setContact(id: string, field: "email" | "phone", value: string) {
    setPeople(people.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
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
  const personFor = (ref: string) => people.find((p) => identity(p) === ref);

  function chip(n: TNode, fam: string, spouse?: boolean) {
    const you = n.ref === selfRef && chosen;
    const p = personFor(n.ref);
    const isComing = !!p?.attending;
    const interactive = step === 1 ? true : step === 3 ? !n.dead && allowed.has(n.ref) : false;
    const elsewhere = step === 3 && !you ? taken[personKey(n.name)] : undefined;
    const sub = [
      n.dead ? "Passed away" : n.added && !you ? "Added by you" : "",
      p?.birth ? `Born ${p.birth.slice(0, 4)}` : "",
      elsewhere ? `Already in ${first(elsewhere)}'s response` : "",
    ].filter(Boolean).join(" · ");
    const removable = step === 2 && n.added && p && p.id !== me.id;
    const tone = you
      ? "border-2 border-focus bg-[#fde7c4] text-ink shadow-[0_0_0_4px_#fde7c480]"
      : step === 3 && isComing
        ? "border-rust bg-[#ecf6ee] text-ink"
        : n.dead
          ? "border-line bg-[#f1f3ee] text-muted"
          : n.added
            ? "border-dashed border-rust bg-white text-ink"
            : "border-line bg-white text-ink";
    const content = (
      <>
        {step === 3 && !n.dead && allowed.has(n.ref) && (
          <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-md border ${isComing ? "border-rust bg-rust text-white" : "border-field bg-white"}`}>
            {isComing && <Check size={14} strokeWidth={3} />}
          </span>
        )}
        <span className="min-w-0">
          <span className="block font-semibold [overflow-wrap:anywhere]">
            {spouse && <span className="sr-only">married to </span>}
            {n.name}
          </span>
          {sub && <small className="block text-xs text-muted">{sub}</small>}
        </span>
        {you && <span className="rounded-full bg-focus px-2 py-0.5 text-xs font-bold text-white">You</span>}
      </>
    );
    const cls = `flex min-h-10 max-w-full items-center gap-2 rounded-xl border px-2.5 py-1 text-left text-[14px] leading-tight sm:min-h-12 sm:px-3 sm:py-1.5 sm:text-[15px] ${tone}`;
    return (
      <span key={n.ref} className="flex items-center gap-1">
        {interactive ? (
          <button
            type="button"
            aria-pressed={step === 3 ? isComing : you}
            aria-expanded={step === 1 ? menu?.who === n.ref : undefined}
            onClick={() => {
              if (step === 3) return toggleComing(n.ref);
              setDraft(null);
              setMenu(menu?.who === n.ref ? null : { fam, who: n.ref });
            }}
            className={`${cls} hover:border-rust`}
          >
            {content}
          </button>
        ) : (
          <span className={`${cls} ${step === 3 && !you ? "opacity-60" : ""}`}>{content}</span>
        )}
        {removable && (
          <button type="button" aria-label={`Remove ${n.name}`} className="grid size-9 place-items-center rounded-full text-muted hover:bg-white hover:text-ink" onClick={() => setPeople(removeAdded(people, p!.id))}>
            <X size={16} />
          </button>
        )}
      </span>
    );
  }

  function rowActions(f: TFam): ReactNode {
    const n = f.node;
    if (n.dead && step === 2) return null;
    const canAdd = step === 2 && mine.has(n.ref);
    if (!canAdd) return null;
    const couple = [n, ...f.spouses].map((x) => first(x.name)).join(" & ");
    const btn = "grid place-items-center rounded-full p-1 hover:bg-sage";
    return (
      <span className="flex flex-wrap gap-1.5">
        <button type="button" className={btn} aria-label={`Add a child of ${couple}`} onClick={() => startDraft("child", n.ref)}>
          <AddIcon kind="child" size={30} />
        </button>
        {f.spouses.length === 0 && (
          <button type="button" className={btn} aria-label={`Add ${first(n.name)}'s husband or wife`} onClick={() => startDraft("spouse", n.ref)}>
            <AddIcon kind="spouse" size={30} />
          </button>
        )}
      </span>
    );
  }

  function whoMenu(f: TFam): ReactNode {
    if (step !== 1 || !menu || menu.fam !== f.node.ref) return null;
    const n = g.get(menu.who);
    if (!n) return null;
    const couple = [f.node, ...f.spouses].map((x) => first(x.name)).join(" & ");
    const single = n.ref === f.node.ref && f.spouses.length === 0;
    const opt = "flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-sage";
    return (
      <div role="menu" aria-label={`Options for ${n.name}`} className="relative mt-2 mb-1 grid max-w-sm gap-0.5 rounded-2xl border border-rust bg-paper p-2 shadow-sm">
        <button type="button" aria-label="Close" className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full hover:bg-sage" onClick={() => setMenu(null)}>
          <X size={16} />
        </button>
        <p className="px-3 pt-1.5 pr-10 text-sm text-muted">{n.name}</p>
        {!n.dead && (
          <button type="button" role="menuitem" autoFocus className={opt} onClick={() => thatsMe(n)}>
            <Check size={18} className="text-rust" aria-hidden /> This is me
          </button>
        )}
        {single && (
          <button type="button" role="menuitem" autoFocus={n.dead} className={opt} onClick={() => startDraft("me-spouse", f.node.ref)}>
            <Heart size={18} className="text-rust" aria-hidden /> I&apos;m {first(n.name)}&apos;s husband or wife
          </button>
        )}
        <button type="button" role="menuitem" autoFocus={n.dead && !single} className={opt} onClick={() => startDraft("me-child", f.node.ref)}>
          <Baby size={18} className="text-rust" aria-hidden /> I&apos;m {couple}&apos;s child
        </button>
      </div>
    );
  }

  function draftForm(f: TFam): ReactNode {
    if (!draft || draft.ref !== f.node.ref) return null;
    const couple = [f.node, ...f.spouses].map((x) => first(x.name)).join(" & ");
    const label =
      draft.kind === "me-child"
        ? `Your full name, as ${couple}'s child`
        : draft.kind === "me-spouse"
          ? `Your full name, as ${first(f.node.name)}'s husband or wife`
          : draft.kind === "child"
            ? `Name of ${couple}'s child`
            : `Name of ${first(f.node.name)}'s husband or wife`;
    return (
      <form
        // On phones the panel floats, full width, inside the part of the screen the keyboard leaves visible.
        ref={pinToVisibleArea}
        className="relative mt-2 mb-1 grid w-full min-w-0 max-w-sm gap-1.5 rounded-xl border border-rust bg-paper p-2.5 shadow-sm max-sm:fixed max-sm:inset-x-2 max-sm:top-24 max-sm:z-50 max-sm:m-0 max-sm:w-auto max-sm:max-w-none max-sm:border-2 max-sm:shadow-[0_8px_30px_#1e392440] sm:gap-2 sm:rounded-2xl sm:p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submitDraft();
        }}
      >
        <button type="button" aria-label="Cancel" className="absolute top-0.5 right-0.5 grid size-8 place-items-center rounded-full hover:bg-sage" onClick={() => setDraft(null)}>
          <X size={16} />
        </button>
        <label className="min-w-0 pr-7 text-[13px] leading-snug font-semibold sm:text-sm">
          {label}
          <input autoFocus className="field mt-1 !h-10" value={draftName} maxLength={100} autoComplete="off" onChange={(e) => setDraftName(e.target.value)} />
        </label>
        <div className="flex min-w-0 items-end gap-2">
          <label className="min-w-0 flex-1 text-[13px] font-semibold sm:text-sm">
            Birth date <span className="font-normal text-muted">(optional)</span>
            <input type="date" className="field mt-1 !h-10" value={draftBirth} min="1900-01-01" max={today} onChange={(e) => setDraftBirth(e.target.value)} />
          </label>
          <button className="primary !min-h-10 shrink-0 !gap-1 !px-4 !py-1.5 !text-[15px]" disabled={!draftName.trim()}>
            <Plus size={16} /> Add
          </button>
        </div>
        {draft.kind.startsWith("me-") && people.length > 1 && chosen && (
          <small className="text-xs text-muted">This replaces your earlier choice and the relatives you added.</small>
        )}
      </form>
    );
  }

  // Step 4 lists only people the responder can check; step 3 only their direct line.
  const pickable = (n: TNode) => step !== 3 || !chosen || (!n.dead && allowed.has(n.ref));
  const shown = (f: TFam) =>
    step === 3 ? [f.node, ...f.spouses].some(pickable) : step !== 2 || !chosen || [f.node, ...f.spouses].some((n) => direct.has(n.ref));
  const lift = (f: TFam): TFam[] => (shown(f) ? [f] : f.children.flatMap(lift));

  function family(f: TFam): ReactNode {
    const row = [f.node, ...f.spouses].filter(pickable);
    const kids = f.children.flatMap(lift);
    return (
      <li key={f.node.ref}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span
            className={
              row.length > 1
                ? "flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-2xl border-2 border-[#9fb4a6] bg-white/70 p-1.5"
                : "contents"
            }
          >
            {row.map((n, i) =>
              i === 0 ? (
                chip(n, f.node.ref, n !== f.node)
              ) : (
                <span key={n.ref} className="flex items-center gap-2">
                  <span aria-hidden className="text-sm text-muted">&amp;</span>
                  {chip(n, f.node.ref, true)}
                </span>
              ),
            )}
          </span>
          {rowActions(f)}
        </div>
        {whoMenu(f)}
        {draftForm(f)}
        {kids.length > 0 && (
          <ul aria-label={`Children of ${row.map((n) => n.name).join(" and ")}`}>{kids.map(family)}</ul>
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
          Tap your name and pick <strong>This is me</strong>. Not on the tree? Tap a parent and pick <strong>I&apos;m their child</strong>, or tap
          your husband or wife and pick <strong>I&apos;m their husband or wife</strong>.
        </>
      ),
    },
    {
      title: friend ? "Who's coming with you?" : "Fill in your family",
      hint: friend ? "Add the name of everyone coming with you." : (
        <>
          Fill in as much of your family as you like, but at least everyone you&apos;re responding for. Tap <AddIcon kind="child" size={24} /> to
          add a child, or <AddIcon kind="spouse" size={24} /> to add a husband or wife.
        </>
      ),
    },
    {
      title: "Who are you responding for?",
      hint: friend ? "Check everyone you're answering for." : "Check everyone you're answering for: you, your husband or wife, your children and grandchildren and their families, and your parents. Other relatives answer for themselves. Someone marked \"Already in\" another response is counted there; check them only if your answer should count for them instead.",
    },
    { title: "How can we reach everyone?", hint: "Optional. Only the organizers see these." },
    { title: "When can you come?", hint: "Mark every weekend that works for your group." },
    { title: "Which weekends do you like best?", hint: "Tap up to three, best first. Tap again to take one out." },
  ];

  const stepNav = (
    <nav aria-label="Steps" className="hidden flex-wrap gap-1.5 sm:flex">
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
    <div className="z-10 -mx-1 mt-6 flex sm:sticky sm:bottom-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-cream/95 px-1 py-3 backdrop-blur">
      {step > 0 ? (
        <button type="button" className="text-link max-sm:!hidden" onClick={() => go(step - 1)}>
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
      {step < LAST ? (
        <button type="button" className="primary max-sm:w-full" disabled={!canNext} onClick={() => go(step + 1)} aria-describedby={!canNext ? "why-not" : undefined}>
          Next: {STEPS[step + 1]} <ArrowRight size={18} />
        </button>
      ) : (
        <button type="button" className="primary max-sm:w-full" disabled={busy || !canNext} onClick={save}>
          {busy ? "Saving…" : "Save my response"} <Check size={18} />
        </button>
      )}
      {!canNext && (
        <p id="why-not" className="basis-full text-sm text-muted sm:text-right">
          {[
            "Choose a branch to continue.",
            friend ? "Enter your name to continue." : "Find yourself on the tree, or add yourself, to continue.",
            "",
            "Check at least one person who's coming.",
            "",
            "Mark at least one weekend you can make.",
            "Choose at least your top weekend.",
          ][step]}
        </p>
      )}
    </div>
  );

  const intro = INTROS[step](friend);
  const dialog = !seen.includes(step) && (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/45 p-4" onKeyDown={(e) => e.key === "Escape" && setSeen([...seen, step])}>
      <div role="dialog" aria-modal="true" aria-labelledby="intro-title" className="grid w-full max-w-sm gap-4 rounded-3xl bg-paper p-6 shadow-xl">
        <p className="step-line !justify-start">Step {step + 1} of {STEPS.length}</p>
        <h2 id="intro-title" className="-mt-2 font-display text-[28px] leading-tight">{intro[0]}</h2>
        <p className="text-[17px] leading-relaxed text-body">{intro[1]}</p>
        <button type="button" autoFocus className="primary" onClick={() => setSeen([...seen, step])}>
          OK
        </button>
      </div>
    </div>
  );

  const header = (
    <div ref={top} className="mb-4 flex scroll-mt-4 flex-col gap-3 sm:mb-6 sm:gap-4">
      {dialog}
      {stepNav}
      <div>
        <div className="flex items-center justify-between gap-3">
          <p className="step-line !justify-start">Step {step + 1} of {STEPS.length}</p>
          {step > 0 && (
            <button type="button" className="text-link !min-h-9 text-sm sm:!hidden" onClick={() => go(step - 1)}>
              <ArrowLeft size={16} /> Back
            </button>
          )}
        </div>
        <h1 className="mt-1 font-display text-[28px] leading-tight sm:text-[42px]">{panels[step].title}</h1>
        {panels[step].hint && <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-body sm:text-[16px]">{panels[step].hint}</p>}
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
                  {v === FRIEND_BRANCH ? "Extended family or friend" : `${v}'s branch`}
                  {branch === v && <Check size={22} className="text-rust" />}
                </span>
                <small className="mt-1 text-sm text-muted">
                  {v === FRIEND_BRANCH
                    ? "Related another way, or a friend coming to celebrate"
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
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftName.trim()) return;
              setPeople([...people, { ...blank(newId(), "Other", me.id), name: draftName.trim(), birth: draftBirth, attending: false }]);
              setDraftName("");
              setDraftBirth("");
            }}
          >
            <input className="field" aria-label="Name" placeholder="Full name" value={draftName} maxLength={100} onChange={(e) => setDraftName(e.target.value)} />
            <input type="date" className="field !w-auto" aria-label="Birth date (optional)" title="Birth date (optional)" value={draftBirth} min="1900-01-01" max={today} onChange={(e) => setDraftBirth(e.target.value)} />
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

  const contact = (
    <section className="grid max-w-2xl gap-3 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <ul className="grid gap-4">
        {coming.map((p) => (
          <li key={p.id} className="grid gap-2 border-t border-line pt-3 first:border-0 first:pt-0">
            <p className="font-semibold">{p.name}{p.id === me.id && <span className="font-normal text-muted"> (you)</span>}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-sm font-semibold text-muted">
                Email
                <input type="email" className="field mt-1" value={p.email} maxLength={200} autoComplete={p.id === me.id ? "email" : "off"} onChange={(e) => setContact(p.id, "email", e.target.value)} />
              </label>
              <label className="text-sm font-semibold text-muted">
                Phone
                <input type="tel" className="field mt-1" value={p.phone} maxLength={40} autoComplete={p.id === me.id ? "tel" : "off"} onChange={(e) => setContact(p.id, "phone", e.target.value)} />
              </label>
            </div>
          </li>
        ))}
      </ul>
      <label className="toggle mt-1 text-[15px]">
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
          <div className={`grid items-start gap-4 sm:gap-6 ${step === 2 ? "" : "lg:grid-cols-[minmax(0,1fr)_300px]"}`}>
            <section aria-label={`${branch}'s branch of the family tree`} className="tree-canvas min-w-0 overflow-x-auto rounded-[22px] border border-line p-3 sm:p-6">
              <p className="mb-3 inline-flex rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white">
                {rootParents.length ? rootParents.map(first).join(" & ") + " Boudreaux" : "Alex & Iola Boudreaux"}
              </p>
              {fam ? (
                <ul className="vt">
                  {lift(fam).map(family)}
                </ul>
              ) : (
                <p className="text-muted">This branch isn&apos;t on the tree yet.</p>
              )}
            </section>
            {step !== 2 && <aside className="order-first grid gap-2 rounded-[22px] border border-line bg-white p-4 sm:gap-3 sm:p-5 lg:order-none lg:sticky lg:top-6">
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
                          const parents = g.get(selfRef)?.parents ?? [];
                          for (const ref of allowed) {
                            const n = g.get(ref);
                            if (!n || n.dead || parents.includes(ref) || taken[personKey(n.name)]) continue;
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
            </aside>}
          </div>
        )}
        {bar}
      </div>
    );

  // Step 5: contact info for everyone coming
  if (step === 4)
    return (
      <div>
        {header}
        {contact}
        {bar}
      </div>
    );

  // Step 6: weekends
  if (step === 5)
    return (
    <div>
      {header}
      <WeekendCalendar available={available} top={preferred} onToggle={toggleAvailable} />
      {bar}
    </div>
  );

  return (
    <div>
      {header}
      <section className="grid gap-3">
        {available.length === 1 && <p className="text-[15px] text-muted">You marked one weekend, so it&apos;s your top choice.</p>}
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
                      rank >= 0 ? "border-rust bg-rust text-white hover:bg-rust-dark" : "border-line bg-white hover:bg-sage"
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
