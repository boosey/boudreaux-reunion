"use client";

import { Check } from "lucide-react";
import { WEEKENDS } from "@/lib/weekends";

// Group by Friday so a weekend spanning two months appears only once.
const months = Object.groupBy(WEEKENDS, ({ friday }) => friday.slice(0, 7));
const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "long",
  timeZone: "UTC",
});

export default function WeekendCalendar({
  available,
  top,
  onToggle,
}: {
  available: string[];
  top: string[];
  onToggle: (friday: string) => void;
}) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2 min-[1280px]:grid-cols-3">
      {Object.entries(months).map(([month, weekends]) => (
        <fieldset
          key={month}
          className="min-w-0 rounded-2xl border border-line bg-white p-4"
        >
          <legend className="sr-only">{month}</legend>
          <h3 className="mb-4 flex items-center justify-between px-2 font-display text-2xl">
            {monthLabel.format(new Date(month + "-01"))}
            <span className="font-sans text-sm text-muted">
              {weekends?.filter((w) => available.includes(w.friday)).length}{" "}
              selected
            </span>
          </h3>
          <div className="grid gap-2">
            {weekends?.map(({ friday, label, note }) => {
              const selected = available.includes(friday);
              const rank = top.indexOf(friday);
              return (
                <button
                  key={friday}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggle(friday)}
                  className="group flex min-h-16 items-center gap-3 rounded-xl border border-line px-2 py-2 text-left text-[15px] font-semibold hover:bg-sage aria-pressed:border-rust aria-pressed:bg-rust aria-pressed:text-white"
                >
                  <span
                    aria-hidden
                    className="grid size-5 shrink-0 place-items-center rounded-md border border-field bg-white text-rust"
                  >
                    {selected && <Check size={16} strokeWidth={3} />}
                  </span>
                  <span>
                    {label.replace("Fri ", "").replace("Sun ", "")}
                    {note && (
                      <small className="block font-normal">{note}</small>
                    )}
                  </span>
                  {rank >= 0 && (
                    <span className="ml-auto rounded-full bg-paper px-2 py-1 text-xs text-ink">
                      {["1st", "2nd", "3rd"][rank]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
