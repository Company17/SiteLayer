"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Estimate } from "@/lib/estimate/types";
import { loadEstimates, saveEstimates, putFile, getFile } from "@/lib/estimate/platform";
import { demoEstimate, sampleSvg, SAMPLE_FILE_ID } from "@/lib/estimate/sample";

/** Estimates live in this browser (localStorage); drawing files in IndexedDB. */
export function useEstimates() {
  const [list, setList] = useState<Estimate[] | null>(null);
  const history = useRef<Map<string, Estimate[]>>(new Map());

  useEffect(() => {
    (async () => {
      if (!(await getFile(SAMPLE_FILE_ID))) await putFile(SAMPLE_FILE_ID, new Blob([sampleSvg()], { type: "image/svg+xml" }));
      const stored = loadEstimates<Estimate>();
      setList(stored && stored.length ? stored.map(e => ({ ...demoDefaults(), ...e })) : [demoEstimate()]);
    })();
  }, []);

  useEffect(() => { if (list) saveEstimates(list); }, [list]);

  const update = useCallback((id: string, fn: (e: Estimate) => Estimate, undoable = false) => {
    setList(l => {
      if (!l) return l;
      return l.map(e => {
        if (e.id !== id) return e;
        if (undoable) {
          const h = history.current.get(id) ?? [];
          h.push(e); if (h.length > 60) h.shift();
          history.current.set(id, h);
        }
        return fn(e);
      });
    });
  }, []);

  const undo = useCallback((id: string) => {
    const h = history.current.get(id);
    const prev = h?.pop();
    if (prev) setList(l => l?.map(e => (e.id === id ? prev : e)) ?? l);
    return !!prev;
  }, []);

  const canUndo = (id: string) => (history.current.get(id)?.length ?? 0) > 0;
  const add = (e: Estimate) => setList(l => [e, ...(l ?? [])]);
  const remove = (id: string) => setList(l => l?.filter(e => e.id !== id) ?? l);
  const resetDemo = () => setList(l => [demoEstimate(), ...(l ?? []).filter(e => e.id !== "demo-hvac")]);

  return { list, update, undo, canUndo, add, remove, resetDemo };
}

// Fills fields added in later versions so older saved estimates still open.
function demoDefaults(): Partial<Estimate> {
  return { manualQty: {}, sectionProfit: {}, extra: [], issues: [], prices: {} };
}
