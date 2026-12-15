// Everything the estimator needs from the outside world, behind one small interface,
// so the same screens run in the SiteLayer web app (server AI route) and in a standalone preview.

export interface AiError { code: string; message: string }

export interface Platform {
  name: string;
  /** Ask Claude for JSON. `image` is a PNG/JPEG of the part of the drawing on screen. */
  aiJson(prompt: string, image?: Blob): Promise<unknown>;
  /** Whether AI features can run here (key configured / capability granted). */
  aiAvailable(): Promise<boolean>;
  saveFile(name: string, data: Blob | string, type: string): Promise<void>;
  canPrint: boolean;
  /** Shown when AI is off. */
  aiOffHint: string;
}

const webPlatform: Platform = {
  name: "web",
  async aiAvailable() {
    try {
      const r = await fetch("/api/estimate/ai", { method: "GET" });
      if (!r.ok) return false;
      const j = await r.json();
      return !!j.configured;
    } catch { return false; }
  },
  async aiJson(prompt, image) {
    const fd = new FormData();
    fd.append("prompt", prompt);
    if (image) fd.append("image", image, "view.png");
    const r = await fetch("/api/estimate/ai", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({ error: { code: "bad_response", message: "The AI service returned an unreadable answer." } }));
    if (!r.ok || j.error) throw (j.error ?? { code: "http_" + r.status, message: "AI request failed (" + r.status + ")." }) as AiError;
    return j.data;
  },
  async saveFile(name, data, type) {
    const blob = typeof data === "string" ? new Blob([data], { type }) : data;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  canPrint: true,
  aiOffHint: "AI takeoff and review switch on once an Anthropic API key is added to the server. Measuring by hand works now.",
};

let current: Platform = webPlatform;
export const setPlatform = (p: Platform) => { current = p; };
export const platform = () => current;

// ---------- File store (IndexedDB, falls back to memory) ----------

const mem = new Map<string, Blob>();
let dbp: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise(resolve => {
    try {
      const req = indexedDB.open("sitelayer-estimate", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
}

export async function putFile(id: string, blob: Blob) {
  mem.set(id, blob);
  const d = await db();
  if (!d) return;
  try {
    await new Promise<void>((res, rej) => {
      const tx = d.transaction("files", "readwrite");
      tx.objectStore("files").put(blob, id);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  } catch { /* memory copy still works for this session */ }
}

export async function getFile(id: string): Promise<Blob | null> {
  if (mem.has(id)) return mem.get(id)!;
  const d = await db();
  if (!d) return null;
  try {
    const b = await new Promise<Blob | null>((res) => {
      const tx = d.transaction("files", "readonly");
      const rq = tx.objectStore("files").get(id);
      rq.onsuccess = () => res((rq.result as Blob) ?? null);
      rq.onerror = () => res(null);
    });
    if (b) mem.set(id, b);
    return b;
  } catch { return null; }
}

export async function deleteFile(id: string) {
  mem.delete(id);
  const d = await db();
  if (!d) return;
  try { d.transaction("files", "readwrite").objectStore("files").delete(id); } catch { /* ignore */ }
}

// ---------- Estimates (localStorage) ----------

const KEY = "sitelayer-estimates-v1";
export function loadEstimates<T>(): T[] | null {
  try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}
export function saveEstimates<T>(list: T[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
}

// ---------- PDF rendering (pdf.js from cdnjs, loaded on first use) ----------

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PdfJs = any;
let pdfjsP: Promise<PdfJs> | null = null;

export function loadPdfJs(): Promise<PdfJs> {
  if (pdfjsP) return pdfjsP;
  pdfjsP = new Promise((resolve, reject) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    if (w.pdfjsLib) { w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return resolve(w.pdfjsLib); }
    const s = document.createElement("script");
    s.src = PDFJS;
    s.onload = () => { w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; resolve(w.pdfjsLib); };
    s.onerror = () => { pdfjsP = null; reject(new Error("Could not load the PDF reader. Check your connection.")); };
    document.head.appendChild(s);
  });
  return pdfjsP;
}

const docCache = new Map<string, Promise<PdfJs>>();
async function pdfDoc(fileId: string) {
  if (!docCache.has(fileId)) {
    docCache.set(fileId, (async () => {
      const blob = await getFile(fileId);
      if (!blob) throw new Error("Drawing file not found in this browser.");
      const lib = await loadPdfJs();
      return lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    })());
  }
  return docCache.get(fileId)!;
}

export async function pdfPageCount(fileId: string): Promise<number> {
  return (await pdfDoc(fileId)).numPages;
}

export async function pdfPageInfo(fileId: string, page: number) {
  const doc = await pdfDoc(fileId);
  const pg = await doc.getPage(page);
  const vp = pg.getViewport({ scale: 1 });
  let title = "";
  try {
    const tc = await pg.getTextContent();
    // Pick the largest text that looks like a sheet number (title blocks print it biggest).
    const cands = (tc.items as { str: string; height?: number; transform?: number[] }[])
      .map(i => ({ s: i.str.trim(), h: i.height || Math.abs(i.transform?.[3] ?? 0) }))
      .filter(c => /^[A-Z]{1,3}[-.]?\d{1,4}(\.\d{1,2})?[A-Z]?$/.test(c.s))
      .sort((a, b) => b.h - a.h);
    title = cands[0]?.s ?? "";
  } catch { /* scanned sheet */ }
  return { width: vp.width, height: vp.height, title };
}

export async function pdfText(fileId: string, maxPages = 40): Promise<string> {
  const doc = await pdfDoc(fileId);
  const out: string[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
    const pg = await doc.getPage(p);
    const tc = await pg.getTextContent();
    out.push(`--- page ${p} ---\n` + tc.items.map((i: { str: string }) => i.str).join(" "));
  }
  return out.join("\n");
}

const renderCache = new Map<string, Promise<string>>();

/** Returns an object URL for a raster of the sheet. Longest side capped for memory. */
export function sheetImageUrl(fileId: string, page: number, kind: "pdf" | "image", maxPx = 5200): Promise<string> {
  const key = fileId + ":" + page;
  if (renderCache.has(key)) return renderCache.get(key)!;
  const p = (async () => {
    if (kind === "image") {
      const blob = await getFile(fileId);
      if (!blob) throw new Error("Drawing file not found in this browser.");
      return URL.createObjectURL(blob);
    }
    const doc = await pdfDoc(fileId);
    const pg = await doc.getPage(page);
    const vp1 = pg.getViewport({ scale: 1 });
    const scale = Math.min(4, maxPx / Math.max(vp1.width, vp1.height));
    const vp = pg.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob: Blob = await new Promise(r => canvas.toBlob(b => r(b!), "image/png"));
    return URL.createObjectURL(blob);
  })();
  p.catch(() => renderCache.delete(key));
  renderCache.set(key, p);
  return p;
}

export async function imageSize(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    return { width: img.naturalWidth || 1400, height: img.naturalHeight || 900 };
  } finally { URL.revokeObjectURL(url); }
}

/** Crop a region (sheet units) of a sheet image into a PNG blob for AI, max ~1500 px. */
export async function cropSheet(url: string, sheetW: number, sheetH: number, region: { x: number; y: number; w: number; h: number }): Promise<Blob> {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const kx = img.naturalWidth / sheetW, ky = img.naturalHeight / sheetH;
  const sx = Math.max(0, region.x * kx), sy = Math.max(0, region.y * ky);
  const sw = Math.min(img.naturalWidth - sx, region.w * kx), sh = Math.min(img.naturalHeight - sy, region.h * ky);
  const out = Math.min(1500 / Math.max(sw, sh), 2);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * out)); c.height = Math.max(1, Math.round(sh * out));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(b => r(b!), "image/png"));
}
