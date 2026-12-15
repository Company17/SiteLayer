"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Estimate, PackItem, Pt, Sheet, Takeoff, TradePack } from "@/lib/estimate/types";
import { itemQty, polyArea, polyLength, qtyFmt, takeoffQty, uid } from "@/lib/estimate/engine";
import { cropSheet, imageSize, platform, pdfPageCount, pdfPageInfo, putFile, sheetImageUrl } from "@/lib/estimate/platform";
import { aiDesignReview, aiErrorText, aiTakeoff } from "@/lib/estimate/ai";
import { Badge, ConfirmButton, Num } from "./ui";

type Tool = "pan" | "count" | "length" | "area" | "scale" | "erase";
const PALETTE = ["#2563EB", "#DC2626", "#059669", "#D97706", "#7C3AED", "#DB2777", "#0891B2", "#65A30D", "#EA580C", "#4F46E5", "#0D9488", "#B91C1C", "#9333EA", "#CA8A04"];
const isPdf = (s: Sheet) => /\.pdf$/i.test(s.fileName);
// Metres per PDF point when the PDF is at true paper size: 1 pt = 25.4/72 mm.
const PT_MM = 25.4 / 72;
const SCALES = [10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500];

export default function TakeoffView({ e, pack, set, aiOn, onReviewIssues }: {
  e: Estimate; pack: TradePack;
  set: (fn: (e: Estimate) => Estimate, undoable?: boolean) => void;
  aiOn: boolean;
  onReviewIssues: () => void;
}) {
  const [sheetId, setSheetId] = useState<string>(e.sheets[0]?.id ?? "");
  const sheet = e.sheets.find(s => s.id === sheetId) ?? e.sheets[0];
  const [itemId, setItemId] = useState<string>(() => (pack.items.find(i => i.measure === "count" && e.takeoffs.some(t => t.itemId === i.id)) ?? pack.items.find(i => i.measure === "count") ?? pack.items[0]).id);
  const item = pack.items.find(i => i.id === itemId) ?? pack.items[0];
  const [tool, setTool] = useState<Tool>("count");
  const [url, setUrl] = useState<string>("");
  const [loadErr, setLoadErr] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [draft, setDraft] = useState<Pt[]>([]);
  const [hover, setHover] = useState<Pt | null>(null);
  const [scaleDraft, setScaleDraft] = useState<{ pts: Pt[]; dist: string }>({ pts: [], dist: "" });
  const [view, setView] = useState({ k: 1, tx: 0, ty: 0 });
  const [selected, setSelected] = useState<string>("");
  const [aiAll, setAiAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const colour = useCallback((id: string) => PALETTE[Math.max(0, pack.items.findIndex(i => i.id === id)) % PALETTE.length], [pack]);

  // Load sheet image
  useEffect(() => {
    setUrl(""); setLoadErr("");
    if (!sheet) return;
    let live = true;
    sheetImageUrl(sheet.fileId, sheet.page, isPdf(sheet) ? "pdf" : "image")
      .then(u => { if (live) setUrl(u); })
      .catch(err => { if (live) setLoadErr(String(err?.message ?? err)); });
    return () => { live = false; };
  }, [sheet?.fileId, sheet?.page]); // eslint-disable-line react-hooks/exhaustive-deps

  const fit = useCallback(() => {
    const el = box.current;
    if (!el || !sheet) return;
    const k = Math.min(el.clientWidth / sheet.width, el.clientHeight / sheet.height) * 0.96;
    setView({ k, tx: (el.clientWidth - sheet.width * k) / 2, ty: (el.clientHeight - sheet.height * k) / 2 });
  }, [sheet]);
  useEffect(() => { fit(); }, [sheet?.id, fit]);
  useEffect(() => { setDraft([]); setScaleDraft({ pts: [], dist: "" }); }, [sheet?.id, tool, itemId]);

  const toSheet = (cx: number, cy: number): Pt => {
    const r = box.current!.getBoundingClientRect();
    return [(cx - r.left - view.tx) / view.k, (cy - r.top - view.ty) / view.k];
  };

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const el = box.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const px = cx === undefined ? el.clientWidth / 2 : cx - r.left;
    const py = cy === undefined ? el.clientHeight / 2 : cy - r.top;
    setView(v => {
      const k = Math.min(40, Math.max(0.05, v.k * factor));
      const f = k / v.k;
      return { k, tx: px - (px - v.tx) * f, ty: py - (py - v.ty) * f };
    });
  };

  useEffect(() => {
    const el = box.current; if (!el) return;
    const onWheel = (ev: WheelEvent) => { ev.preventDefault(); zoomAt(Math.exp(-ev.deltaY * 0.0015), ev.clientX, ev.clientY); };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const sheetTakeoffs = e.takeoffs.filter(t => t.sheetId === sheet?.id);

  // ---------- actions ----------
  const addCount = (p: Pt) => set(est => {
    const existing = est.takeoffs.find(t => t.sheetId === sheet.id && t.itemId === item.id && t.kind === "count" && t.source === "manual");
    if (existing) return { ...est, takeoffs: est.takeoffs.map(t => (t === existing ? { ...t, points: [...t.points, p] } : t)) };
    return { ...est, takeoffs: [...est.takeoffs, { id: uid(), sheetId: sheet.id, itemId: item.id, kind: "count", points: [p], source: "manual", status: "ok" }] };
  }, true);

  const finishDraft = () => {
    const need = tool === "area" ? 3 : 2;
    // Drop repeated points (a double-click lands two clicks on the same spot)
    const pts = draft.filter((p, i) => i === 0 || Math.hypot(p[0] - draft[i - 1][0], p[1] - draft[i - 1][1]) > 3 / view.k);
    if (pts.length >= need && (tool === "length" || tool === "area")) {
      set(est => ({ ...est, takeoffs: [...est.takeoffs, { id: uid(), sheetId: sheet.id, itemId: item.id, kind: tool, points: pts, source: "manual", status: "ok" }] }), true);
    }
    setDraft([]);
  };

  const erase = (p: Pt) => {
    const tol = 10 / view.k;
    for (const t of [...sheetTakeoffs].reverse()) {
      if (t.kind === "count") {
        const i = t.points.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < tol);
        if (i >= 0) {
          set(est => ({ ...est, takeoffs: est.takeoffs.map(x => x.id === t.id ? { ...x, points: x.points.filter((_, j) => j !== i) } : x).filter(x => x.points.length) }), true);
          return;
        }
      } else {
        const pts = t.kind === "area" ? [...t.points, t.points[0]] : t.points;
        for (let i = 1; i < pts.length; i++) {
          if (distToSeg(p, pts[i - 1], pts[i]) < tol) {
            set(est => ({ ...est, takeoffs: est.takeoffs.filter(x => x.id !== t.id) }), true);
            return;
          }
        }
      }
    }
  };

  const onClickSheet = (p: Pt) => {
    if (!sheet) return;
    if (tool === "count") {
      if (item.measure !== "count") { setMsg("Pick a counted item (marked ea) to use the count tool."); return; }
      addCount(p);
    } else if (tool === "length" || tool === "area") {
      if (!sheet.scale) { setMsg("Set the scale for this sheet first."); setTool("scale"); return; }
      setDraft(d => [...d, p]);
    } else if (tool === "scale") {
      setScaleDraft(s => (s.pts.length >= 2 ? { pts: [p], dist: "" } : { ...s, pts: [...s.pts, p] }));
    } else if (tool === "erase") erase(p);
  };

  const applyCalibration = () => {
    const d = parseFloat(scaleDraft.dist);
    if (scaleDraft.pts.length < 2 || !(d > 0)) return;
    const units = polyLength(scaleDraft.pts);
    const sc = d / units;
    set(est => ({ ...est, sheets: est.sheets.map(s => s.id === sheet.id ? { ...s, scale: sc, scaleLabel: `Calibrated: ${d} m` } : s) }), true);
    setScaleDraft({ pts: [], dist: "" });
    setTool(item.measure === "count" ? "count" : item.measure === "area" ? "area" : "length");
    setMsg("Scale set. Lengths and areas on this sheet now measure in metres.");
  };

  const setPresetScale = (n: number) => {
    set(est => ({ ...est, sheets: est.sheets.map(s => s.id === sheet.id ? { ...s, scale: (PT_MM * n) / 1000, scaleLabel: `1:${n} (PDF at full size)` } : s) }), true);
    setMsg(`Scale set to 1:${n}. Check it by measuring a known dimension.`);
  };

  // Keyboard
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (ev.key === "Enter") finishDraft();
      else if (ev.key === "Escape") { setDraft([]); setScaleDraft({ pts: [], dist: "" }); }
      else if (ev.key === "Backspace" && draft.length) { ev.preventDefault(); setDraft(d => d.slice(0, -1)); }
      else if (ev.key === "c") setTool("count");
      else if (ev.key === "l") setTool("length");
      else if (ev.key === "a") setTool("area");
      else if (ev.key === "v" || ev.key === "h") setTool("pan");
      else if (ev.key === "e") setTool("erase");
      else if (ev.key === "+" || ev.key === "=") zoomAt(1.25);
      else if (ev.key === "-") zoomAt(0.8);
      else if (ev.key === "0") fit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------- upload ----------
  const addFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    setBusy("Reading drawings…");
    try {
      const newSheets: Sheet[] = [];
      for (const f of arr) {
        const fileId = uid();
        await putFile(fileId, f);
        if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
          const n = await pdfPageCount(fileId);
          for (let p = 1; p <= Math.min(n, 120); p++) {
            setBusy(`Reading ${f.name}: page ${p} of ${n}`);
            const info = await pdfPageInfo(fileId, p);
            newSheets.push({ id: uid(), fileId, fileName: f.name, page: p, name: info.title ? `${info.title}` : `${f.name.replace(/\.pdf$/i, "")} p${p}`, width: info.width, height: info.height });
          }
        } else if (f.type.startsWith("image/")) {
          const sz = await imageSize(f);
          newSheets.push({ id: uid(), fileId, fileName: f.name, page: 1, name: f.name.replace(/\.[a-z]+$/i, ""), width: sz.width, height: sz.height });
        } else {
          setMsg(`${f.name} isn't a PDF or image, so it was skipped. Specifications go in Scope and review.`);
        }
      }
      if (newSheets.length) {
        set(est => ({ ...est, sheets: [...est.sheets, ...newSheets] }));
        setSheetId(newSheets[0].id);
        setMsg(`Added ${newSheets.length} sheet${newSheets.length > 1 ? "s" : ""}. Set the scale on each sheet before measuring lengths or areas.`);
      }
    } catch (err) {
      setMsg("Couldn't read that file: " + String((err as Error)?.message ?? err));
    } finally { setBusy(""); }
  };

  // ---------- AI ----------
  const visibleRegion = () => {
    const el = box.current!;
    const x = Math.max(0, -view.tx / view.k), y = Math.max(0, -view.ty / view.k);
    const x2 = Math.min(sheet.width, (el.clientWidth - view.tx) / view.k), y2 = Math.min(sheet.height, (el.clientHeight - view.ty) / view.k);
    return { x, y, w: Math.max(1, x2 - x), h: Math.max(1, y2 - y) };
  };

  const runAiTakeoff = async () => {
    if (!url || !sheet) return;
    const items = aiAll ? pack.items.filter(i => i.measure === "count" || i.measure === "length") : [item];
    if (!items.some(i => i.measure === "count" || i.measure === "length")) { setMsg("AI takeoff works on counted and linear items."); return; }
    if (items.some(i => i.measure === "length") && !sheet.scale) { setMsg("Set the scale first so AI lengths can be measured."); return; }
    const region = visibleRegion();
    setBusy("AI is reading the drawing on screen… this can take up to a minute.");
    try {
      const img = await cropSheet(url, sheet.width, sheet.height, region);
      const { takeoffs, notes } = await aiTakeoff(pack, items, img, region, sheet.id);
      if (takeoffs.length) set(est => ({ ...est, takeoffs: [...est.takeoffs, ...takeoffs] }), true);
      const n = takeoffs.reduce((s, t) => s + (t.kind === "count" ? t.points.length : 1), 0);
      setMsg(takeoffs.length ? `AI found ${n} item${n === 1 ? "" : "s"}. They're dashed until you accept them. ${notes}` : `AI found nothing to add here. ${notes}`);
    } catch (err) { setMsg(aiErrorText(err)); } finally { setBusy(""); }
  };

  const runAiReview = async () => {
    if (!url || !sheet) return;
    setBusy("AI is reviewing the drawing on screen…");
    try {
      const img = await cropSheet(url, sheet.width, sheet.height, visibleRegion());
      const issues = await aiDesignReview(pack, sheet.name, img);
      set(est => ({ ...est, issues: [...est.issues, ...issues] }));
      setMsg(issues.length ? `${issues.length} issue${issues.length > 1 ? "s" : ""} added to Scope and review.` : "No issues found in this view.");
      if (issues.length) onReviewIssues();
    } catch (err) { setMsg(aiErrorText(err)); } finally { setBusy(""); }
  };

  const reviewList = e.takeoffs.filter(t => t.status === "review");
  const accept = (ids: string[]) => set(est => ({ ...est, takeoffs: est.takeoffs.map(t => ids.includes(t.id) ? { ...t, status: "ok" } : t) }), true);
  const reject = (ids: string[]) => set(est => ({ ...est, takeoffs: est.takeoffs.filter(t => !ids.includes(t.id)) }), true);

  const focusTakeoff = (t: Takeoff) => {
    if (t.sheetId !== sheet?.id) setSheetId(t.sheetId);
    setSelected(t.id);
    setItemId(t.itemId);
    const el = box.current; if (!el) return;
    const xs = t.points.map(p => p[0]), ys = t.points.map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const w = Math.max(200, Math.max(...xs) - Math.min(...xs)), h = Math.max(200, Math.max(...ys) - Math.min(...ys));
    const k = Math.min(el.clientWidth / w, el.clientHeight / h) * 0.6;
    setView({ k, tx: el.clientWidth / 2 - cx * k, ty: el.clientHeight / 2 - cy * k });
  };

  // ---------- render helpers ----------
  const r = 6 / view.k;
  const liveLen = draft.length && hover && sheet?.scale ? polyLength([...draft, hover]) * sheet.scale : 0;
  const liveArea = tool === "area" && draft.length >= 2 && hover && sheet?.scale ? polyArea([...draft, hover]) * sheet.scale * sheet.scale : 0;

  const bySection = useMemo(() => pack.sections.map(sec => ({ sec, items: pack.items.filter(i => i.section === sec) })), [pack]);
  const toolFor = (i: PackItem): Tool => (i.measure === "count" ? "count" : i.measure === "area" ? "area" : i.measure === "length" ? "length" : tool);

  const cursor = tool === "pan" ? "grab" : tool === "erase" ? "not-allowed" : "crosshair";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_320px] h-full min-h-0">
      {/* Sheets */}
      <aside className="border-r border-rule bg-paper flex flex-col min-h-0 max-lg:max-h-48">
        <div className="p-3 border-b border-rule flex items-center justify-between gap-2">
          <div className="text-sm font-semibold">Sheets</div>
          <button className="btn !py-1 !px-2 text-xs" onClick={() => fileInput.current?.click()}>Add drawings</button>
          <input ref={fileInput} type="file" accept=".pdf,application/pdf,image/*" multiple hidden onChange={ev => { if (ev.target.files) addFiles(ev.target.files); ev.target.value = ""; }} />
        </div>
        <ul className="flex-1 overflow-y-auto text-sm">
          {e.sheets.map(s => {
            const n = e.takeoffs.filter(t => t.sheetId === s.id).length;
            return (
              <li key={s.id} className={`group border-b border-rule/60 ${s.id === sheet?.id ? "bg-cloudSoft/60" : "hover:bg-ink/5"}`}>
                <button className="w-full text-left px-3 py-2" onClick={() => setSheetId(s.id)}>
                  <div className="font-medium truncate">{s.name}</div>
                  <div className="text-xs text-inkSoft flex gap-2">
                    <span>{s.scale ? s.scaleLabel ?? "Scale set" : <span className="text-amber">No scale</span>}</span>
                    {n > 0 && <span>· {n} takeoff{n > 1 ? "s" : ""}</span>}
                  </div>
                </button>
              </li>
            );
          })}
          {!e.sheets.length && (
            <li className="p-3 text-xs text-inkSoft">Add the tender drawings as PDFs or images. Each PDF page becomes a sheet.</li>
          )}
        </ul>
        {sheet && (
          <div className="p-3 border-t border-rule space-y-2">
            <label className="block"><span className="label">Sheet name</span>
              <input className="field" value={sheet.name} onChange={ev => { const v = ev.target.value; set(est => ({ ...est, sheets: est.sheets.map(s => s.id === sheet.id ? { ...s, name: v } : s) })); }} />
            </label>
            <ConfirmButton className="btn !py-1 text-xs w-full justify-center" armedLabel="Click again: removes its takeoffs"
              onConfirm={() => { set(est => ({ ...est, sheets: est.sheets.filter(s => s.id !== sheet.id), takeoffs: est.takeoffs.filter(t => t.sheetId !== sheet.id) }), true); setSheetId(""); }}>
              Remove sheet
            </ConfirmButton>
          </div>
        )}
      </aside>

      {/* Viewer */}
      <section className="relative min-h-[420px] min-w-0 flex flex-col">
        <div className="flex flex-wrap items-center gap-1 border-b border-rule bg-paper px-2 py-1.5">
          {([
            ["pan", "Move", "V"], ["count", "Count", "C"], ["length", "Length", "L"], ["area", "Area", "A"], ["scale", "Set scale", ""], ["erase", "Erase", "E"],
          ] as [Tool, string, string][]).map(([t, label, key]) => (
            <button key={t} className={`btn !py-1 !px-2 text-xs ${tool === t ? "!bg-ink !text-paper" : ""}`} onClick={() => setTool(t)} title={key ? `${label} (${key})` : label}>{label}</button>
          ))}
          <span className="mx-1 h-5 w-px bg-rule" />
          <button className="btn !py-1 !px-2 text-xs" onClick={() => zoomAt(1.25)} aria-label="Zoom in">+</button>
          <button className="btn !py-1 !px-2 text-xs" onClick={() => zoomAt(0.8)} aria-label="Zoom out">−</button>
          <button className="btn !py-1 !px-2 text-xs" onClick={fit}>Fit</button>
          {(tool === "length" || tool === "area") && draft.length > 0 && (
            <>
              <span className="mx-1 h-5 w-px bg-rule" />
              <button className="btn btn-primary !py-1 !px-2 text-xs" onClick={finishDraft}>Finish (Enter)</button>
              <button className="btn !py-1 !px-2 text-xs" onClick={() => setDraft([])}>Cancel</button>
            </>
          )}
          <span className="ml-auto text-xs text-inkSoft tabular-nums">
            {liveArea ? `${liveArea.toFixed(1)} m²` : liveLen ? `${liveLen.toFixed(2)} m` : ""}
          </span>
        </div>

        <div ref={box} className="relative flex-1 overflow-hidden bg-[#E9ECEF] touch-none select-none" style={{ cursor }}
          onPointerDown={ev => { if (ev.button === 2) return; (ev.target as Element).setPointerCapture?.(ev.pointerId); drag.current = { x: ev.clientX, y: ev.clientY, tx: view.tx, ty: view.ty, moved: false }; }}
          onPointerMove={ev => {
            const d = drag.current;
            if (d) {
              const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
              if (d.moved || Math.hypot(dx, dy) > 5) { d.moved = true; setView(v => ({ ...v, tx: d.tx + dx, ty: d.ty + dy })); }
            }
            if (sheet) setHover(toSheet(ev.clientX, ev.clientY));
          }}
          onPointerUp={ev => { const d = drag.current; drag.current = null; if (d && !d.moved && tool !== "pan") onClickSheet(toSheet(ev.clientX, ev.clientY)); }}
          onDoubleClick={() => { if (tool === "length" || tool === "area") finishDraft(); }}
          onDragOver={ev => ev.preventDefault()}
          onDrop={ev => { ev.preventDefault(); if (ev.dataTransfer.files?.length) addFiles(ev.dataTransfer.files); }}
          onContextMenu={ev => { ev.preventDefault(); if (draft.length) finishDraft(); }}
        >
          {!sheet && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <div className="text-lg font-semibold">Drop tender drawings here</div>
                <p className="text-sm text-inkSoft mt-1">PDF drawing sets or images. Each PDF page becomes a sheet.</p>
                <button className="btn btn-primary mt-3" onClick={() => fileInput.current?.click()}>Choose files</button>
              </div>
            </div>
          )}
          {sheet && (
            <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.tx}px,${view.ty}px) scale(${view.k})`, width: sheet.width, height: sheet.height }}>
              {url ? <img src={url} alt={sheet.name} draggable={false} className="absolute inset-0 w-full h-full bg-white shadow" /> :
                <div className="absolute inset-0 bg-white grid place-items-center text-inkSoft text-sm">{loadErr || "Rendering sheet…"}</div>}
              <svg className="absolute inset-0 overflow-visible" width={sheet.width} height={sheet.height} viewBox={`0 0 ${sheet.width} ${sheet.height}`}>
                {sheetTakeoffs.map(t => {
                  const c = colour(t.itemId);
                  const dim = t.itemId !== item.id ? 0.55 : 1;
                  const dash = t.status === "review" ? `${6 / view.k} ${4 / view.k}` : undefined;
                  const sel = t.id === selected;
                  if (t.kind === "count") return (
                    <g key={t.id} opacity={dim}>
                      {t.points.map((p, i) => (
                        <g key={i}>
                          <circle cx={p[0]} cy={p[1]} r={r * (sel ? 1.6 : 1.2)} fill={t.status === "review" ? "#fff" : c} fillOpacity={t.status === "review" ? 0.6 : 0.85}
                            stroke={t.status === "review" ? "#D97706" : "#fff"} strokeWidth={2 / view.k} strokeDasharray={dash} />
                        </g>
                      ))}
                    </g>
                  );
                  const pts = t.points.map(p => p.join(",")).join(" ");
                  return t.kind === "length"
                    ? <polyline key={t.id} points={pts} fill="none" stroke={t.status === "review" ? "#D97706" : c} strokeOpacity={0.85 * dim} strokeWidth={(sel ? 7 : 5) / view.k} strokeDasharray={dash} strokeLinejoin="round" strokeLinecap="round" />
                    : <polygon key={t.id} points={pts} fill={c} fillOpacity={0.18 * dim} stroke={t.status === "review" ? "#D97706" : c} strokeWidth={(sel ? 4 : 2.5) / view.k} strokeDasharray={dash} />;
                })}
                {draft.length > 0 && (
                  <polyline points={[...draft, ...(hover ? [hover] : []), ...(tool === "area" && draft.length > 1 ? [draft[0]] : [])].map(p => p.join(",")).join(" ")}
                    fill={tool === "area" ? colour(item.id) : "none"} fillOpacity={0.15} stroke={colour(item.id)} strokeWidth={3 / view.k} strokeDasharray={`${6 / view.k} ${3 / view.k}`} />
                )}
                {draft.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={r * 0.7} fill="#fff" stroke={colour(item.id)} strokeWidth={2 / view.k} />)}
                {scaleDraft.pts.length > 0 && (
                  <g>
                    <polyline points={[...scaleDraft.pts, ...(scaleDraft.pts.length === 1 && hover ? [hover] : [])].map(p => p.join(",")).join(" ")} fill="none" stroke="#C8322B" strokeWidth={3 / view.k} />
                    {scaleDraft.pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={r} fill="#C8322B" />)}
                  </g>
                )}
              </svg>
            </div>
          )}
          {tool === "scale" && sheet && (
            <div className="absolute left-3 top-3 max-w-[340px] rounded border border-rule bg-paper p-3 shadow text-sm space-y-2">
              <div className="font-semibold">Set the scale for this sheet</div>
              <p className="text-xs text-inkSoft">Click both ends of a dimension you know (a grid spacing, a scale bar, a door width), then type its real length.</p>
              {scaleDraft.pts.length === 2 ? (
                <div className="flex gap-2 items-center">
                  <input autoFocus className="field" placeholder="Real length in metres" inputMode="decimal" value={scaleDraft.dist}
                    onChange={ev => setScaleDraft(s => ({ ...s, dist: ev.target.value }))} onKeyDown={ev => { if (ev.key === "Enter") applyCalibration(); }} />
                  <button className="btn btn-primary" onClick={applyCalibration}>Set</button>
                </div>
              ) : <div className="text-xs">Points picked: {scaleDraft.pts.length} of 2</div>}
              {isPdf(sheet) && (
                <div>
                  <div className="label mt-2">Or pick the drawing scale (only if the PDF is at true paper size)</div>
                  <div className="flex flex-wrap gap-1">{SCALES.map(n => <button key={n} className="btn !py-0.5 !px-1.5 text-xs" onClick={() => setPresetScale(n)}>1:{n}</button>)}</div>
                </div>
              )}
              <div className="text-xs text-inkSoft">Current: {sheet.scale ? sheet.scaleLabel : "not set"}</div>
            </div>
          )}
          {(busy || msg) && (
            <div className="absolute left-1/2 -translate-x-1/2 bottom-3 max-w-[90%] rounded bg-ink text-paper text-sm px-3 py-2 shadow flex items-start gap-3">
              <span>{busy || msg}</span>
              {!busy && <button className="text-paper/70 hover:text-paper" onClick={() => setMsg("")} aria-label="Dismiss">✕</button>}
            </div>
          )}
        </div>
      </section>

      {/* Items */}
      <aside className="border-l border-rule bg-paper flex flex-col min-h-0">
        <div className="p-3 border-b border-rule">
          <div className="text-xs text-inkSoft">Measuring</div>
          <div className="font-semibold leading-snug" style={{ color: colour(item.id) }}>{item.name}</div>
          <div className="text-xs text-inkSoft mt-0.5">{qtyFmt(itemQty(e, item.id), item.unit)} total{item.hint ? ` · looks like: ${item.hint}` : ""}</div>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-inkSoft">Typed quantity</span>
            <Num className="w-28" value={e.manualQty[item.id] ?? 0} min={0} suffix={item.unit}
              onChange={n => set(est => ({ ...est, manualQty: { ...est.manualQty, [item.id]: n } }), true)} />
          </div>
        </div>

        {reviewList.length > 0 && (
          <div className="p-3 border-b border-rule bg-amber/5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">To review <Badge tone="amber">{reviewList.length}</Badge></div>
              <div className="flex gap-1">
                <button className="btn !py-0.5 !px-2 text-xs" onClick={() => accept(reviewList.map(t => t.id))}>Accept all</button>
              </div>
            </div>
            <ul className="mt-2 space-y-1 max-h-40 overflow-y-auto">
              {reviewList.map(t => {
                const it = pack.items.find(i => i.id === t.itemId);
                const sh = e.sheets.find(s => s.id === t.sheetId);
                return (
                  <li key={t.id} className="flex items-center gap-1 text-xs">
                    <button className="flex-1 text-left truncate hover:underline" onClick={() => focusTakeoff(t)}>
                      {it?.name.split(" (")[0]} · {qtyFmt(takeoffQty(t, sh), it?.unit ?? "ea")}{t.confidence !== undefined ? ` · ${Math.round(t.confidence * 100)}%` : ""}
                    </button>
                    <button className="btn !py-0 !px-1.5 text-xs" onClick={() => accept([t.id])}>Accept</button>
                    <button className="btn !py-0 !px-1.5 text-xs" onClick={() => reject([t.id])}>Reject</button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="p-3 border-b border-rule space-y-2">
          <div className="text-sm font-semibold">AI assist</div>
          {aiOn ? (
            <>
              <p className="text-xs text-inkSoft">Works on what's on screen. Zoom in on one area for the best results; nothing is priced until you accept it.</p>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={aiAll} onChange={ev => setAiAll(ev.target.checked)} /> Look for all counted and linear items, not just the one selected</label>
              <div className="flex gap-2">
                <button className="btn btn-primary !py-1 text-xs" disabled={!!busy || !url} onClick={runAiTakeoff}>AI takeoff</button>
                <button className="btn !py-1 text-xs" disabled={!!busy || !url} onClick={runAiReview}>AI design review</button>
              </div>
            </>
          ) : <p className="text-xs text-inkSoft">{platform().aiOffHint}</p>}
        </div>

        <div className="flex-1 overflow-y-auto">
          {bySection.map(({ sec, items }) => (
            <div key={sec}>
              <div className="px-3 pt-3 pb-1 text-xs font-semibold text-inkSoft">{sec}</div>
              <ul>
                {items.map(i => {
                  const q = itemQty(e, i.id);
                  const active = i.id === item.id;
                  return (
                    <li key={i.id}>
                      <button className={`w-full text-left px-3 py-1.5 text-sm flex items-start gap-2 ${active ? "bg-cloudSoft/60" : "hover:bg-ink/5"}`}
                        onClick={() => { setItemId(i.id); if (i.measure !== "lump") setTool(toolFor(i)); }}>
                        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colour(i.id) }} />
                        <span className="flex-1 min-w-0 leading-snug">{i.name}</span>
                        <span className="text-xs tabular-nums text-inkSoft whitespace-nowrap">{q ? qtyFmt(q, i.unit) : i.unit}</span>
                      </button>
                      {active && (
                        <ul className="pl-7 pr-3 pb-2 space-y-0.5">
                          {e.takeoffs.filter(t => t.itemId === i.id).map(t => {
                            const sh = e.sheets.find(s => s.id === t.sheetId);
                            return (
                              <li key={t.id} className="flex items-center gap-2 text-xs">
                                <button className="flex-1 text-left truncate hover:underline" onClick={() => focusTakeoff(t)}>
                                  {sh?.name ?? "Sheet"} · {qtyFmt(takeoffQty(t, sh), i.unit)} {t.source === "ai" ? "· AI" : ""} {t.status === "review" ? "· to review" : ""}
                                </button>
                                <button className="text-inkSoft hover:text-cloud" aria-label="Delete takeoff" onClick={() => set(est => ({ ...est, takeoffs: est.takeoffs.filter(x => x.id !== t.id) }), true)}>✕</button>
                              </li>
                            );
                          })}
                          {i.measure === "lump" && <li className="text-xs text-inkSoft">Lump sum: type 1 in Typed quantity above to include it.</li>}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <div className="p-3 text-xs text-inkSoft">Keys: C count · L length · A area · E erase · V move · Enter finish · Esc cancel · scroll to zoom · drag to move.</div>
        </div>
      </aside>
    </div>
  );
}

function distToSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
