import type { Estimate, Pt, Takeoff, TradePack } from "./types";
import { packById } from "./tradePacks";
import { uid } from "./engine";

// A small sample HVAC sheet so the estimator opens in a working state.
// 1 sheet unit = 0.02 m (the building is 21 m × 13.2 m).
export const SAMPLE_SCALE = 0.02;
export const SAMPLE_FILE_ID = "sample-m101";

const topX = [220, 460, 700, 910];
const botX = [580, 740, 900, 1060];
export const DIFFUSERS: Pt[] = [
  ...topX.flatMap(x => [[x, 200], [x, 330]] as Pt[]),
  ...botX.flatMap(x => [[x, 570], [x, 700]] as Pt[]),
];
export const RETURNS: Pt[] = [[300, 380], [580, 380], [820, 380], [660, 640], [980, 640]];
export const EXHAUST: Pt[] = [[200, 720], [390, 720]];

export function sampleSvg(): string {
  const L = (x1: number, y1: number, x2: number, y2: number, w = 1.5, c = "#1B2A41", dash = "") =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  const T = (x: number, y: number, t: string, s = 12, a = "middle", w = "400") =>
    `<text x="${x}" y="${y}" font-size="${s}" text-anchor="${a}" font-weight="${w}" fill="#1B2A41">${t}</text>`;
  const duct = (pts: Pt[], wd: number) => {
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join("");
    return `<path d="${d}" fill="none" stroke="#1B2A41" stroke-width="${wd}" stroke-linejoin="miter"/><path d="${d}" fill="none" stroke="#fff" stroke-width="${wd - 3}" stroke-linejoin="miter"/>`;
  };
  const diffuser = ([x, y]: Pt) => `<g><rect x="${x - 14}" y="${y - 14}" width="28" height="28" fill="#fff" stroke="#1B2A41" stroke-width="1.5"/>${L(x - 14, y - 14, x + 14, y + 14, 1)}${L(x + 14, y - 14, x - 14, y + 14, 1)}</g>`;
  const ret = ([x, y]: Pt) => `<g><rect x="${x - 14}" y="${y - 14}" width="28" height="28" fill="#fff" stroke="#1B2A41" stroke-width="1.5"/>${[-8, 0, 8].map(o => L(x - 14, y + o, x + 14, y + o, 1)).join("")}</g>`;
  const ef = ([x, y]: Pt, n: number) => `<g><circle cx="${x}" cy="${y}" r="16" fill="#fff" stroke="#1B2A41" stroke-width="1.5"/>${T(x, y + 4, "EF", 10)}${T(x, y + 32, "EF-" + n, 10)}</g>`;
  const walls = [
    `<rect x="100" y="120" width="1050" height="660" fill="none" stroke="#1B2A41" stroke-width="8"/>`,
    L(100, 420, 1150, 420, 4), L(100, 480, 1150, 480, 4),
    L(340, 120, 340, 420, 4), L(580, 120, 580, 420, 4), L(820, 120, 820, 420, 4), L(1000, 120, 1000, 300, 4), L(1000, 300, 1150, 300, 4),
    L(300, 480, 300, 780, 4), L(480, 480, 480, 780, 4),
  ].join("");
  const grid = [100, 340, 580, 820, 1150].map((x, i) =>
    L(x, 90, x, 800, 0.8, "#9AA3AE", "12 6") + `<circle cx="${x}" cy="72" r="14" fill="#fff" stroke="#1B2A41"/>` + T(x, 76, String(i + 1), 12)).join("");
  const ducts = [
    duct([[1070, 300], [1070, 450], [160, 450]], 26),
    ...topX.map(x => duct([[x, 438], [x, 200]], 14)),
    ...botX.map(x => duct([[x, 462], [x, 700]], 14)),
  ].join("");
  const fixtures = [140, 200, 340, 400].map(x => `<ellipse cx="${x + 20}" cy="${760}" rx="10" ry="14" fill="#fff" stroke="#1B2A41"/>`).join("");
  const labels = [
    T(220, 150, "OFFICE 101", 11), T(460, 150, "OFFICE 102", 11), T(700, 150, "OFFICE 103", 11), T(910, 150, "MEETING 104", 11),
    T(1075, 150, "MECH 105", 11), T(200, 520, "WR 106", 11), T(390, 520, "WR 107", 11), T(820, 520, "OPEN OFFICE 108", 11),
    T(620, 444, "600×400", 10, "middle", "700"), T(232, 300, "300×250", 9, "start"),
    `<rect x="1030" y="190" width="80" height="80" fill="#fff" stroke="#1B2A41" stroke-width="2"/>`, T(1070, 234, "AHU-1", 12, "middle", "700"),
  ].join("");
  const title = `<rect x="1180" y="120" width="200" height="660" fill="#fff" stroke="#1B2A41" stroke-width="2"/>` +
    T(1280, 160, "SAMPLE PROJECT", 13, "middle", "700") + T(1280, 182, "Tenant improvement", 11) +
    L(1180, 640, 1380, 640, 1) + T(1280, 668, "LEVEL 1", 11) + T(1280, 690, "HVAC PLAN", 14, "middle", "700") +
    L(1180, 710, 1380, 710, 1) + T(1280, 750, "M-101", 26, "middle", "700") + T(1280, 772, "Sample sheet for testing", 9);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 900" width="1400" height="900" font-family="Helvetica, Arial, sans-serif"><rect width="1400" height="900" fill="#fff"/><rect x="20" y="20" width="1360" height="860" fill="none" stroke="#1B2A41" stroke-width="2"/>${grid}${walls}${ducts}${DIFFUSERS.map(diffuser).join("")}${RETURNS.map(ret).join("")}${EXHAUST.map((p, i) => ef(p, i + 1)).join("")}${fixtures}${labels}${title}${L(140, 840, 390, 840, 3)}${T(265, 830, "0        2.5 m        5 m", 10)}</svg>`;
}

