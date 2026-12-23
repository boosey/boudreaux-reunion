import { FRIEND_BRANCH, WEEKENDS } from "@/lib/weekends";
import { personKey } from "@/lib/count-once";

export type Row = {
  id: string;
  voter: string;
  updated: string;
  coming: string[] | null;
  branch: string;
  party_size: number;
  weekends: string[];
  preferred: string[] | null;
  favorite: string | null;
  party_names: string[];
  /** Alex and Iola's grandchildren among `coming`; only used for scoring on the server. */
  boosted?: string[];
};

export /** Favorites, best first. Answers from before availability ranked every weekend they listed. */
function ranked(r: Row): string[] {
  if (r.preferred) return r.preferred.slice(0, 3);
  const all =
    r.favorite && r.weekends.includes(r.favorite)
      ? [r.favorite, ...r.weekends.filter((w) => w !== r.favorite)]
      : r.weekends;
  return all.slice(0, 3);
}

const SHADES = [
  "bg-[#0f4d3f] text-white", // 1st choice
  "bg-[#3f7f64] text-white", // 2nd choice
  "bg-[#86b99d] text-ink", // 3rd choice
  "bg-[#d9ece0] text-ink", // can come, not ranked
];
const SHADE_LABELS = ["1st choice", "2nd choice", "3rd choice", "Can come"];
const short = (friday: string) => {
  const d = new Date(friday + "T00:00:00Z");
  return { month: ["Mar", "Apr", "May"][d.getUTCMonth() - 2] ?? "", day: d.getUTCDate() };
};

/** Names and weekends only: no emails, phones, birth dates or links reach this table. */
export function WhoResponded({ rows, countedIn }: { rows: Row[]; countedIn: Map<string, string> }) {
  const byName = [...rows].sort((a, b) => a.voter.toLowerCase().localeCompare(b.voter.toLowerCase()));
  const voterOf = new Map(rows.map((r) => [r.id, r.voter]));
  const first = (n: string) => n.split(" ")[0];
  return (
    <section aria-labelledby="who-responded" className="flex flex-col gap-4">
      <h2 id="who-responded" className="font-display text-[28px] leading-tight font-medium">
        Who has responded
      </h2>
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-body" aria-label="Key">
        {SHADE_LABELS.map((l, i) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className={`inline-block h-4 w-6 rounded ${SHADES[i]}`} />
            {l}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-4 w-6 rounded border border-line bg-white" />
          Can&apos;t come
        </li>
      </ul>
      <p className="-mt-2 text-xs text-muted sm:hidden">Swipe the table sideways to see every weekend.</p>
      <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-semibold">
                Respondent
              </th>
              {WEEKENDS.map((w) => {
                const s = short(w.friday);
                return (
                  <th key={w.friday} scope="col" title={w.label} className="px-0.5 py-2 text-center text-xs font-semibold leading-tight text-muted">
                    {s.month}
                    <br />
                    <span className="text-[13px] text-ink">{s.day}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {byName.map((r) => {
              const picks = ranked(r);
              const names = r.coming ?? r.party_names;
              const selfIn = names.some((n) => personKey(n) === personKey(r.voter));
              // A newer response that includes someone replaces this one for them, so they're left out here.
              const supersededFor = (n: string) => !!r.coming && countedIn.get(personKey(n)) !== r.id;
              const others = names
                .filter((n) => personKey(n) !== personKey(r.voter) && !supersededFor(n))
                .map((n) => ({ name: n, self: false, coming: true }));
              // Every person in it is counted in a newer response: the whole response is left out.
              if (names.length > 0 && others.length === 0 && (!selfIn || supersededFor(r.voter))) return null;
              const people = [{ name: r.voter, self: true, coming: r.coming ? selfIn : true }, ...others];
              return people.map((p, i) => {
                const elsewhere = r.coming && p.coming ? countedIn.get(personKey(p.name)) : undefined;
                const counted = p.coming && (!r.coming || elsewhere === r.id);
                const note = !p.coming
                  ? "not coming"
                  : !counted && elsewhere
                    ? `counted in ${first(voterOf.get(elsewhere) ?? "another")}'s response`
                    : "";
                return (
                  <tr key={r.id + i} className={i === people.length - 1 ? "border-b border-line last:border-0" : ""}>
                    <th
                      scope="row"
                      className={`sticky left-0 z-10 bg-white py-1.5 pr-3 text-left align-middle font-normal ${p.self ? "pl-3" : "pl-7"}`}
                    >
                      <span className={`block w-[8.5rem] sm:w-auto sm:whitespace-nowrap ${p.self ? "font-semibold" : ""} ${counted ? "" : "text-muted"}`}>
                        {p.name}
                      </span>
                      {p.self && (
                        <span className="block text-xs text-muted">
                          {r.branch === FRIEND_BRANCH ? "Extended family or friend" : `${r.branch}'s branch`}
                        </span>
                      )}
                      {note && <span className="block w-[8.5rem] text-xs text-muted italic sm:w-auto sm:whitespace-nowrap">{note}</span>}
                    </th>
                    {WEEKENDS.map((w) => {
                      const rank = picks.indexOf(w.friday);
                      const can = r.weekends.includes(w.friday);
                      const shade = counted && can ? SHADES[rank < 0 ? 3 : rank] : "";
                      const what = !counted ? "" : rank >= 0 ? SHADE_LABELS[rank] : can ? "Can come" : "Can't come";
                      return (
                        <td key={w.friday} className="p-0.5">
                          <div
                            title={what ? `${p.name}, ${w.label}: ${what}` : undefined}
                            className={`relative flex h-7 min-w-8 items-center justify-center rounded ${shade || (counted ? "border border-line/70" : "bg-[#f1f1ea]")}`}
                          >
                            {shade && rank >= 0 && (
                              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-[11px] font-bold text-ink shadow-sm">
                                {rank + 1}
                              </span>
                            )}
                            {what && <span className="sr-only">{what}</span>}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              });
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Someone in more than one response is shown only under the newest one, which is the one that counts them.</p>
    </section>
  );
}
