"use client";
import { useEffect, useState, type ReactNode } from "react";

/** Number input that lets people type freely and commits a number on blur / Enter. */
export function Num({ value, onChange, step = 1, min, max, className = "", suffix, prefix, id, title }: {
  value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number;
  className?: string; suffix?: string; prefix?: string; id?: string; title?: string;
}) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => { setTxt(String(Math.round(value * 1000) / 1000)); }, [value]);
  const commit = () => {
    let n = parseFloat(txt.replace(/[$,%\s]/g, ""));
    if (!isFinite(n)) n = value;
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    if (n !== value) onChange(n); else setTxt(String(value));
  };
  return (
    <span className={`inline-flex items-center rounded border border-rule bg-paper focus-within:border-ink ${className}`} title={title}>
      {prefix && <span className="pl-2 text-xs text-inkSoft">{prefix}</span>}
      <input id={id} inputMode="decimal" className="w-full min-w-0 bg-transparent px-2 py-1 text-sm tabular-nums outline-none"
        value={txt} step={step}
        onChange={e => setTxt(e.target.value)} onBlur={commit}
        onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      {suffix && <span className="pr-2 text-xs text-inkSoft">{suffix}</span>}
    </span>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>;
}

/** Two-step delete: first click arms, second confirms. No browser dialogs. */
export function ConfirmButton({ onConfirm, children, className = "btn", armedLabel = "Click again to delete" }: {
  onConfirm: () => void; children: ReactNode; className?: string; armedLabel?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  return (
    <button type="button" className={`${className} ${armed ? "!border-cloud !text-cloud" : ""}`}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? armedLabel : children}
    </button>
  );
}

export function Badge({ children, tone = "ink" }: { children: ReactNode; tone?: "ink" | "cloud" | "approve" | "amber" }) {
  const c = { ink: "bg-ink/10 text-ink", cloud: "bg-cloudSoft text-cloud", approve: "bg-approve/10 text-approve", amber: "bg-amber/10 text-amber" }[tone];
  return <span className={`pill ${c}`}>{children}</span>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "cloud" | "approve" | "amber" }) {
  const c = tone === "cloud" ? "text-cloud" : tone === "approve" ? "text-approve" : tone === "amber" ? "text-amber" : "";
  return (
    <div className="rounded border border-rule bg-paper p-3 min-w-0">
      <div className="text-xs text-inkSoft">{label}</div>
      <div className={`text-xl font-semibold tabular-nums mt-0.5 ${c}`}>{value}</div>
      {sub && <div className="text-xs text-inkSoft mt-0.5">{sub}</div>}
    </div>
  );
}