export function newEstimate(tradeId: string, fields: Partial<Estimate> = {}): Estimate {
  const pack: TradePack = packById(tradeId);
  const today = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const due = new Date(today); due.setDate(due.getDate() + 10);
  const start = new Date(today); start.setDate(start.getDate() + 45);
  return {
    id: uid(), name: "New estimate", client: "", owner: "", location: "", due: iso(due),
    tradeId: pack.id, status: "draft", created: iso(today),
    sheets: [], takeoffs: [], extra: [], manualQty: {}, prices: {},
    rates: { labourRate: 92, materialFactor: 1, equipmentPct: 3, sub: 0 },
    stack: { siteOverhead: 6, companyOverhead: 8, contingency: 3, profit: 10, bonds: 1.5 },
    sectionProfit: {},
    scope: [
      ...pack.inclusions.map(text => ({ id: uid(), kind: "inclusion" as const, text, source: "Trade pack" })),
      ...pack.exclusions.map(text => ({ id: uid(), kind: "exclusion" as const, text, source: "Trade pack" })),
      ...pack.assumptions.map(text => ({ id: uid(), kind: "assumption" as const, text, source: "Trade pack" })),
    ],
    issues: pack.designChecks.map(title => ({ id: uid(), type: "check" as const, title, detail: "", status: "open" as const, source: "Trade pack checklist" })),
    schedule: { start: iso(start), crew: pack.crew, hoursPerDay: 8, daysPerWeek: 5, overlap: 0.25 },
    proposal: {
      company: "", contact: "", phone: "", email: "", validity: 30, detail: "sections", showProgramme: true,
      intro: "Thank you for the opportunity to price this work. Our proposal is based on the documents listed below and the inclusions, exclusions and assumptions set out in this letter.",
      terms: "Payment monthly on progress, net 30 days, with holdback per the Builders Lien Act (British Columbia). Prices exclude GST.",
    },
    ...fields,
  };
}

export function demoEstimate(): Estimate {
  const e = newEstimate("hvac", {
    name: "Sample: Level 1 tenant improvement, HVAC", client: "Sample General Contractor", owner: "Sample owner",
    location: "Vancouver, BC",
  });
  e.id = "demo-hvac";
  e.sheets = [{ id: "sheet-m101", fileId: SAMPLE_FILE_ID, fileName: "M-101 sample.svg", page: 1, name: "M-101 Level 1 HVAC plan", width: 1400, height: 900, scale: SAMPLE_SCALE, scaleLabel: "Calibrated: 5 m bar" }];
  const tk = (itemId: string, kind: Takeoff["kind"], points: Pt[], extra: Partial<Takeoff> = {}): Takeoff =>
    ({ id: uid(), sheetId: "sheet-m101", itemId, kind, points, source: "manual", status: "ok", ...extra });
  e.takeoffs = [
    tk("hv-diffuser", "count", DIFFUSERS),
    tk("hv-return", "count", RETURNS.slice(0, 3)),
    tk("hv-return", "count", RETURNS.slice(3), { source: "ai", status: "review", confidence: 0.72, note: "Found by AI — check before pricing" }),
    tk("hv-exfan", "count", EXHAUST),
    tk("hv-ahu", "count", [[1070, 230]]),
    tk("hv-duct-main", "length", [[1070, 300], [1070, 450], [160, 450]]),
    ...[...topX.map(x => [[x, 438], [x, 214]] as Pt[]), ...botX.map(x => [[x, 462], [x, 686]] as Pt[])].map(p => tk("hv-duct-branch", "length", p)),
  ];
  e.manualQty = { "hv-insul": 120, "hv-tab": 1, "hv-flex": 16 };
  e.issues.push({ id: uid(), type: "missing", title: "No duct size on branches in Open Office 108", detail: "Branch ducts to the four lower diffusers have no size shown.", rfi: "Please confirm branch duct sizes serving Open Office 108 (sheet M-101).", status: "open", source: "Design review" });
  e.proposal.company = "Your company name";
  return e;
}
