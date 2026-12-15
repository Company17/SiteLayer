import type { PackItem, Pt, ReviewIssue, ScopeItem, Takeoff, TradePack } from "./types";
import { platform } from "./platform";
import { uid } from "./engine";

export interface Region { x: number; y: number; w: number; h: number }

const clamp01 = (n: unknown) => Math.min(1, Math.max(0, Number(n) || 0));

/** AI first-pass takeoff of the part of a sheet on screen. Results come back as takeoffs marked "review". */
export async function aiTakeoff(pack: TradePack, items: PackItem[], image: Blob, region: Region, sheetId: string): Promise<{ takeoffs: Takeoff[]; notes: string }> {
  const list = items.filter(i => i.measure === "count" || i.measure === "length").map(i => ({
    itemId: i.id, name: i.name, measure: i.measure, looksLike: i.hint ?? "",
  }));
  const prompt = [
    `You are an experienced ${pack.short} estimator doing a quantity takeoff from a construction drawing.`,
    `The image is one region of a drawing sheet. Find every instance of the items below that is visible in the image.`,
    `Items to look for (JSON): ${JSON.stringify(list)}`,
    `Rules:`,
    `- For "count" items, give one point per symbol at the centre of the symbol.`,
    `- For "length" items (pipe, duct, conduit, wall runs), give each run as a polyline along its centreline, with a point at every bend.`,
    `- Coordinates are fractions of the image: x from 0 (left) to 1 (right), y from 0 (top) to 1 (bottom).`,
    `- Use the drawing legend, tags and labels. Do not count legend symbols, title block or schedule entries.`,
    `- confidence is 0 to 1: how sure you are the group is correct and complete.`,
    `Reply with only JSON of this shape: {"found":[{"itemId":"...","kind":"count","points":[[0.21,0.33]],"confidence":0.8,"note":"short reason"}],"notes":"anything the estimator should check"}`,
  ].join("\n");
  const raw = (await platform().aiJson(prompt, image)) as { found?: unknown[]; notes?: string };
  const takeoffs: Takeoff[] = [];
  for (const f of (raw?.found ?? []) as { itemId?: string; kind?: string; points?: unknown[]; confidence?: number; note?: string }[]) {
    const item = items.find(i => i.id === f.itemId);
    if (!item || !Array.isArray(f.points)) continue;
    const toSheet = (p: unknown): Pt | null => Array.isArray(p) && p.length >= 2 ? [region.x + clamp01(p[0]) * region.w, region.y + clamp01(p[1]) * region.h] : null;
    if (item.measure === "count") {
      const pts = (f.points.map(toSheet).filter(Boolean) as Pt[]);
      if (pts.length) takeoffs.push({ id: uid(), sheetId, itemId: item.id, kind: "count", points: pts, source: "ai", status: "review", confidence: clamp01(f.confidence ?? 0.6), note: String(f.note ?? "") });
    } else {
      // A length group may come as one polyline [[x,y],…] or several [[[x,y],…],…]
      const runs = Array.isArray(f.points[0]) && Array.isArray((f.points[0] as unknown[])[0]) ? (f.points as unknown[][]) : [f.points];
      for (const run of runs) {
        const pts = (run.map(toSheet).filter(Boolean) as Pt[]);
        if (pts.length >= 2) takeoffs.push({ id: uid(), sheetId, itemId: item.id, kind: "length", points: pts, source: "ai", status: "review", confidence: clamp01(f.confidence ?? 0.5), note: String(f.note ?? "") });
      }
    }
  }
  return { takeoffs, notes: String(raw?.notes ?? "") };
}

/** Read scope of work / specification text and draft inclusions, exclusions, assumptions, clarifications and risks. */
export async function aiScopeRead(pack: TradePack, docName: string, text: string, existing: ScopeItem[]): Promise<ScopeItem[]> {
  const prompt = [
    `You are a ${pack.short} subcontractor's estimator reading tender documents to write the scope section of a proposal.`,
    `Document: ${docName}. Text follows between <doc> tags (it may be partial).`,
    `<doc>\n${text.slice(0, 150000)}\n</doc>`,
    `Items already in the proposal (do not repeat them): ${JSON.stringify(existing.map(s => s.kind + ": " + s.text)).slice(0, 8000)}`,
    `Write what a careful ${pack.short} subcontractor needs for THIS tender:`,
    `- inclusion: work the documents clearly put in our trade's scope`,
    `- exclusion: work we should exclude or that belongs to others`,
    `- assumption: conditions our price relies on`,
    `- clarification: questions or qualifications to raise at tender`,
    `- risk: something the documents require of our trade that is easy to miss in the price (unusual specs, testing, warranties, schedule constraints, liquidated damages)`,
    `Each item is one plain sentence. "source" names where it came from, e.g. "Spec 23 31 13, 2.3" or "Scope of work item 7".`,
    `Reply with only JSON: {"items":[{"kind":"exclusion","text":"...","source":"..."}]}`,
  ].join("\n");
  const raw = (await platform().aiJson(prompt)) as { items?: { kind?: string; text?: string; source?: string }[] };
  const kinds = ["inclusion", "exclusion", "assumption", "clarification", "risk"];
  return (raw?.items ?? [])
    .filter(i => i && typeof i.text === "string" && kinds.includes(String(i.kind)))
    .map(i => ({ id: uid(), kind: i.kind as ScopeItem["kind"], text: String(i.text), source: "AI: " + String(i.source ?? docName) }));
}

/** Look at the part of the sheet on screen and flag missing information, conflicts and constructability issues. */
export async function aiDesignReview(pack: TradePack, sheetName: string, image: Blob): Promise<ReviewIssue[]> {
  const prompt = [
    `You are a senior ${pack.short} estimator reviewing a tender drawing before pricing it. The image is part of sheet "${sheetName}".`,
    `List problems that affect our price or our ability to build: missing information (sizes, tags, details not shown), conflicts (between items, trades, or with notes), constructability concerns, and value-engineering ideas we could offer as options.`,
    `Our usual checklist: ${JSON.stringify(pack.designChecks)}`,
    `Only report what you can actually see. Each issue gets a suggested RFI (request for information) question when one is useful.`,
    `Reply with only JSON: {"issues":[{"type":"missing|conflict|constructability|value","title":"short","detail":"one or two sentences","rfi":"question to send, or empty"}]}`,
  ].join("\n");
  const raw = (await platform().aiJson(prompt, image)) as { issues?: { type?: string; title?: string; detail?: string; rfi?: string }[] };
  const types = ["missing", "conflict", "constructability", "value"];
  return (raw?.issues ?? []).filter(i => i && i.title).map(i => ({
    id: uid(), type: (types.includes(String(i.type)) ? i.type : "missing") as ReviewIssue["type"],
    title: String(i.title), detail: String(i.detail ?? ""), rfi: i.rfi ? String(i.rfi) : undefined,
    status: "open" as const, source: "AI review of " + sheetName,
  }));
}

export function aiErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const msg = (e as { message?: string })?.message ?? "";
  if (code === "not_configured") return "AI is not switched on for this site yet. Add an ANTHROPIC_API_KEY to the server settings.";
  if (code === "not_granted") return "Claude wasn't allowed for this page. You can still measure by hand.";
  if (code === "rate_limited") return "Too many AI requests just now. Wait a minute and try again.";
  if (code === "invalid_json") return "The AI answer couldn't be read. Try a smaller area of the drawing.";
  if (code === "images_unavailable") return "This view can't send drawing images to Claude.";
  return msg || "The AI request failed. Try again.";
}
