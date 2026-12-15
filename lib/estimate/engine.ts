import type { Estimate, LineResult, PriceResult, Pt, Sheet, Takeoff, TradePack } from "./types";
import { packById } from "./tradePacks";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function polyLength(p: Pt[]) {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return s;
}

export function polyArea(p: Pt[]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

/** Quantity of one takeoff in real units (ea, m, m²). Lengths and areas need a sheet scale. */
export function takeoffQty(t: Takeoff, sheet?: Sheet): number {
  if (t.kind === "count") return t.points.length;
  const sc = sheet?.scale;
  if (!sc) return 0;
  if (t.kind === "length") return polyLength(t.points) * sc;
  return polyArea(t.points) * sc * sc;
}

export function itemQty(e: Estimate, itemId: string) {
  let q = e.manualQty?.[itemId] ?? 0;
  for (const t of e.takeoffs) {
    if (t.itemId !== itemId) continue;
    q += takeoffQty(t, e.sheets.find(s => s.id === t.sheetId));
  }
  return q;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function price(e: Estimate, overrideProfit?: number): PriceResult {
  const pack = packById(e.tradeId);
  const r = e.rates;
  const lines: LineResult[] = [];

  for (const item of pack.items) {
    const tk = e.takeoffs.filter(t => t.itemId === item.id);
    const qty = itemQty(e, item.id);
    if (!tk.length && qty === 0) continue;
    const ov = e.prices[item.id] ?? {};
    const materialRate = ov.material ?? item.material;
    const labourRate = ov.labour ?? item.labour;
    const material = qty * (1 + (item.waste ?? 0)) * materialRate * r.materialFactor;
    const hours = qty * labourRate;
    const labour = hours * r.labourRate;
    const equipment = (material + labour) * (r.equipmentPct / 100);
    lines.push({
      key: item.id, itemId: item.id, name: item.name, section: item.section, phase: item.phase, unit: item.unit,
      qty, materialRate, labourRate, material, hours, labour, equipment, direct: material + labour + equipment,
      reviewCount: tk.filter(t => t.status === "review").length, extra: false,
    });
  }
  for (const x of e.extra) {
    const material = x.qty * x.material * r.materialFactor;
    const hours = x.qty * x.labour;
    const labour = hours * r.labourRate;
    const equipment = (material + labour) * (r.equipmentPct / 100);
    lines.push({
      key: x.id, name: x.name, section: x.section, phase: x.phase, unit: x.unit, qty: x.qty,
      materialRate: x.material, labourRate: x.labour, material, hours, labour, equipment,
      direct: material + labour + equipment, reviewCount: 0, extra: true,
    });
  }

  const sum = (f: (l: LineResult) => number) => lines.reduce((s, l) => s + f(l), 0);
  const material = sum(l => l.material), labour = sum(l => l.labour), hours = sum(l => l.hours), equipment = sum(l => l.equipment);
  const sub = r.sub || 0;
  const direct = material + labour + equipment + sub;
  const st = e.stack;
  const profitPct = overrideProfit ?? st.profit;

  // Overheads and contingency are applied in order; profit is a markup on total cost.
  const siteOverhead = direct * st.siteOverhead / 100;
  const companyOverhead = (direct + siteOverhead) * st.companyOverhead / 100;
  const contingency = (direct + siteOverhead + companyOverhead) * st.contingency / 100;
  const cost = direct + siteOverhead + companyOverhead + contingency;
  const loadFactor = direct > 0 ? cost / direct : 1;

  // Sections can carry their own profit; otherwise the estimate's profit applies.
  const secNames = Array.from(new Set(lines.map(l => l.section).concat(sub ? ["Sub-subcontracts"] : [])));
  let profit = 0;
  const secTmp = secNames.map(section => {
    const d = section === "Sub-subcontracts" ? sub : lines.filter(l => l.section === section).reduce((s, l) => s + l.direct, 0);
    const lab = lines.filter(l => l.section === section).reduce((s, l) => s + l.labour, 0);
    const c = d * loadFactor;
    const pp = overrideProfit ?? e.sectionProfit[section] ?? profitPct;
    const p = c * pp / 100;
    profit += p;
    return { section, direct: d, labour: lab, cost: c, profit: p };
  });
  const preBond = cost + profit;
  const bonds = preBond * st.bonds / 100;
  const priceTotal = preBond + bonds;
  const bondFactor = 1 + st.bonds / 100;
  const sections = secTmp.map(s => {
    const pr = (s.cost + s.profit) * bondFactor;
    return { section: s.section, direct: s.direct, labour: s.labour, price: pr, profit: s.profit, margin: pr > 0 ? s.profit / pr : 0 };
  });

  return {
    lines, sections, material, labour, hours, equipment, sub, direct,
    siteOverhead, companyOverhead, contingency, cost, profit, bonds, price: priceTotal,
    markupPct: cost > 0 ? profit / cost : 0,
    marginPct: priceTotal > 0 ? profit / priceTotal : 0,
    grossMarginPct: priceTotal > 0 ? (priceTotal - direct) / priceTotal : 0,
    totalMarkupPct: direct > 0 ? (priceTotal - direct) / direct : 0,
    breakEven: cost * bondFactor,
    labourShare: direct > 0 ? labour / direct : 0,
    reviewCount: e.takeoffs.filter(t => t.status === "review").length,
  };
}

/** Profit % (markup on cost) needed for a target margin on price, ignoring bonds. */
export const markupForMargin = (m: number) => (m >= 1 ? Infinity : m / (1 - m));
export const marginForMarkup = (k: number) => k / (1 + k);

export interface PhaseBar { phase: string; hours: number; days: number; startDay: number; endDay: number }

export function programme(e: Estimate, pack: TradePack = packById(e.tradeId)) {
  const pr = price(e);
  const sch = e.schedule;
  const perDay = Math.max(1, sch.crew) * Math.max(1, sch.hoursPerDay) * 0.85; // 85% productive time
  const byPhase = new Map<string, number>();
  for (const ph of pack.phases) byPhase.set(ph, 0);
  for (const l of pr.lines) byPhase.set(l.phase, (byPhase.get(l.phase) ?? 0) + l.hours);
  const bars: PhaseBar[] = [];
  let cursor = 0;
  for (const [phase, hours] of byPhase) {
    let days = hours / perDay;
    if (phase === "Mobilisation") days = Math.max(days, 2);
    if (days <= 0) continue;
    days = Math.max(1, Math.ceil(days * 2) / 2);
    const startDay = bars.length ? cursor - bars[bars.length - 1].days * sch.overlap : 0;
    const s = Math.max(0, startDay);
    bars.push({ phase, hours, days, startDay: s, endDay: s + days });
    cursor = s + days;
  }
  const totalDays = bars.reduce((m, b) => Math.max(m, b.endDay), 0);
  const weeks = totalDays / Math.max(1, sch.daysPerWeek);
  let extraCrew = 0, overtimeCost = 0;
  if (sch.gcWeeks && sch.gcWeeks > 0 && weeks > sch.gcWeeks) {
    extraCrew = Math.ceil(sch.crew * weeks / sch.gcWeeks) - sch.crew;
    // Alternative: overtime at time-and-a-half premium for the hours that do not fit
    const fitHours = sch.gcWeeks * sch.daysPerWeek * perDay;
    const short = Math.max(0, pr.hours - fitHours);
    overtimeCost = short * e.rates.labourRate * 0.5;
  }
  return { bars, totalDays, weeks, hours: pr.hours, extraCrew, overtimeCost, peakCrew: sch.crew + extraCrew };
}

export const money = (n: number, dp = 0) =>
  (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const pct = (n: number, dp = 1) => (n * 100).toFixed(dp) + "%";
export const qtyFmt = (n: number, unit: string) =>
  (unit === "ea" || unit === "ls" ? Math.round(n).toLocaleString("en-CA") : round2(n).toLocaleString("en-CA", { maximumFractionDigits: 1 })) + " " + unit;

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + Math.round(days));
  return dt.toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric" });
}

/** Working days to calendar days (5-day week → ×7/5). */
export const calDays = (workDays: number, perWeek: number) => (workDays / Math.max(1, perWeek)) * 7;
