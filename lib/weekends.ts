// Spring 2027 reunion weekends. Each weekend runs Friday through Sunday;
// it is stored by its Friday date (YYYY-MM-DD).
export type Weekend = { friday: string; label: string; note?: string };

const NOTES: Record<string, string> = {
  "2027-03-26": "Easter weekend",
  "2027-05-07": "Mother's Day weekend",
  "2027-05-28": "Memorial Day weekend",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function label(fri: Date): string {
  const sun = new Date(fri);
  sun.setUTCDate(sun.getUTCDate() + 2);
  const fm = MONTHS[fri.getUTCMonth()];
  const sm = MONTHS[sun.getUTCMonth()];
  return fm === sm
    ? `Fri ${fm} ${fri.getUTCDate()} – Sun ${sun.getUTCDate()}`
    : `Fri ${fm} ${fri.getUTCDate()} – Sun ${sm} ${sun.getUTCDate()}`;
}

export const WEEKENDS: Weekend[] = (() => {
  const list: Weekend[] = [];
  const d = new Date(Date.UTC(2027, 2, 5)); // Fri Mar 5, 2027
  const last = Date.UTC(2027, 4, 28); // Fri May 28, 2027
  while (d.getTime() <= last) {
    const friday = d.toISOString().slice(0, 10);
    list.push({ friday, label: label(d), note: NOTES[friday] });
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return list;
})();

export const WEEKEND_SET = new Set(WEEKENDS.map((w) => w.friday));

export const BRANCHES = [
  "Irving",
  "Jerry",
  "Calvin",
  "Clara Mae",
  "Other / friend of the family",
] as const;

export function isAdmin(email: string | undefined | null): boolean {
  if (!email) return false;
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}
