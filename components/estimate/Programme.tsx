"use client";
import { useMemo } from "react";
import type { Estimate, TradePack } from "@/lib/estimate/types";
import { addDays, calDays, money, programme } from "@/lib/estimate/engine";
import { Num, Stat } from "./ui";

export default function Programme({ e, pack, set }: { e: Estimate; pack: TradePack; set: (fn: (e: Estimate) => Estimate, undoable?: boolean) => void }) {
  const p = useMemo(() => programme(e, pack), [e, pack]);
  const s = e.schedule;
  const setS = (patch: Partial<Estimate["schedule"]>) => set(x => ({ ...x, schedule: { ...x.schedule, ...patch } }), true);
  const total = Math.max(1, p.totalDays);
  const weeksTicks = Math.ceil(p.totalDays / s.daysPerWeek);
  const tooLong = !!s.gcWeeks && p.weeks > s.gcWeeks;

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-[1200px]">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Duration on site" value={`${p.weeks.toFixed(1)} weeks`} sub={`${Math.ceil(p.totalDays)} working days`} />
        <Stat label="Labour" value={`${Math.round(p.hours).toLocaleString("en-CA")} h`} sub={`${(p.hours / (s.hoursPerDay * s.daysPerWeek)).toFixed(1)} crew-weeks`} />
        <Stat label="Start" value={addDays(s.start, 0)} />
        <Stat label="Finish" value={addDays(s.start, calDays(p.totalDays, s.daysPerWeek))} tone={tooLong ? "cloud" : undefined} sub={tooLong ? `Past the ${s.gcWeeks}-week window` : undefined} />
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-6 rounded border border-rule bg-paper p-4">
        <label className="col-span-2 md:col-span-1"><span className="label">Start date</span><input type="date" className="field" value={s.start} onChange={ev => ev.target.value && setS({ start: ev.target.value })} /></label>
        <label><span className="label">Crew size</span><Num className="w-full" value={s.crew} min={1} onChange={n => setS({ crew: Math.round(n) })} /></label>
        <label><span className="label">Hours a day</span><Num className="w-full" value={s.hoursPerDay} min={1} max={16} onChange={n => setS({ hoursPerDay: n })} /></label>
        <label><span className="label">Days a week</span><Num className="w-full" value={s.daysPerWeek} min={1} max={7} onChange={n => setS({ daysPerWeek: Math.round(n) })} /></label>
        <label><span className="label">Phase overlap</span><Num className="w-full" value={Math.round(s.overlap * 100)} min={0} max={80} suffix="%" onChange={n => setS({ overlap: n / 100 })} /></label>
        <label><span className="label">GC's window (weeks)</span><Num className="w-full" value={s.gcWeeks ?? 0} min={0} onChange={n => setS({ gcWeeks: n || undefined })} title="From the general contractor's tender schedule. 0 = none given." /></label>
      </div>

      <section className="rounded border border-rule bg-paper p-4 overflow-x-auto">
        <h2 className="text-lg font-semibold">Programme by phase</h2>
        <p className="text-xs text-inkSoft">Durations come from the labour hours in each phase, the crew size and 85% productive time.</p>
        <div className="mt-4 min-w-[560px]">
          <div className="grid grid-cols-[180px_minmax(0,1fr)] text-xs text-inkSoft">
            <div />
            <div className="relative h-5">
              {Array.from({ length: weeksTicks + 1 }, (_, w) => (
                <span key={w} className="absolute -translate-x-1/2" style={{ left: `${Math.min(100, (w * s.daysPerWeek / total) * 100)}%` }}>{w === 0 ? "Wk 0" : w}</span>
              ))}
            </div>
          </div>
          {p.bars.map(b => (
            <div key={b.phase} className="grid grid-cols-[180px_minmax(0,1fr)] items-center py-1.5 border-t border-rule/60">
              <div className="text-sm pr-2">{b.phase}<div className="text-xs text-inkSoft">{Math.round(b.hours)} h · {b.days} {b.days === 1 ? "day" : "days"}</div></div>
              <div className="relative h-6 bg-sheet rounded">
                {s.gcWeeks ? <div className="absolute top-0 bottom-0 border-r-2 border-dashed border-cloud" style={{ left: `${Math.min(100, (s.gcWeeks * s.daysPerWeek / Math.max(total, s.gcWeeks * s.daysPerWeek)) * 100)}%` }} /> : null}
                <div className="absolute top-1 bottom-1 rounded" style={{ left: `${(b.startDay / total) * 100}%`, width: `${Math.max(0.8, (b.days / total) * 100)}%`, background: pack.colour }} />
              </div>
            </div>
          ))}
          {!p.bars.length && <div className="py-6 text-center text-sm text-inkSoft">The programme appears once items are measured.</div>}
        </div>
      </section>

      {s.gcWeeks ? (
        <section className={`rounded border p-4 ${tooLong ? "border-cloud bg-cloudSoft/40" : "border-approve/40 bg-approve/5"}`}>
          {tooLong ? (
            <>
              <h3 className="font-semibold">To finish in {s.gcWeeks} weeks</h3>
              <ul className="mt-2 text-sm list-disc pl-5 space-y-1">
                <li>Add <b>{p.extraCrew}</b> more {p.extraCrew === 1 ? "worker" : "workers"} (peak crew {p.peakCrew}), or</li>
                <li>Work overtime: about <b>{money(p.overtimeCost)}</b> in overtime premium at time-and-a-half. This is not in the price yet; add it as a line in Pricing if you accept the window.</li>
              </ul>
            </>
          ) : <p className="text-sm">Fits the general contractor's {s.gcWeeks}-week window with {(s.gcWeeks - p.weeks).toFixed(1)} weeks to spare.</p>}
        </section>
      ) : null}
    </div>
  );
}
