# SiteLayer Estimate

Drawings in, costed proposal out. Lives at `/estimates`; the marketing site is `/`.

## What it does
1. **Drawings and takeoff** – upload PDF drawing sets or images (each PDF page becomes a sheet; the sheet number is read from the title block). Set the scale per sheet (click a known dimension, or pick 1:50 etc. for true-size PDFs). Count, length and area tools; erase; undo. AI takeoff reads what's on screen and adds dashed "to review" items.
2. **Pricing and margin** – trade-pack assemblies priced with editable material $/unit and labour hours/unit, loaded labour rate, material factor, equipment %, sub-subcontracts. Cost stack: site overhead → company overhead → contingency → profit (markup on cost) → bonds. Shows markup vs margin side by side, gross margin, break-even, labour share, margin by section (with per-section profit), what-if slider.
3. **Programme** – labour hours per phase → crew-days at 85% productive time, phase overlap, Gantt bars, check against the general contractor's window (extra crew or overtime premium).
4. **Scope and review** – inclusions / exclusions / assumptions from the trade pack; AI reads scope and spec documents and adds items with their source, flagging requirements easy to miss in the price. Design review checklist + AI review of the sheet, with RFIs that can become clarifications.
5. **Proposal** – lump sum / by section / by item, programme, scope, terms. Needs a named sign-off (and no unreviewed AI items) before download. Internal estimate exports to CSV.

## Code map
- `lib/estimate/types.ts` – data model
- `lib/estimate/tradePacks.ts` – 10 trade packs (HVAC, plumbing, sprinklers, electrical, drywall, painting, flooring, concrete, roofing, doors). Prices are starting defaults in CAD.
- `lib/estimate/engine.ts` – quantities, pricing, cost stack, programme
- `lib/estimate/ai.ts` – prompts for AI takeoff, scope reading, design review
- `lib/estimate/platform.ts` – file store (IndexedDB), estimates (localStorage), pdf.js rendering, AI transport
- `app/api/estimate/ai/route.ts` – server route calling the Claude API
- `components/estimate/*` – screens

## Turning on AI
Set `ANTHROPIC_API_KEY` as a Worker secret: `npx wrangler secret put ANTHROPIC_API_KEY`. Optional `ANTHROPIC_MODEL`.

## Known limits (v1)
- Estimates and drawings are stored in the browser, not the database yet (next: Postgres tables + R2 for files).
- Metric units only.
- AI takeoff accuracy must be measured per trade before selling a pack (see the product plan's accuracy test).
