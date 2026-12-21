"use client";

import { WEEKENDS, WEEKEND_SET, weekendFor } from "@/lib/weekends";

const DAY = 86_400_000;
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ORDINALS = ["1st", "2nd", "3rd"];
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

type Week = { start: number; days: { n: number; out: boolean }[]; friday: string };
type Month = { year: number; month: number; weeks: Week[] };

// Monday-first weeks, so each Friday–Sunday sits together at the end of a row.
const MONTHS: Month[] = (() => {
  const first = new Date(WEEKENDS[0].friday + "T00:00:00Z");
  const last = new Date(WEEKENDS[WEEKENDS.length - 1].friday + "T00:00:00Z");
  const months: Month[] = [];
  for (let y = first.getUTCFullYear(), m = first.getUTCMonth(); y < last.getUTCFullYear() || (y === last.getUTCFullYear() && m <= last.getUTCMonth()); m === 11 ? (y++, (m = 0)) : m++) {
    const start1 = Date.UTC(y, m, 1);
    const endN = Date.UTC(y, m + 1, 0);
    const start = start1 - ((new Date(start1).getUTCDay() + 6) % 7) * DAY;
    const end = endN + (6 - ((new Date(endN).getUTCDay() + 6) % 7)) * DAY;
    const weeks: Week[] = [];
    for (let t = start; t <= end; t += 7 * DAY) {
      weeks.push({
        start: t,
        friday: iso(t + 4 * DAY),
        days: Array.from({ length: 7 }, (_, i) => {
          const d = new Date(t + i * DAY);
          return { n: d.getUTCDate(), out: d.getUTCMonth() !== m };
        }),
      });
    }
    months.push({ year: y, month: m, weeks });
  }
  return months;
})();

export default function WeekendCalendar({ picks, onToggle }: { picks: string[]; onToggle: (friday: string) => void }) {
  return (
    <div className="grid gap-10 rounded-[18px] border border-line bg-white p-5 sm:p-8 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
      {MONTHS.map((m) => (
        <div key={`${m.year}-${m.month}`} className="flex flex-col gap-2.5">
          <h3 className="mb-1.5 font-display text-2xl font-medium">
            {MONTH_NAMES[m.month]} <span className="text-lg text-faint">{m.year}</span>
          </h3>
          <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">
            <div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div>
            <div className="text-rust">Fri</div><div className="text-rust">Sat</div><div className="text-rust">Sun</div>
          </div>
          {m.weeks.map((w) => {
            const open = WEEKEND_SET.has(w.friday);
            const rank = picks.indexOf(w.friday);
            const on = rank >= 0;
            const info = weekendFor(w.friday);
            return (
              <div key={w.start} className="grid grid-cols-7 gap-1">
                {w.days.slice(0, 4).map((d, i) => (
                  <div key={i} aria-hidden="true" className={`flex h-[46px] items-center justify-center text-sm ${d.out ? "text-faint" : "text-body"}`}>
                    {d.n}
                  </div>
                ))}
                {open && info ? (
                  <button
                    type="button"
                    onClick={() => onToggle(w.friday)}
                    aria-pressed={on}
                    aria-label={`${info.label}${info.note ? `, ${info.note}` : ""}${on ? `, your ${ORDINALS[rank]} choice` : ""}`}
                    className={`relative col-span-3 grid h-[46px] cursor-pointer grid-cols-3 items-center rounded-xl border transition-shadow hover:shadow-[0_0_0_2px_#9A4A16] motion-reduce:transition-none ${
                      on ? "border-rust bg-rust text-white" : "border-peach-line bg-peach text-ink"
                    }`}
                  >
                    {w.days.slice(4).map((d, i) => (
                      <span
                        key={i}
                        className={`text-[15px] font-semibold ${d.out ? (on ? "text-[#F1D3BC]" : "text-[#7A6955]") : ""}`}
                      >
                        {d.n}
                      </span>
                    ))}
                    {on && (
                      <span className="absolute -top-2.5 -right-1.5 flex h-5 min-w-[30px] items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-semibold text-white">
                        {ORDINALS[rank]}
                      </span>
                    )}
                    {info.note && (
                      <span aria-hidden="true" className={`absolute bottom-[5px] left-1/2 -ml-0.5 size-[5px] rounded-full ${on ? "bg-white" : "bg-moss"}`} />
                    )}
                  </button>
                ) : (
                  w.days.slice(4).map((d, i) => (
                    <div key={i + 4} aria-hidden="true" className="flex h-[46px] items-center justify-center text-sm text-faint">
                      {d.n}
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
