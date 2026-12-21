import type { TreeBranch, TreeGeneration } from "@/lib/family";

function Stem({ on = true, height = "h-3.5" }: { on?: boolean; height?: string }) {
  return <div aria-hidden="true" className={`w-0.5 ${height} ${on ? "bg-[#D6C7B2]" : "bg-transparent"}`} />;
}

function Generations({ generations }: { generations: TreeGeneration[] }) {
  return (
    <ol className="flex w-full flex-col items-center">
      {generations.map((g, i) => (
        <li key={g.generation} className="flex w-full flex-col items-center">
          <div className="w-full rounded-[14px] border border-line bg-[#FFFBF5] p-3.5">
            <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted">{g.label}</h4>
            <ul className="flex flex-wrap gap-2">
              {g.people.map((p, j) => (
                <li
                  key={`${p.name}-${j}`}
                  className={`flex flex-col rounded-[10px] border px-3 py-2 ${
                    p.you
                      ? "border-ink bg-ink text-white"
                      : p.mine
                        ? "border-peach-line bg-white text-ink"
                        : p.record
                          ? "border-[1.5px] border-dashed border-[#8A7B67] bg-white text-ink"
                          : "border-line bg-white text-ink"
                  }`}
                >
                  <span className="text-sm font-semibold">{p.name}</span>
                  {p.tag && <span className="text-xs opacity-85">{p.tag}</span>}
                </li>
              ))}
            </ul>
          </div>
          {i < generations.length - 1 && <Stem />}
        </li>
      ))}
    </ol>
  );
}

function Root() {
  return (
    <div className="rounded-xl bg-ink px-5 py-3 text-center text-white">
      <div className="font-display text-lg font-medium">Alex &amp; Iola Boudreaux</div>
    </div>
  );
}

/** The narrow tree beside the response form: all four branches, with the chosen one opened up. */
export function TreePreview({ branches, focus }: { branches: TreeBranch[]; focus: string }) {
  const open = branches.find((b) => b.name === focus);
  const hasGens = !!open && open.generations.length > 0;
  return (
    <div className="flex flex-col items-center">
      <Root />
      <Stem height="h-[18px]" />
      <div aria-hidden="true" className="mx-[12%] self-stretch border-t-2 border-[#D6C7B2]" />
      <ul className="grid grid-cols-4 gap-1.5 self-stretch">
        {branches.map((b) => {
          const on = b.name === focus;
          return (
            <li key={b.name} className="flex flex-col items-center">
              <Stem />
              <div
                aria-current={on ? "true" : undefined}
                className={`w-full rounded-[10px] border px-1 py-2 text-center text-[13px] font-semibold ${
                  on ? "border-rust bg-rust text-white" : "border-peach-line bg-peach text-ink"
                }`}
              >
                {b.name}
              </div>
              <Stem on={on && hasGens} height="h-[18px]" />
            </li>
          );
        })}
      </ul>
      {hasGens && <Generations generations={open.generations} />}
    </div>
  );
}

/** The whole tree from everyone's answers: one column per branch. */
export function FullTree({ branches }: { branches: TreeBranch[] }) {
  return (
    <div className="flex flex-col items-center">
      <Root />
      <Stem height="h-5" />
      <div aria-hidden="true" className="hidden self-stretch border-t-2 border-[#D6C7B2] lg:mx-[12.5%] lg:block" />
      <ul className="grid w-full gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {branches.map((b) => (
          <li key={b.name} className="flex min-w-0 flex-col items-center">
            <Stem height="h-4" />
            <div className="w-full rounded-xl border border-rust bg-rust px-2 py-2.5 text-center font-semibold text-white">
              {b.name}
            </div>
            {b.generations.length > 0 ? (
              <>
                <Stem height="h-4" />
                <Generations generations={b.generations} />
              </>
            ) : (
              <p className="mt-3 w-full rounded-xl border-[1.5px] border-dashed border-[#D6C7B2] p-4 text-center text-sm text-muted">
                No one from {b.name}&apos;s branch has answered yet.
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
