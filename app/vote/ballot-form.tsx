"use client";

import { useState, useTransition, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Plus,
  Users,
  TreePine,
  CalendarDays,
  BookUser,
  ClipboardCheck,
  UserRound,
  Star,
} from "lucide-react";
import EditLink from "@/components/edit-link";
import {
  ancestry,
  identity,
  blank,
  branches,
  unknown,
  restore,
  describe,
  parentRoles,
  validate,
  type Person,
  type Legacy,
  type Match,
} from "@/lib/household";
import { CONNECTIONS, isFamilyBranch } from "@/lib/family";
import { weekendFor, FRIEND_BRANCH } from "@/lib/weekends";
import { PersonFields } from "./person-fields";
import WeekendCalendar from "./weekend-calendar";
import { saveBallot } from "./actions";

export type Ballot = Legacy & {
  weekends: string[];
  preferred: string[] | null;
  favorite: string | null;
  comment: string | null;
};
const stages = [
  {
    name: "About you",
    title: "Let’s start with you.",
    hint: "Type your name to find yourself in the tree. If you’re new, just enter your full name.",
    Icon: UserRound,
  },
  {
    name: "Family ties",
    title: "How do you connect?",
    hint: "Add a parent, then trace their parents as far back as you know. Names and relationships are visible to the family.",
    Icon: TreePine,
  },
  {
    name: "Attendance",
    title: "Who’s coming with you?",
    hint: "Check everyone you’re answering for. Leave other relatives unchecked so we count each person once.",
    Icon: Users,
  },
  {
    name: "Contacts",
    title: "Let’s stay in touch.",
    hint: "Details go to organizers only unless you opt in. Ask permission before sharing anyone else’s information.",
    Icon: BookUser,
  },
  {
    name: "Weekends",
    title: "When can you join us?",
    hint: "Choose every Friday–Sunday weekend that works for your group. Then rank up to three favorites.",
    Icon: CalendarDays,
  },
  {
    name: "Review",
    title: "Does this look right?",
    hint: "Check your details before sending them to the reunion organizers.",
    Icon: ClipboardCheck,
  },
];
const label = (date: string) => weekendFor(date)?.label;
export default function BallotForm({
  ballot: b,
  household,
  token,
  records,
}: {
  ballot: Ballot | null;
  household: string;
  token?: string;
  records: Match[];
}) {
  const [people, setPeople] = useState(() => {
    const known = new Set(records.map((m) => m.ref));
    return restore(b).map((p) =>
      p.ref && !known.has(p.ref) ? { ...p, ref: "", uncertain: true } : p,
    );
  });
  const me = people[0];
  const [branch, setBranch] = useState(b?.branch || unknown);
  const [connection, setConnection] = useState(b?.connection || "");
  const [editor, edit] = useState<Person | null>(null);
  const [step, setStep] = useState(b ? 5 : 0);
  const [furthest, reach] = useState(step);
  const [comment, note] = useState(b?.comment || "");
  const [available, dates] = useState(b?.weekends || []);
  const [favorites, rank] = useState(
    b?.preferred ??
      (b?.favorite
        ? [b.favorite, ...b.weekends.filter((d) => d !== b.favorite)]
        : b?.weekends || []
      ).slice(0, 3),
  );
  const [saved, finish] = useState("");
  const [error, warn] = useState("");
  const [busy, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const guests = people.filter((p) => p.attending);
  const choices = guests.length ? available : [];
  const top = choices.length === 1 ? choices : choices.length ? favorites : [];
  const stage = stages[step];
  const paths = ancestry(people);
  const byRef = new Map(records.map((m) => [m.ref, m]));
  const taken = new Set(people.map(identity));
  const suggestions =
    byRef
      .get(me.ref)
      ?.relatives?.filter((r) => !taken.has(r.ref) && byRef.has(r.ref)) || [];
  const preview = paths.some((path) => path.length > 1) ? (
    <div className="lineage">
      <strong>Your branch</strong>
      {paths.map((path) => (
        <div key={path[0].id} className="flex flex-wrap items-center gap-2">
          {path.map((p, i) => (
            <span className="inline-flex items-center gap-1" key={p.id}>
              {i > 0 && <ChevronRight aria-hidden size={14} />}
              {p.name}
            </span>
          ))}
        </div>
      ))}
    </div>
  ) : null;
  const data = {
    people,
    branch,
    connection,
    comment,
    available: choices,
    favorites: top,
  };
  const title = (p: Person) => (p.id === me.id ? "You" : describe(p, people));
  function focus() {
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  }
  function go(i: number) {
    warn("");
    edit(null);
    setStep(i);
    reach(Math.max(i, furthest));
    focus();
  }
  function update(person: Person) {
    setPeople((prev) =>
      prev.some((p) => p.id === person.id)
        ? prev.map((p) => (p.id === person.id ? person : p))
        : [...prev, person],
    );
  }
  function add(target: Person, role: string) {
    edit({
      ...blank(crypto.randomUUID(), role, target.id),
      attending: step === 2,
    });
    warn("");
    focus();
  }
  function remove(p: Person) {
    if (people.some((x) => x.target === p.id)) {
      warn("Remove relatives linked to this person first.");
      return;
    }
    setPeople(people.filter((x) => x.id !== p.id));
    edit(null);
    warn("");
  }
  function submit() {
    if (editor) {
      if (!editor.name.trim()) {
        warn("Enter a name or cancel to skip this relative.");
        return;
      }
      const matched = byRef.get(editor.ref);
      if (
        branch === unknown &&
        matched?.branch &&
        parentRoles.includes(editor.role) &&
        !editor.uncertain
      )
        setBranch(matched.branch);
      update({ ...editor, name: editor.name.trim() });
      edit(null);
      warn("");
      focus();
      return;
    }
    if (step === 0 && !me.name.trim()) {
      warn("Please enter your name.");
      return;
    }
    if (step === 4 && guests.length && (!choices.length || !top.length)) {
      warn(
        choices.length
          ? "Choose at least one favorite below."
          : "Choose at least one weekend.",
      );
      return;
    }
    if (step < 5) {
      go(step === 3 && !guests.length ? 5 : step + 1);
      return;
    }
    const issue = validate(data);
    if (issue) {
      warn(issue);
      return;
    }
    start(async () => {
      try {
        const result = await saveBallot(household, data);
        if (result.token) {
          finish(result.token);
          focus();
        } else warn(result.error || "Please try again.");
      } catch {
        warn(
          "We couldn’t save. Check your connection and try again, or reopen your link if your session expired.",
        );
      }
    });
  }
  const summary = (
    <div className="stack">
      {preview}
      {[
        [0, "Household", [me.name,me.maiden&&"born "+me.maiden,branch,connection].filter(Boolean).join(" · ")],
        [
          1,
          "Family connections",
          people
            .slice(1)
            .map(
              (p) =>
                p.name +
                " · " +
                describe(p, people) +
                (p.dead ? " · deceased" : "") +
                (p.uncertain ? " · unsure" : ""),
            )
            .join("\n") || "No relatives added",
        ],
        [
          2,
          "Attending (" + guests.length + ")",
          guests.map((p) => p.name).join(", ") || "Unable to attend",
        ],
        [
          3,
          "Contact preferences",
          people
            .filter((p) => p.email || p.phone)
            .map((p) =>
              [
                p.name,
                p.email,
                p.phone,
                p.directory ? "Directory" : "Private",
                p.updates ? "Email updates" : "",
              ]
                .filter(Boolean)
                .join(" · "),
            )
            .join("\n") || "No contacts shared",
        ],
        [
          4,
          "Available weekends",
          choices.map(label).join(", ") || "None selected",
        ],
        [
          4,
          "Favorites",
          top.map((d, i) => i + 1 + ". " + label(d)).join("\n") || "None",
        ],
      ].map(([index, key, value]) => (
        <div className="review-row" key={key}>
          <div>
            <strong>{key}</strong>
            <p className="whitespace-pre-line">{value}</p>
          </div>
          {!saved && (
            <button
              type="button"
              className="text-link"
              onClick={() => go(Number(index))}
            >
              Edit
            </button>
          )}
        </div>
      ))}
    </div>
  );
  if (saved)
    return (
      <section className="journey mx-auto max-w-2xl">
        <div className="sheet stack">
          <h1 ref={heading} tabIndex={-1}>
            Thank you, {me.name.split(" ")[0]}!
          </h1>
          <div className="notice block">
            <strong>Your response is saved.</strong> Keep this link private.
            Anyone with it can view and edit your information for a year.
            <EditLink token={saved} />
          </div>
          <Link className="primary" href="/results">
            See weekend results <ArrowRight />
          </Link>
          <Link href="/tree" className="text-link justify-center">Explore the family tree</Link>
          {summary}
          <a href="/vote" className="text-link">
            Edit my response
          </a>
        </div>
      </section>
    );
  return (
    <div className="journey">
      <aside>
        <div className="trip-banner">
          <span>Spring 2027</span>
          <strong>
            Boudreaux
            <br />
            Family Reunion
          </strong>
        </div>
        <nav aria-label="Response steps">
          {stages.map(({ Icon, name }, i) => (
            <button
              key={name}
              type="button"
              disabled={
                busy || !!editor || i > furthest || (!me.name.trim() && i !== 0)
              }
              aria-current={i === step ? "step" : undefined}
              onClick={() => go(i)}
            >
              <Icon size={20} />
              {name}
              {i < step && <Check className="ml-auto" size={16} />}
            </button>
          ))}
        </nav>
        {token && <EditLink token={token} />}
      </aside>
      <form
        className="sheet"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="step-line">
          <span>
            Step {step + 1} of 6 · {stage.name}
          </span>
          <progress value={step + 1} max={6} />
        </div>
        <h1 ref={heading} tabIndex={-1}>
          {editor
            ? people.some((p) => p.id === editor.id)
              ? "Edit a relative"
              : "Add a relative"
            : stage.title}
        </h1>
        <p className="hint">
          {editor
            ? "Choose a match or enter a new person. You can add their parents next."
            : stage.hint}
        </p>
        <fieldset className="stack" disabled={busy}>
          {editor ? (
            <>
              <PersonFields
                p={editor}
                people={people}
                records={records}
                change={edit}
              />
              {people.some((p) => p.id === editor.id) && (
                <button
                  className="text-link text-red-800"
                  type="button"
                  onClick={() => remove(editor)}
                >
                  Remove from this response
                </button>
              )}
            </>
          ) : (
            <>
              {step === 0 && (
                <PersonFields
                  p={me}
                  records={records}
                  people={people}
                  change={(p) => {
                    update(p);
                    if (p.ref) {
                      const m = records.find((m) => m.ref === p.ref);
                      if (m?.branch) {
                        setBranch(m.branch);
                        setConnection("");
                      }
                    }
                  }}
                />
              )}
              {step === 1 && (
                <>
                  <label>
                    Which family branch?
                    <select
                      className="field"
                      value={branch}
                      onChange={(e) => {
                        setBranch(e.target.value);
                        setConnection("");
                      }}
                    >
                      {branches.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  {isFamilyBranch(branch) && (
                    <label>
                      Your relationship to {branch}
                      <select
                        className="field"
                        value={connection}
                        onChange={(e) => setConnection(e.target.value)}
                      >
                        <option value="">I’m not sure</option>
                        {CONNECTIONS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {preview}
                  {suggestions.length > 0 && (
                    <details className="contact">
                      <summary>
                        Relatives already on the tree ({suggestions.length})
                      </summary>
                      {suggestions.map(({ ref, role }) => {
                        const m = byRef.get(ref)!;
                        return (
                          <button
                            type="button"
                            key={ref}
                            className="text-link"
                            onClick={() => {
                              edit({
                                ...blank(crypto.randomUUID(), role, me.id),
                                name: m.name,
                                maiden: m.maiden,
                                ref,
                                dead: m.dead,
                              });
                              focus();
                            }}
                          >
                            <Plus size={16} />
                            {m.name} · {role}
                          </button>
                        );
                      })}
                    </details>
                  )}
                  {paths.some(([p]) => p !== me && !p.ref) && (
                    <div className="notice">
                      <span>
                        Which parent leads back to the Boudreaux family? Add
                        their parents next, or continue if you’re unsure.
                      </span>
                      {paths
                        .filter(([p]) => p !== me && !p.ref)
                        .map(([p]) => (
                          <button
                            type="button"
                            key={p.id}
                            className="text-link"
                            onClick={() => add(p, "Parent")}
                          >
                            <Plus size={16} />
                            Add a parent for {p.name}
                          </button>
                        ))}
                    </div>
                  )}
                  <div className="branch-list">
                    {people.map((p) => (
                      <div key={p.id} className="relative-row">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <strong>{p.name}</strong>
                            <small>
                              {title(p)}
                              {p.ref ? " · On tree" : ""}
                              {p.dead ? " · Deceased" : ""}
                              {p.uncertain ? " · Needs review" : ""}
                            </small>
                          </div>
                          {p !== me && (
                            <button
                              type="button"
                              className="text-link"
                              onClick={() => {
                                edit(p);
                                focus();
                              }}
                            >
                              Edit
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-5">
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => add(p, "Parent")}
                          >
                            <Plus size={16} />
                            Parent
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => add(p, "Other")}
                          >
                            <Plus size={16} />
                            Other relative
                          </button>
                        </div>
                        {p.ref &&
                          records.find((m) => m.ref === p.ref)?.context && (
                            <small>
                              Known parents ·{" "}
                              {records.find((m) => m.ref === p.ref)?.context}
                            </small>
                          )}
                      </div>
                    ))}
                  </div>
                  {branch !== FRIEND_BRANCH && (
                    <div className="notice">
                      Missing a generation? Leave it blank and continue.
                      Organizers can follow up.
                    </div>
                  )}
                </>
              )}
              {step === 2 && (
                <>
                  {people
                    .filter((p) => !p.dead)
                    .map((p) => (
                      <label className="toggle pick" key={p.id}>
                        <input
                          type="checkbox"
                          checked={p.attending}
                          onChange={() =>
                            update({ ...p, attending: !p.attending })
                          }
                        />
                        <span>
                          {p.name}
                          <small>{title(p)}</small>
                        </span>
                      </label>
                    ))}
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => add(me, "Other")}
                  >
                    <Plus size={18} />
                    Add another guest
                  </button>
                  <div className="notice">
                    {guests.length
                      ? guests.length + " attending"
                      : "Nobody attending. You can still share your family information."}
                  </div>
                </>
              )}
              {step === 3 &&
                people
                  .filter((p) => !p.dead)
                  .map((p) => (
                    <details
                      key={p.id}
                      open={p === me || p.attending}
                      className="contact"
                    >
                      <summary>
                        {p.name} <small>{title(p)}</small>
                      </summary>
                      <div className="stack pt-4">
                        <label>
                          Email (optional)
                          <input
                            className="field"
                            type="email"
                            maxLength={200}
                            value={p.email}
                            onChange={(e) =>
                              update({
                                ...p,
                                email: e.target.value,
                                updates: !!e.target.value && p.updates,
                              })
                            }
                          />
                        </label>
                        <label>
                          Phone (optional)
                          <input
                            className="field"
                            type="tel"
                            maxLength={40}
                            value={p.phone}
                            onChange={(e) =>
                              update({ ...p, phone: e.target.value })
                            }
                          />
                        </label>
                        <label className="toggle">
                          <input
                            type="checkbox"
                            disabled={!p.email}
                            checked={p.updates}
                            onChange={() =>
                              update({ ...p, updates: !p.updates })
                            }
                          />
                          Send reunion updates by email
                        </label>
                        <label className="toggle">
                          <input
                            type="checkbox"
                            checked={p.directory}
                            onChange={() =>
                              update({ ...p, directory: !p.directory })
                            }
                          />
                          Include these details in the family directory
                        </label>
                      </div>
                    </details>
                  ))}
              {step === 4 &&
                (guests.length ? (
                  <>
                    <WeekendCalendar
                      available={choices}
                      top={top}
                      onToggle={(d) => {
                        if (choices.includes(d)) {
                          dates(choices.filter((x) => x !== d));
                          rank(favorites.filter((x) => x !== d));
                        } else dates([...choices, d].sort());
                        warn("");
                      }}
                    />
                    {choices.length > 1 && (
                      <>
                        <h2>Which dates do you prefer?</h2>
                        <p>
                          Tap your favorites in order. Tap again to remove a
                          rank.
                        </p>
                        {[
                          ...top,
                          ...choices.filter((d) => !top.includes(d)),
                        ].map((d) => (
                          <button
                            type="button"
                            key={d}
                            className="pick"
                            aria-pressed={top.includes(d)}
                            onClick={() => {
                              if (top.includes(d))
                                rank(top.filter((x) => x !== d));
                              else if (top.length < 3) rank([...top, d]);
                              else {
                                warn("Remove a favorite to make room.");
                                return;
                              }
                              warn("");
                            }}
                          >
                            <Star size={18} />
                            {label(d)}
                            <strong className="ml-auto">
                              {top.includes(d)
                                ? "#" + (top.indexOf(d) + 1)
                                : "+"}
                            </strong>
                          </button>
                        ))}
                      </>
                    )}
                    {choices.length === 1 && (
                      <p>
                        Your only weekend is automatically your first choice.
                      </p>
                    )}
                  </>
                ) : (
                  <p>Select attendees first, or continue without voting.</p>
                ))}
              {step === 5 && (
                <>
                  {summary}
                  <label>
                    Anything else for the organizers?
                    <textarea
                      className="field"
                      rows={3}
                      maxLength={1000}
                      value={comment}
                      onChange={(e) => note(e.target.value)}
                    />
                  </label>
                </>
              )}
            </>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="mt-4 text-red-800">
            {error}
          </p>
        )}
        <div className="actions">
          {(editor || step > 0) && (
            <button
              type="button"
              disabled={busy}
              className="text-link"
              onClick={() =>
                go(editor ? step : step === 5 && !guests.length ? 3 : step - 1)
              }
            >
              <ArrowLeft size={18} />
              {editor ? "Cancel" : "Back"}
            </button>
          )}
          <button type="submit" disabled={busy} className="primary ml-auto">
            {busy
              ? "Saving…"
              : editor
                ? "Keep relative"
                : step === 5
                  ? "Save response"
                  : step === 1 &&
                      !people.some((p) => parentRoles.includes(p.role))
                    ? "Continue without parents"
                    : "Continue"}
            <ChevronRight size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}
