"use client";

import { useState } from "react";
import { WEEKENDS, WEEKEND_SET, weekendFor } from "@/lib/weekends";

const DAY = 86_400_000;
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ORDINALS = ["1st", "2nd", "3rd"];
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

// One Monday-first row. Days outside the month are null, so a month never
// shows another month's dates.
type Row = { monday: number; days: (number | null)[]; friday: string };
type Month = { year: number; month: number; rows: Row[]; splits: string[] };

const MONTHS: Month[] = (() => {
  const first = new Date(WEEKENDS[0].friday + "T00:00:00Z");
  const lastSunday = new Date(Date.parse(WEEKENDS[WEEKENDS.length - 1].friday + "T00:00:00Z") + 2 * DAY);
  const months: Month[] = [];
  let y = first.getUTCFullYear();
  let m = first.getUTCMonth();
  while (y < lastSunday.getUTCFullYear() || (y === lastSunday.getUTCFullYear() && m <= lastSunday.getUTCMonth())) {
    const start = Date.UTC(y, m, 1);
    const end = Date.UTC(y, m + 1, 0);
    const rows: Row[] = [];
    const splits: string[] = [];
    for (let monday = start - ((new Date(start).getUTCDay() + 6) % 7) * DAY; monday <= end; monday += 7 * DAY) {
      const days = Array.from({ length: 7 }, (_, i) => {
        const t = monday + i * DAY;
        return t >= start && t <= end ? new Date(t).getUTCDate() : null;
      });
      const friday = iso(monday + 4 * DAY);
      const inMonth = days.slice(4).filter((d) => d !== null).length;
      if (WEEKEND_SET.has(friday) && inMonth > 0 && inMonth < 3) splits.push(friday);
      rows.push({ monday, days, friday });
    }
    months.push({ year: y, month: m, rows, splits });
    if (m === 11) {
      y++;
      m = 0;
    } else m++;
  }
  return months;
})();

function splitCaption(friday: string, month: number) {
  const w = weekendFor(friday)!;
  const friMonth = new Date(friday + "T00:00:00Z").getUTCMonth();
  const sunMonth = new Date(Date.parse(friday + "T00:00:00Z") + 2 * DAY).getUTCMonth();
  return friMonth === month
    ? `${w.label} continues into ${MONTH_NAMES[sunMonth]}.`
    : `${w.label} starts in ${MONTH_NAMES[friMonth]}.`;
}

export default function WeekendCalendar({
  available,
  top,
  onToggle,
}: {
  available: string[];
  top: string[];
  onToggle: (friday: string) => void;
}) {
  // Both halves of a weekend that crosses months light up together.
  const [hovered, setHovered] = useState("");
  return (
    <div className="grid gap-10 rounded-[18px] border border-line bg-white p-3 sm:p-8 [grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr))]">
      {MONTHS.map((m) => (
        <div key={`${m.year}-${m.month}`} className="flex flex-col gap-2.5">
          <h3 className="mb-1.5 font-display text-2xl font-medium">
            {MONTH_NAMES[m.month]} <span className="text-lg text-faint">{m.year}</span>
          </h3>
          <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">
            <div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div>
            <div className="text-rust">Fri</div><div className="text-rust">Sat</div><div className="text-rust">Sun</div>
          </div>
          {m.rows.map((r) => {
            const weekend = r.days.slice(4);
            const firstIn = weekend.findIndex((d) => d !== null);
            const count = weekend.filter((d) => d !== null).length;
            const info = WEEKEND_SET.has(r.friday) && count > 0 ? weekendFor(r.friday) : undefined;
            const rank = top.indexOf(r.friday);
            const on = available.includes(r.friday);
            const split = count < 3;
            // Friday is in this month: the weekend carries on past the right edge.
            const startsHere = firstIn === 0;
            return (
              <div key={r.monday} className="grid grid-cols-7 gap-1">
                {r.days.map((d, i) =>
                  info && i >= 4 && d !== null ? null : (
                    <div
                      key={i}
                      aria-hidden="true"
                      className={`flex h-[46px] items-center justify-center text-sm ${i >= 4 ? "text-faint" : "text-body"}`}
                    >
                      {d ?? ""}
                    </div>
                  ),
                )}
                {info && (
                  <button
                    type="button"
                    onClick={() => onToggle(r.friday)}
                    onMouseEnter={() => setHovered(r.friday)}
                    onMouseLeave={() => setHovered("")}
                    onFocus={() => setHovered(r.friday)}
                    onBlur={() => setHovered("")}
                    aria-pressed={on}
                    aria-label={`${info.label}${info.note ? `, ${info.note}` : ""}${rank >= 0 ? `, your ${ORDINALS[rank]} choice` : ""}`}
                    style={{ gridColumn: `${5 + firstIn} / span ${count}`, gridRow: 1 }}
                    className={`relative grid h-[46px] cursor-pointer items-center border transition-shadow hover:shadow-[0_0_0_2px_#126251] motion-reduce:transition-none ${hovered === r.friday ? "shadow-[0_0_0_2px_#126251]" : ""} ${
                      on ? "border-rust bg-rust text-white" : "border-peach-line bg-peach text-ink"
                    } ${
                      !split
                        ? "rounded-xl"
                        : startsHere
                          ? `rounded-l-xl border-r-2 [border-right-style:dashed] ${on ? "border-r-[#cfe6dc]" : "border-r-[#8A7B67]"}`
                          : `rounded-r-xl border-l-2 [border-left-style:dashed] ${on ? "border-l-[#cfe6dc]" : "border-l-[#8A7B67]"}`
                    }`}
                  >
                    <span className="grid h-full items-center" style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}>
                      {weekend
                        .filter((d) => d !== null)
                        .map((d) => (
                          <span key={d} className="text-center text-[15px] font-semibold">
                            {d}
                          </span>
                        ))}
                    </span>
                    {rank >= 0 && startsHere && (
                      <span className="absolute -top-2.5 -right-1.5 flex h-5 min-w-[30px] items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-semibold text-white">
                        {ORDINALS[rank]}
                      </span>
                    )}
                    {info.note && (
                      <span aria-hidden="true" className={`absolute bottom-[5px] left-1/2 -ml-0.5 size-[5px] rounded-full ${on ? "bg-white" : "bg-moss"}`} />
                    )}
                  </button>
                )}
              </div>
            );
          })}
          {m.splits.map((f) => (
            <p key={f} className="text-[13px] leading-snug text-muted">
              <span aria-hidden="true" className="mr-1.5 inline-block h-3 w-4 rounded-sm border-2 border-dashed border-[#8A7B67] align-[-1px]" />
              {splitCaption(f, m.month)} Tapping either part marks all three days.
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
