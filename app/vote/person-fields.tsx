"use client";
import { FAMILY_BRANCHES } from "@/lib/family";
import { useState } from "react";
import { Check, Search, Unlink } from "lucide-react";
import { identity, roles, type Match, type Person } from "@/lib/household";

export function PersonFields({
  p,
  people,
  records,
  change,
}: {
  p: Person;
  people: Person[];
  records: Match[];
  change: (p: Person) => void;
}) {
  const [manual, setManual] = useState(false);
  const [browse, setBrowse] = useState("");
  const self = p.role === "Self";
  const current = records.find((m) => m.ref === p.ref);
  const query = p.name.trim().toLowerCase();
  const used = new Set(people.filter((x) => x.id !== p.id).map(identity));
  const hits =
    !manual && !p.ref && (query.length > 1 || browse)
      ? records
          .filter(
            (m) =>
              (!browse || m.branch === browse) &&
              !(self && m.dead) &&
              !used.has(m.ref) &&
              m.ref !== "u" + p.id &&
              query
                .split(/\s+/)
                .every((word) =>
                  (m.name + " " + m.maiden).toLowerCase().includes(word),
                ),
          )
          .slice(0, browse ? 50 : 6)
      : [];
  const reset = {
    attending: false,
    phone: "",
    email: "",
    updates: false,
    directory: false,
  };
  return (
    <div className="stack">
      {!self && (
        <label>
          Relationship to {people.find((x) => x.id === p.target)?.name}
          <select
            className="field"
            value={p.role}
            onChange={(e) => change({ ...p, role: e.target.value })}
          >
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        {self ? "Your full name" : "Full name"}
        <span className="input-icon">
          <Search size={19} />
          <input
            className="field"
            placeholder="Search or enter a new name"
            maxLength={100}
            autoComplete="off"
            value={p.name}
            onChange={(e) => {
              setManual(false);
              change({ ...p, name: e.target.value });
            }}
          />
        </span>
      </label>
      {self && !p.ref && (
        <details className="browse">
          <summary>Find me by family branch</summary>
          <div className="flex flex-wrap gap-2 pt-3">
            {["", ...FAMILY_BRANCHES].map((b) => (
              <button
                key={b}
                type="button"
                className="rounded-full border border-field px-3 py-2 aria-pressed:bg-ink aria-pressed:text-white"
                aria-pressed={browse === b}
                onClick={() => {
                  setBrowse(b);
                  setManual(false);
                }}
              >
                {b || "All"}
              </button>
            ))}
          </div>
        </details>
      )}
      {browse && !hits.length && !p.ref && (
        <p>No match in this branch. You can still use your own name.</p>
      )}
      {hits.length > 0 && (
        <div className="matches">
          <small>Is one of these the right person?</small>
          {hits.map((m) => (
            <button
              type="button"
              key={m.ref}
              onClick={() =>
                change({
                  ...p,
                  ...(m.dead ? reset : {}),
                  name: m.name,
                  maiden: m.maiden,
                  ref: m.ref,
                  dead: m.dead,
                })
              }
            >
              <span>
                {m.name}
                <small>
                  {[
                    m.maiden && "née " + m.maiden,
                    m.branch,
                    m.context && "Parents · " + m.context,
                    m.dead && "Deceased",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <span>Choose</span>
            </button>
          ))}
          <button type="button" onClick={() => setManual(true)}>
            Different person — use the name I typed
          </button>
        </div>
      )}
      {p.ref && (
        <div className="notice">
          <Check size={18} />
          {current
            ? "Linked to " + current.name + (current.name!==p.name?" · Name correction for review":"")
            : "Original record missing"}{" "}
          <small>Unlink to choose a different person. Correcting a name here leaves the original tree intact.</small>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setManual(true);
              change({ ...p, ref: "" });
            }}
          >
            <Unlink size={15} /> Unlink
          </button>
        </div>
      )}
      <label>
        Birth or maiden name <small>Optional</small>
        <input
          className="field"
          value={p.maiden}
          maxLength={100}
          onChange={(e) => change({ ...p, maiden: e.target.value })}
        />
      </label>
      {!self && (
        <>
          <label className="toggle">
            <input
              type="checkbox"
              checked={p.dead}
              disabled={!!p.ref}
              onChange={(e) =>
                change({
                  ...p,
                  ...(e.target.checked ? reset : {}),
                  dead: e.target.checked,
                })
              }
            />
            Deceased
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={p.uncertain}
              onChange={(e) => change({ ...p, uncertain: e.target.checked })}
            />
            I’m unsure about this relationship
          </label>
        </>
      )}
    </div>
  );
}
