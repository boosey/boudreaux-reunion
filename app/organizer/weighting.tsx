import { DEFAULT_GRANDCHILD_WEIGHT, MAX_WEIGHT, MIN_WEIGHT } from "@/lib/weighting";

/** The organizer's grandchild multiplier for ranking weekends. */
export default function Weighting({ weight, save }: { weight: number; save: (form: FormData) => Promise<void> }) {
  return (
  <section aria-labelledby="weighting" className="desk">
    <div className="rounded-2xl bg-white p-6">
      <h2 id="weighting" className="font-display text-2xl">Weekend weighting</h2>
      <p className="mt-1 text-sm text-muted">
        When weekends are ranked on Results, each of Alex and Iola&apos;s grandchildren (the first cousins) counts as this
        many people. 1 means no extra weight. Headcounts stay real. Default {DEFAULT_GRANDCHILD_WEIGHT}.
      </p>
      <form action={save} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Grandchild multiplier
          <input
            name="weight"
            type="number"
            inputMode="decimal"
            min={MIN_WEIGHT}
            max={MAX_WEIGHT}
            step="0.05"
            defaultValue={weight}
            required
            className="field w-32"
          />
        </label>
        <button className="primary">Save</button>
      </form>
    </div>
  </section>
  );
}
