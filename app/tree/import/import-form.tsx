"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { parseGedcom, type GedFile } from "@/lib/gedcom";
import { clearTree, findMatches, importTree, type Match } from "./actions";

type Source = "ancestry" | "familysearch" | "gedcom";

const SOURCES: { value: Source; label: string }[] = [
  { value: "ancestry", label: "Ancestry" },
  { value: "familysearch", label: "FamilySearch (through another program)" },
  { value: "gedcom", label: "Another program" },
];

export default function ImportForm({ treeSize }: { treeSize: number }) {
  const [source, setSource] = useState<Source>("ancestry");
  const [file, setFile] = useState<{ name: string; data: GedFile } | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [same, setSame] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, start] = useTransition();

  async function read(f: File | undefined) {
    if (!f) return;
    setMessage(null);
    setFile(null);
    setMatches([]);
    const text = await f.text();
    const data = parseGedcom(text);
    if (!data.people.length) {
      setMessage({ kind: "error", text: "We couldn't find anyone in that file. Make sure it's a GEDCOM (.ged) file." });
      return;
    }
    setFile({ name: f.name, data });
    start(async () => {
      try {
        const found = await findMatches(data.people.map((p) => ({ ref: p.ref, name: p.name, birth: p.birth })));
        setMatches(found);
        setSame(Object.fromEntries(found.map((m) => [m.ref, true])));
      } catch (e) {
        setMessage({ kind: "error", text: (e as Error).message });
      }
    });
  }

  function add() {
    if (!file) return;
    start(async () => {
      try {
        const pairs = Object.fromEntries(matches.filter((m) => same[m.ref]).map((m) => [m.ref, m.id]));
        const res = await importTree(file.data.people, pairs, source);
        if (res.error) setMessage({ kind: "error", text: res.error });
        else {
          setMessage({
            kind: "ok",
            text: `Added ${res.added} ${res.added === 1 ? "person" : "people"} to the tree${res.merged ? ` and filled in ${res.merged} who were already on it` : ""}.`,
          });
          setFile(null);
          setMatches([]);
        }
      } catch (e) {
        setMessage({ kind: "error", text: (e as Error).message });
      }
    });
  }

  function clear() {
    if (!window.confirm(`Remove all ${treeSize} people loaded from files? Responses are kept.`)) return;
    start(async () => {
      try {
        await clearTree();
        setMessage({ kind: "ok", text: "Removed everyone loaded from files." });
      } catch (e) {
        setMessage({ kind: "error", text: (e as Error).message });
      }
    });
  }

  const people = file?.data.people ?? [];
  const living = people.filter((p) => !p.dead).length;
  const byRef = new Map(people.map((p) => [p.ref, p]));

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-6 sm:p-7">
          <h2 className="font-display text-2xl font-medium">From Ancestry</h2>
          <p className="text-[15px] leading-relaxed text-body">
            Ancestry doesn&apos;t let other sites read trees directly, but the tree&apos;s owner can download it as a
            GEDCOM file:
          </p>
          <ol className="ml-5 list-decimal space-y-1.5 text-[15px] leading-relaxed text-body">
            <li>Open the tree on Ancestry and choose <strong>Tree settings</strong> from the tree&apos;s name menu.</li>
            <li>Under <strong>Manage your tree</strong>, choose <strong>Export tree</strong>.</li>
            <li>When it&apos;s ready, choose <strong>Download your GEDCOM file</strong>.</li>
          </ol>
        </section>
        <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-6 sm:p-7">
          <h2 className="font-display text-2xl font-medium">From FamilySearch</h2>
          <p className="text-[15px] leading-relaxed text-body">
            FamilySearch doesn&apos;t download its shared tree as a file itself. A FamilySearch-certified program such
            as RootsMagic or Ancestral Quest can sync the family from FamilySearch and save a GEDCOM file.
          </p>
          <p className="rounded-xl bg-[#F6F1EA] p-3.5 text-sm leading-normal text-body">
            Living people are private on FamilySearch, so mostly ancestors come through. The family fills in the
            recent generations in their responses.
          </p>
        </section>
      </div>

      <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-6 sm:p-7">
        <h2 className="font-display text-2xl font-medium">Load a GEDCOM file</h2>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 text-sm font-semibold">Where&apos;s the file from?</legend>
          <div className="flex flex-wrap gap-2">
            {SOURCES.map((s) => (
              <label key={s.value} className="relative cursor-pointer">
                <input type="radio" name="source" checked={source === s.value} onChange={() => setSource(s.value)} className="peer absolute size-px opacity-0" />
                <span className={`flex min-h-[46px] items-center rounded-full border px-[18px] text-[15px] font-semibold peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${source === s.value ? "border-rust bg-rust text-white" : "border-field bg-white text-ink hover:bg-blush"}`}>
                  {s.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            read(e.dataTransfer.files[0]);
          }}
          className="flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-[#C9A27E] bg-[#FFFBF5] p-6 text-center hover:bg-blush"
        >
          <span className="font-semibold text-rust">Choose a .ged file or drop it here</span>
          <span className="text-sm text-muted">{file ? file.name : "The file is read in your browser, then added after you check it below."}</span>
          <input type="file" accept=".ged,.gedcom,text/plain" onChange={(e) => read(e.target.files?.[0])} className="sr-only" />
        </label>
      </section>

      {file && (
        <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-6 sm:p-7">
          <h2 className="font-display text-2xl font-medium">Check before it goes on the tree</h2>
          <dl className="flex flex-wrap gap-8">
            <div><dt className="text-sm text-muted">People</dt><dd className="font-display text-[28px] font-medium">{people.length}</dd></div>
            <div><dt className="text-sm text-muted">Families</dt><dd className="font-display text-[28px] font-medium">{file.data.families}</dd></div>
            <div><dt className="text-sm text-muted">Living</dt><dd className="font-display text-[28px] font-medium">{living}</dd></div>
            <div><dt className="text-sm text-muted">Possibly already on the tree</dt><dd className="font-display text-[28px] font-medium">{busy && !matches.length ? "…" : matches.length}</dd></div>
          </dl>

          {matches.length > 0 && (
            <div className="flex flex-col gap-3">
              <h3 className="font-semibold">Possible duplicates</h3>
              <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
                {matches.map((m) => {
                  const p = byRef.get(m.ref);
                  return (
                    <li key={m.ref} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <span className="text-[15px]">
                        <strong>{p?.name}</strong>
                        {p?.birth && <span className="text-muted"> · born {p.birth}</span>}
                        <span className="text-muted"> in the file, and </span>
                        <strong>{m.name}</strong>
                        {m.birth && <span className="text-muted"> · born {m.birth}</span>}
                        <span className="text-muted"> on the tree</span>
                      </span>
                      <span className="flex gap-1.5" role="group" aria-label={`Is ${p?.name} the same person?`}>
                        {[true, false].map((v) => (
                          <button
                            key={String(v)}
                            type="button"
                            aria-pressed={same[m.ref] === v}
                            onClick={() => setSame({ ...same, [m.ref]: v })}
                            className={`min-h-11 rounded-[10px] border px-3.5 text-sm font-semibold ${same[m.ref] === v ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-blush"}`}
                          >
                            {v ? "Same person" : "Different people"}
                          </button>
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={add} disabled={busy} className="min-h-[54px] rounded-xl bg-rust px-8 font-semibold text-white hover:bg-rust-dark disabled:opacity-60">
              {busy ? "Working…" : "Add to the family tree"}
            </button>
            <button type="button" onClick={() => setFile(null)} className="min-h-11 text-[15px] font-semibold text-rust hover:text-rust-dark">
              Choose a different file
            </button>
          </div>
        </section>
      )}

      {message && (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "rounded-lg border border-red-800/20 bg-red-50 px-3 py-2 text-[15px] text-red-800" : "font-semibold text-moss-dark"}>
          {message.text}{" "}
          {message.kind === "ok" && <Link href="/tree" className="text-rust underline hover:text-rust-dark">See the family tree</Link>}
        </p>
      )}

      {treeSize > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-7">
          <p className="max-w-[560px] text-sm text-muted">
            Loaded the wrong file? You can remove everyone loaded from files and start again. Responses are kept.
          </p>
          <button type="button" onClick={clear} disabled={busy} className="min-h-11 rounded-[10px] border border-[#8A3B12] px-4 text-sm font-semibold text-[#8A3B12] hover:bg-red-50 disabled:opacity-60">
            Remove loaded people
          </button>
        </section>
      )}
    </div>
  );
}
