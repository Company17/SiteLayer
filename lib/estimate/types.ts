// SiteLayer Estimate — data model.
// Sheet coordinates are "sheet units": PDF points for PDF pages, pixels for images/SVGs.
// A sheet's `scale` converts sheet units to metres.

export type Measure = "count" | "length" | "area" | "lump";
export type Unit = "ea" | "m" | "m²" | "ls";

export interface PackItem {
  id: string;
  name: string;
  measure: Measure;
  unit: Unit;
  material: number;   // $ per unit (CAD), supply only
  labour: number;     // labour hours per unit
  waste?: number;     // fraction added to material quantity, e.g. 0.05
  section: string;
  phase: string;
  hint?: string;      // what the item looks like on a drawing (used by AI takeoff)
}

export interface TradePack {
  id: string;
  name: string;
  short: string;
  colour: string;
  sections: string[];
  phases: string[];
  items: PackItem[];
  inclusions: string[];
  exclusions: string[];
  assumptions: string[];
  designChecks: string[];
  crew: number;
}

export type Pt = [number, number];

export interface Sheet {
  id: string;
  fileId: string;      // key in the file store
  fileName: string;
  page: number;        // 1-based page for PDFs, 1 for images
  name: string;        // e.g. "M-101 Level 1 HVAC"
  width: number;       // sheet units
  height: number;
  scale?: number;      // metres per sheet unit
  scaleLabel?: string;
}

export interface Takeoff {
  id: string;
  sheetId: string;
  itemId: string;
  kind: "count" | "length" | "area";
  points: Pt[];
  source: "manual" | "ai";
  status: "ok" | "review";
  confidence?: number; // 0–1, AI only
  note?: string;
}

export interface ExtraLine {
  id: string;
  name: string;
  section: string;
  phase: string;
  unit: Unit;
  qty: number;
  material: number;
  labour: number;
}

export interface Rates {
  labourRate: number;     // $ per hour, loaded (wages, benefits, burden)
  materialFactor: number; // multiplier on pack material prices (1 = as listed)
  equipmentPct: number;   // % of material + labour
  sub: number;            // $ lump sum of sub-subcontracts
}

export interface CostStack {
  siteOverhead: number;    // % of direct cost
  companyOverhead: number; // %
  contingency: number;     // %
  profit: number;          // % markup on cost
  bonds: number;           // % of price before bonds (bonds + insurance)
}

export type ScopeKind = "inclusion" | "exclusion" | "assumption" | "clarification" | "risk";

export interface ScopeItem {
  id: string;
  kind: ScopeKind;
  text: string;
  source: string; // "Trade pack", "Spec 23 05 00", "Manual" …
}

export interface ReviewIssue {
  id: string;
  type: "missing" | "conflict" | "constructability" | "value" | "check";
  title: string;
  detail: string;
  rfi?: string;
  status: "open" | "resolved" | "n/a";
  source: string;
}

export interface Schedule {
  start: string;      // YYYY-MM-DD
  crew: number;
  hoursPerDay: number;
  daysPerWeek: number;
  overlap: number;    // 0–0.8 fraction phases overlap
  gcWeeks?: number;   // general contractor's window, if given
}

export interface Proposal {
  company: string;
  contact: string;
  phone: string;
  email: string;
  validity: number;   // days
  detail: "lump" | "sections" | "lines";
  showProgramme: boolean;
  intro: string;
  terms: string;
}

export interface Estimate {
  id: string;
  name: string;
  client: string;     // general contractor
  owner: string;      // project owner
  location: string;
  due: string;
  tradeId: string;
  status: "draft" | "submitted" | "won" | "lost";
  created: string;
  sheets: Sheet[];
  takeoffs: Takeoff[];
  extra: ExtraLine[];
  manualQty: Record<string, number>; // quantities typed in without a drawing (lump sums, allowances)
  prices: Record<string, { material?: number; labour?: number }>; // per pack item overrides
  rates: Rates;
  stack: CostStack;
  sectionProfit: Record<string, number>; // optional per-section profit override (%)
  scope: ScopeItem[];
  issues: ReviewIssue[];
  schedule: Schedule;
  proposal: Proposal;
  signoff?: { by: string; at: string };
}

export interface LineResult {
  key: string;
  itemId?: string;
  name: string;
  section: string;
  phase: string;
  unit: Unit;
  qty: number;
  materialRate: number;
  labourRate: number; // hrs/unit
  material: number;   // $
  hours: number;
  labour: number;     // $
  equipment: number;
  direct: number;
  reviewCount: number;
  extra: boolean;
}

export interface SectionResult {
  section: string;
  direct: number;
  labour: number;
  price: number;
  profit: number;
  margin: number; // profit / price
}

export interface PriceResult {
  lines: LineResult[];
  sections: SectionResult[];
  material: number;
  labour: number;
  hours: number;
  equipment: number;
  sub: number;
  direct: number;
  siteOverhead: number;
  companyOverhead: number;
  contingency: number;
  cost: number;
  profit: number;
  bonds: number;
  price: number;
  markupPct: number;       // profit / cost
  marginPct: number;       // profit / price
  grossMarginPct: number;  // (price − direct) / price
  totalMarkupPct: number;  // (price − direct) / direct
  breakEven: number;       // cost + bonds on cost
  labourShare: number;     // labour $ / direct
  reviewCount: number;
}
