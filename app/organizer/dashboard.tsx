"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, Search } from "lucide-react";
import EditLink from "@/components/edit-link";
import {
  sharing,parentRoles,
  describe,
  identity,
  unknown,
  type Person,
} from "@/lib/household";
import { FRIEND_BRANCH, weekendFor } from "@/lib/weekends";

type Group = {
  id: number;
  people: Person[];
  branch: string;
  connection: string;
  comment: string;
  reviewed: boolean;
  token: string;
  dates: string[];
  favorites: string[];
};
function download(name: string, rows: string[][]) {
  const escape = (s: string) =>
    '"' +
    (/^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : "") +
    s.replaceAll('"', '""') +
    '"';
  const csv = rows.map((row) => row.map(escape).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const dateLabel = (d: string) => weekendFor(d)?.label || d;
const tabs = ["Households", "Contacts", "Review", "Exports"];
export default function Dashboard({
  groups,
  review,
}: {
  groups: Group[];
  review: (form: FormData) => Promise<void>;
}) {
  const [tab, set] = useState("Households");
  const [query, search] = useState("");
  const all = groups.flatMap((g) =>
    g.people.map((p) => ({ p, g, relation: describe(p, g.people) })),
  );
  const attending = all.filter(({ p }) => p.attending);
  const contacts = all.filter(({ p }) => !p.dead);
  const { emails, directory } = sharing(all.map(({ p }) => p));
  const key = (p: Person) => p.name.toLowerCase().trim().replace(/\s+/g, " ");
  const names = new Map<string, Set<string>>();
  const personKey = (p: Person, g: Group) =>
    p.ref || "ballot-" + g.id + "-" + p.id;
  for (const { p, g } of all) {
    const set = names.get(key(p)) || new Set();
    set.add(
      p.ref || (/^self$|^guest\d+$/.test(p.id) ? personKey(p, g) : identity(p)),
    );
    names.set(key(p), set);
  }
  function flags(g: Group) {
    const reasons = new Set<string>();
    if (g.branch === unknown) reasons.add("Unknown branch");
    if (
      !g.people.some(
        (p) => p.ref.startsWith("r") || p.ref.startsWith("head-"),
      ) &&
      g.connection !== "child" &&
      g.branch !== FRIEND_BRANCH
    )
      reasons.add("Check connection to the main tree");
    for (const p of g.people) {
      if (
        !p.ref &&
        parentRoles.includes(p.role) &&
        !g.people.some((x) => x.target === p.id && parentRoles.includes(x.role))
      )
        reasons.add("Check parents of " + p.name);
      if (p.uncertain || p.role === "Unsure" || p.role === "Other")
        reasons.add("Check relationship for " + p.name);
      if ((names.get(key(p))?.size || 0) > 1)
        reasons.add("Possible duplicate · " + p.name);
      if (
        p.attending &&
        attending.some((a) => a.g !== g && key(a.p) === key(p))
      )
        reasons.add("Check attendance · " + p.name);
    }
    return [...reasons];
  }
  const pending = groups.filter((g) => !g.reviewed && flags(g).length);
  const hit = (...values: string[]) =>
    values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const visible = (tab === "Review" ? pending : groups).filter((g) =>
    hit(
      g.branch,
      ...g.people.flatMap((p) => [p.name, p.maiden, p.email, p.phone, p.role]),
    ),
  );
  const filtered = contacts.filter(({ p, g, relation }) =>
    hit(g.branch, p.name, p.maiden, p.phone, p.email, relation),
  );
  const exports = [
    {
      name: "Family directory",
      hint: "Only contacts who opted in to the shared directory.",
      rows: [["Name", "Phone", "Email"], ...directory],
    },
    {
      name: "Email list",
      hint: "Unique addresses with permission for reunion updates.",
      rows: [["Email"], ...emails.map((e) => [e])],
    },
    {
      name: "Attendance",
      hint: "Organizer use only. One row per attendee with available dates and ranked favorites.",
      rows: [
        ["Household", "Name", "Branch", "Available", "Favorites"],
        ...attending.map(({ p, g }) => [
          String(g.id),
          p.name,
          g.branch,
          g.dates.join(", "),
          g.favorites.join(", "),
        ]),
      ],
    },
    {
      name: "Genealogy",
      hint: "Private worksheet for reconciling people and relationships in Ancestry and FamilySearch. Verify before copying.",
      rows: [
        [
          "Household",
          "Name",
          "Birth name",
          "Person ID",
          "Related to ID",
          "Related to",
          "Relationship",
          "Branch",
          "Responder connection",
          "Deceased",
          "Uncertain",
          "Reviewed",
        ],
        ...all.map(({ p, g }) => {
          const target = g.people.find((t) => t.id === p.target);
          const id = (x: Person) =>
            x.ref ||
            (/^(self|guest\d+)$/.test(x.id) ? personKey(x, g) : identity(x));
          return [
            String(g.id),
            p.name,
            p.maiden,
            id(p),
            target ? id(target) : "",
            target?.name || "",
            p.role,
            g.branch,
            g.connection,
            String(p.dead),
            String(p.uncertain),
            String(g.reviewed),
          ];
        }),
      ],
    },
  ];
  return (
    <div className="desk stack">
      <div className="flex flex-wrap justify-between gap-4">
        <h1 className="font-display text-4xl">Reunion planning</h1>
        <div className="flex gap-5">
          <Link href="/results" className="text-link">
            Weekend poll
          </Link>
          <Link className="text-link" href="/tree/import">
            Import tree
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [groups.length, "Households"],
          [attending.length, "Attending"],
          [pending.length, "To review"],
          [emails.length, "Email subscribers"],
        ].map(([n, t]) => (
          <div key={t} className="rounded-2xl bg-ink p-5 text-white">
            <strong className="block font-display text-4xl">{n}</strong>
            {t}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            className="rounded-full border border-field px-4 py-3 text-sm font-semibold aria-pressed:bg-ink aria-pressed:text-white"
            aria-pressed={tab === t}
            key={t}
            onClick={() => {
              set(t);
              search("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab !== "Exports" && (
        <label className="input-icon">
          <Search size={18} />
          <input
            aria-label="Search households"
            className="field"
            placeholder="Find a name, branch, email or phone"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      )}
      {tab === "Exports" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {exports.map((x) => (
            <section key={x.name} className="rounded-2xl bg-white p-6">
              <h2>{x.name}</h2>
              <p>{x.hint}</p>
              <button
                className="text-link"
                onClick={() => download(x.name, x.rows)}
              >
                <Download size={17} /> Download CSV · {x.rows.length - 1}
              </button>
            </section>
          ))}
        </div>
      ) : tab === "Contacts" ? (
        <>
          {!filtered.length && <p>No matching contacts.</p>}
          {filtered.map(({ p, g, relation }) => (
            <div
              className="review-row flex-wrap rounded-2xl bg-white p-5"
              key={g.id + "-" + p.id}
            >
              <div>
                <strong>{p.name}</strong>
                <p>
                  {relation} · {g.branch}
                </p>
              </div>
              <div className="min-w-0">
                <p>{p.email || "No email"}</p>
                <p>{p.phone || "No phone"}</p>
                <small>
                  {p.directory ? "Directory" : "Private"} ·{" "}
                  {p.updates ? "Email updates" : "No updates"}
                </small>
              </div>
            </div>
          ))}
        </>
      ) : (
        <>
          <p>
            {tab === "Review"
              ? "Verify incomplete connections and possible duplicates with the household. Marking reviewed leaves the original information intact."
              : "Only send private links to verified household members. Each link grants full access to that response."}
          </p>
          {!visible.length && (
            <p>
              {tab === "Review"
                ? "No matching items need review."
                : "No matching households."}
            </p>
          )}
          {visible.map((g) => (
            <details key={g.id} className="contact bg-white">
              <summary className="cursor-pointer font-semibold">
                {g.people[0].name} · {g.branch} ·{" "}
                {g.people.filter((p) => p.attending).length} attending{" "}
                {g.reviewed ? "✓ Reviewed" : ""}
              </summary>
              <div className="stack pt-4">
                {flags(g).length > 0 && (
                  <div className="notice">{flags(g).join(" / ")}</div>
                )}
                {g.people.map((p) => (
                  <div key={p.id}>
                    <strong>
                      {p.name} {p.maiden && "(born " + p.maiden + ")"}
                    </strong>
                    <p>
                      {describe(p, g.people)} ·{" "}
                      {p.attending
                        ? "Attending"
                        : p.dead
                          ? "Deceased"
                          : "Not attending"}{" "}
                      {p.uncertain ? " · uncertain" : ""}
                    </p>
                    <small>
                      {p.email} {p.phone}
                    </small>
                  </div>
                ))}
                <p>Available · {g.dates.map(dateLabel).join(", ") || "None"}</p>
                <p>
                  Favorites · {g.favorites.map(dateLabel).join(", ") || "None"}
                </p>
                {g.comment && <p>{g.comment}</p>}
                <EditLink token={g.token} />
                <form action={review}>
                  <input type="hidden" name="id" value={g.id} />
                  <button className="secondary">
                    {g.reviewed ? "Reopen review" : "Mark reviewed"}
                  </button>
                </form>
              </div>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
