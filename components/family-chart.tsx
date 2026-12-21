"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { Chart, ChartFamily, ChartPerson } from "@/lib/chart";
import { FAMILY_BRANCHES, type FamilyBranch } from "@/lib/family";

function Card({ p }: { p: ChartPerson }) {
  const tone = p.you
    ? "border-ink bg-ink text-white"
    : p.mine
      ? "border-rust bg-white text-ink shadow-[inset_0_0_0_1px_#9A4A16]"
      : p.dead
        ? "border-line bg-[#F6F1EA] text-body"
        : "border-line bg-white text-ink";
  return (
    <div data-you={p.you ? "" : undefined} className={`relative flex w-[124px] flex-col justify-center rounded-[10px] border px-2.5 py-2 text-center ${tone}`}>
      <span className="text-[13px] leading-tight font-semibold [overflow-wrap:anywhere]">{p.name}</span>
      {(p.years || p.you) && (
        <span className={`mt-0.5 text-[11px] ${p.you ? "text-white/85" : "text-muted"}`}>{p.you ? "You" : p.years}</span>
      )}
      {p.responded && !p.you && (
        <span title="Included in a response" className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-moss text-white">
          <svg aria-hidden="true" width="9" height="9" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
          <span className="sr-only">, included in a response</span>
        </span>
      )}
    </div>
  );
}

function Family({ f }: { f: ChartFamily }) {
  return (
    <li>
      <div className="flex items-stretch">
        <Card p={f.person} />
        {f.spouses.map((s) => (
          <div key={s.key} className="flex items-stretch">
            <span aria-hidden="true" className="h-0.5 w-3 self-center bg-[#B9A68D]" />
            <span className="sr-only">married to</span>
            <Card p={s} />
          </div>
        ))}
      </div>
      {f.children.length > 0 && (
        <ul aria-label={`Children of ${[f.person, ...f.spouses].map((p) => p.name).join(" and ")}`}>
          {f.children.map((c) => (
            <Family key={c.person.key} f={c} />
          ))}
        </ul>
      )}
    </li>
  );
}

const STEPS = [0.5, 0.6, 0.75, 0.9, 1, 1.15, 1.3];

/** A zoomable family tree chart. With `focus`, shows just that branch under Alex and Iola. */
export function FamilyChart({
  chart,
  focus,
  filters = true,
  height,
  minZoom = STEPS[0],
}: {
  chart: Chart;
  focus?: string;
  filters?: boolean;
  height?: string;
  minZoom?: number;
}) {
  const [branch, setBranch] = useState<FamilyBranch | "">("");
  const shown = (focus ?? branch) as FamilyBranch | "";
  const sub = shown && chart.heads[shown] ? chart.root.children.find((c) => c.person.key === chart.heads[shown]) : undefined;
  const top = sub ?? chart.root;

  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const fit = useCallback(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    const natural = i.getBoundingClientRect().width / zoomRef.current;
    const z = Math.min(1, (b.clientWidth - 8) / natural);
    setZoom(Math.max(minZoom, Math.floor(z * 100) / 100));
  }, [minZoom]);

  // Fit the whole chart when it first shows and whenever the branch changes.
  useLayoutEffect(fit, [fit, shown, chart]);
  // After fitting, bring the viewer's own card into view, or center the chart.
  const hasYou = JSON.stringify(chart.root).includes('"you":true');
  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const you = b.querySelector<HTMLElement>("[data-you]");
    if (you) {
      const br = b.getBoundingClientRect();
      const yr = you.getBoundingClientRect();
      b.scrollLeft += yr.left + yr.width / 2 - (br.left + br.width / 2);
      b.scrollTop += yr.top + yr.height / 2 - (br.top + br.height / 2);
    } else b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2;
  }, [zoom, shown, hasYou]);

  // Drag with a mouse to move around a big chart, like a map.
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !box.current) return;
    drag.current = { x: e.clientX, y: e.clientY, left: box.current.scrollLeft, top: box.current.scrollTop };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !box.current) return;
    box.current.scrollLeft = d.left - (e.clientX - d.x);
    box.current.scrollTop = d.top - (e.clientY - d.y);
  };
  const endDrag = () => {
    drag.current = null;
  };

  const step = (dir: 1 | -1) => {
    const next = dir > 0 ? STEPS.find((s) => s > zoom + 0.001) : [...STEPS].reverse().find((s) => s < zoom - 0.001);
    if (next) setZoom(next);
  };

  const btn = "flex size-10 items-center justify-center rounded-[10px] border border-line bg-white text-lg font-semibold hover:bg-blush disabled:opacity-40";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {filters && !focus ? (
          <div role="group" aria-label="Show a branch" className="flex flex-wrap gap-1.5">
            {(["", ...FAMILY_BRANCHES] as const).map((b) => (
              <button
                key={b || "all"}
                type="button"
                aria-pressed={branch === b}
                onClick={() => setBranch(b)}
                className={`flex min-h-10 items-center rounded-full px-4 text-sm ${branch === b ? "bg-ink font-semibold text-white" : "border border-line text-body hover:bg-blush"}`}
              >
                {b ? `${b}'s branch` : "Whole family"}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button type="button" className={btn} onClick={() => step(-1)} disabled={zoom <= STEPS[0]} aria-label="Zoom out">−</button>
          <button type="button" className={btn} onClick={() => step(1)} disabled={zoom >= STEPS[STEPS.length - 1]} aria-label="Zoom in">+</button>
          <button type="button" className="flex min-h-10 items-center rounded-[10px] border border-line bg-white px-3 text-sm font-semibold hover:bg-blush" onClick={fit}>
            Fit
          </button>
        </div>
      </div>
      <div
        ref={box}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        className="cursor-grab overflow-auto rounded-[14px] border border-line bg-[#FFFBF5] p-1 select-none active:cursor-grabbing"
        style={{ maxHeight: height ?? "75vh" }}
      >
        <div ref={inner} className="ft mx-auto w-max px-4 py-5" style={{ zoom }}>
          {sub && (
            <div className="flex flex-col items-center">
              <div className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-semibold text-white">
                {[chart.root.person, ...chart.root.spouses].map((p) => p.name.split(" ")[0]).join(" & ")} Boudreaux
              </div>
              <span aria-hidden="true" className="h-5 w-0.5 bg-[#B9A68D]" />
            </div>
          )}
          <ul>
            <Family f={top} />
          </ul>
        </div>
      </div>
    </div>
  );
}
