import { TRADE_PACKS } from "@/lib/estimate/tradePacks";
import { demoEstimate } from "@/lib/estimate/sample";
import { money, pct, price } from "@/lib/estimate/engine";

// SiteLayer marketing site. `appHref` points at the estimator (/estimates in the web app).
export const CONTACT_EMAIL = "Tom@svnteen.co.uk";

const STEPS = [
  { n: "1", title: "Send the tender", body: "Forward the tender email or upload the drawings, specifications, scope of work and addenda." },
  { n: "2", title: "Measure and price", body: "Quantities are measured off every sheet and priced with your labour rates, crew productivity and supplier prices." },
  { n: "3", title: "Check and sign off", body: "Every quantity links to a mark on the drawing. Nothing goes out until a person has checked it and signed it off." },
  { n: "4", title: "Send the proposal", body: "A branded proposal with price, programme, inclusions and exclusions. Your margin sheet stays private." },
];

const FEATURES = [
  { title: "Takeoff you can trace", body: "Counts, lengths and areas marked on the sheet, by hand or by AI first pass. Click any quantity to see where it came from." },
  { title: "Markup and margin, side by side", body: "Direct cost, overheads, contingency, profit and bonds, laid out in order. See margin by section and the break-even price." },
  { title: "A programme from the hours", body: "Labour hours become crew-days and a phase-by-phase programme. Check it against the general contractor's window." },
  { title: "Scope that protects you", body: "Inclusions, exclusions and assumptions drafted from the specs, each tagged with the clause it came from." },
  { title: "Design review before you bid", body: "Missing sizes, conflicts and constructability problems flagged as ready-to-send RFIs (requests for information)." },
  { title: "Proposal in one click", body: "Lump sum, by section or by item. Prints to PDF. The internal estimate exports to a spreadsheet." },
];

const PLANS = [
  { name: "Starter", price: "$249", per: "/ month", who: "Owner-operators who estimate themselves", items: ["1 user, 1 trade pack", "Drawing takeoff and AI first pass", "Margin view and proposals", "10 estimates a month"] },
  { name: "Pro", price: "$649", per: "/ month", who: "Firms with a dedicated estimator", items: ["3 users, every trade pack", "Your own cost library and rates", "Programme and design review", "Unlimited estimates"], featured: true },
  { name: "Business", price: "$1,490", per: "/ month", who: "Subcontractors bidding several jobs a week", items: ["10 users", "Win-loss and rate history", "Won jobs carry into change orders", "Priority support"] },
];

export default function SitePage({ appHref = "/estimates" }: { appHref?: string }) {
  const demo = demoEstimate();
  const pr = price(demo);
  const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Tender for SiteLayer to price")}`;
  const stack = [
    { label: "Material", v: pr.material, c: "#1B2A41" },
    { label: "Labour", v: pr.labour, c: "#3B5378" },
    { label: "Equipment", v: pr.equipment, c: "#7D8EA8" },
    { label: "Overheads and contingency", v: pr.siteOverhead + pr.companyOverhead + pr.contingency, c: "#B9C3D2" },
    { label: "Profit", v: pr.profit, c: "#2F7D5B" },
    { label: "Bonds and insurance", v: pr.bonds, c: "#D9DDE3" },
  ];

  return (
    <div className="site bg-white text-ink">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;700;800&family=Inter:wght@400;500;600&display=swap" />

      <header className="band border-b border-rule bg-white">
        <div className="wrap flex items-center gap-4 py-3">
          <a href="#top" className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight"><Logo /> SiteLayer</a>
          <nav className="ml-auto hidden md:flex items-center gap-6 text-sm">
            <a href="#how" className="hover:text-cloud">How it works</a>
            <a href="#trades" className="hover:text-cloud">Trades</a>
            <a href="#pricing" className="hover:text-cloud">Pricing</a>
          </nav>
          <a href={appHref} className="ml-auto md:ml-0 rounded bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-cloud">Open the estimator</a>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="band bg-[#F3F5F8]">
        <div className="wrap grid items-center gap-10 py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:py-20">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-cloud">Estimating for subcontractors, every trade</p>
            <h1 className="font-display mt-3 text-[clamp(34px,5vw,56px)] font-extrabold leading-[1.04] tracking-tight">Send us the drawings. Get back a priced proposal.</h1>
            <p className="mt-5 max-w-[34rem] text-[17px] leading-relaxed text-inkSoft">SiteLayer measures the drawings, prices the work with your own rates, builds the programme and writes the scope, with every markup and margin in plain view. Built for small and medium subcontractors who are tired of losing evenings to takeoff.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={mail} className="rounded bg-cloud px-5 py-3 font-semibold text-white hover:bg-ink">Send us your next tender</a>
              <a href={appHref} className="rounded border-2 border-ink px-5 py-3 font-semibold hover:bg-ink hover:text-white">Try the estimator</a>
            </div>
            <p className="mt-4 text-sm text-inkSoft">Costed proposal back within 48 hours on the done-for-you service.</p>
          </div>
          <HeroPicture price={money(pr.price)} margin={pct(pr.marginPct)} markup={pct(pr.markupPct)} />
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="band">
        <div className="wrap py-16">
          <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-tight tracking-tight">From tender email to proposal in four steps</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.n} className="relative min-w-0">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink font-display text-lg font-bold text-white">{s.n}</span>
                  {i < STEPS.length - 1 && <span className="hidden h-0.5 flex-1 bg-rule md:block" />}
                </div>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-inkSoft">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Margin */}
      <section className="band bg-ink text-white">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-2 lg:items-center">
          <div className="min-w-0">
            <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-tight tracking-tight">Know your margin before you press send</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-white/80">A 20% markup on cost is only a 16.7% margin on the price. SiteLayer shows both, every time, with the full build-up from direct cost to selling price, margin by section and the break-even point.</p>
            <ul className="mt-6 space-y-2 text-[15px] text-white/85">
              <li>• Set overheads, contingency, profit and bonds as percentages or sums</li>
              <li>• Drag a slider to test a sharper price before you commit</li>
              <li>• A warning when labour is a large share of the price, where most jobs lose money</li>
            </ul>
          </div>
          <div className="min-w-0 rounded-lg bg-white p-6 text-ink">
            <div className="flex items-baseline justify-between gap-4">
              <div className="text-sm text-inkSoft">Sample HVAC estimate</div>
              <div className="font-display text-3xl font-extrabold tabular-nums">{money(pr.price)}</div>
            </div>
            <div className="mt-4 flex h-8 overflow-hidden rounded">
              {stack.map(s => <div key={s.label} style={{ width: `${(s.v / pr.price) * 100}%`, background: s.c }} title={s.label} />)}
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {stack.map(s => (
                <li key={s.label} className="flex items-center gap-2 min-w-0"><span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.c }} /><span className="flex-1 truncate">{s.label}</span><span className="tabular-nums">{money(s.v)}</span></li>
              ))}
            </ul>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-rule pt-4">
              <div><div className="text-xs text-inkSoft">Markup on cost</div><div className="text-2xl font-bold tabular-nums">{pct(pr.markupPct)}</div></div>
              <div><div className="text-xs text-inkSoft">Margin on price</div><div className="text-2xl font-bold tabular-nums text-approve">{pct(pr.marginPct)}</div></div>
            </div>
            <p className="mt-3 text-xs text-inkSoft">Figures from the sample estimate in the estimator, using starting rates.</p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="band">
        <div className="wrap py-16">
          <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-tight tracking-tight">Everything a proposal needs, in one place</h2>
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(f => (
              <div key={f.title} className="min-w-0 border-t-2 border-ink pt-4">
                <h3 className="text-lg font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-inkSoft">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trades */}
      <section id="trades" className="band bg-[#F3F5F8]">
        <div className="wrap py-16">
          <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-tight tracking-tight">One engine, a pack for every trade</h2>
          <p className="mt-3 max-w-2xl text-[17px] text-inkSoft">Each trade pack knows what to measure, how it builds up into priced assemblies, typical productivity and the usual exclusions. Your own rates replace the defaults as you go.</p>
          <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {TRADE_PACKS.map(p => (
              <li key={p.id} className="min-w-0 rounded-lg bg-white p-4">
                <span className="block h-1.5 w-10 rounded" style={{ background: p.colour }} />
                <div className="mt-3 font-semibold">{p.short}</div>
                <div className="mt-1 text-sm leading-snug text-inkSoft">{p.items.slice(0, 3).map(i => i.name.split(" (")[0].split(",")[0]).join(" · ")}</div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* After you win */}
      <section className="band">
        <div className="wrap grid gap-8 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center">
          <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-tight tracking-tight">Win the job, and the estimate keeps working</h2>
          <p className="text-[17px] leading-relaxed text-inkSoft">A won estimate becomes the job's cost baseline in SiteLayer. When a new drawing revision lands, the changes are compared sheet by sheet, clouded, and priced with the same rates you bid, so every change order traces back to the drawing.</p>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="band bg-[#F3F5F8]">
        <div className="wrap py-16">
          <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-tight tracking-tight">Plans</h2>
          <p className="mt-2 text-sm text-inkSoft">Launch prices in Canadian dollars, before tax.</p>
          <div className="mt-8 grid gap-4 lg:grid-cols-4">
            {PLANS.map(p => (
              <div key={p.name} className={`min-w-0 rounded-lg bg-white p-6 ${p.featured ? "ring-2 ring-cloud" : ""}`}>
                <div className="font-semibold">{p.name}</div>
                <div className="mt-2"><span className="font-display text-4xl font-extrabold">{p.price}</span> <span className="text-inkSoft">{p.per}</span></div>
                <div className="mt-2 text-sm text-inkSoft">{p.who}</div>
                <ul className="mt-4 space-y-1.5 text-sm">{p.items.map(i => <li key={i}>✓ {i}</li>)}</ul>
              </div>
            ))}
            <div className="min-w-0 rounded-lg bg-ink p-6 text-white">
              <div className="font-semibold">Done for you</div>
              <div className="mt-2"><span className="font-display text-4xl font-extrabold">from $750</span></div>
              <div className="mt-2 text-sm text-white/75">Per tender, quoted on the drawing set. On a plan or not.</div>
              <ul className="mt-4 space-y-1.5 text-sm"><li>✓ We measure, price and draft the proposal</li><li>✓ Back within 48 hours</li><li>✓ You review and sign it off</li></ul>
              <a href={mail} className="mt-5 inline-block rounded bg-cloud px-4 py-2 text-sm font-semibold hover:bg-white hover:text-ink">Send a tender</a>
            </div>
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="band">
        <div className="wrap grid gap-8 py-16 md:grid-cols-3">
          <div className="min-w-0"><h3 className="text-lg font-semibold">A person signs off every estimate</h3><p className="mt-1.5 text-[15px] leading-relaxed text-inkSoft">AI does the first pass. The proposal can't be exported until someone has checked the quantities and price, and the sign-off is recorded.</p></div>
          <div className="min-w-0"><h3 className="text-lg font-semibold">You own the price</h3><p className="mt-1.5 text-[15px] leading-relaxed text-inkSoft">On done-for-you estimates we prepare the estimate for your review. The price you submit is yours.</p></div>
          <div className="min-w-0"><h3 className="text-lg font-semibold">Your rates stay yours</h3><p className="mt-1.5 text-[15px] leading-relaxed text-inkSoft">Drawings, rates and margins are never shared between customers.</p></div>
        </div>
      </section>

      <section className="band bg-cloud text-white">
        <div className="wrap flex flex-wrap items-center justify-between gap-6 py-14">
          <div className="min-w-0">
            <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-tight tracking-tight">Send us your next tender</h2>
            <p className="mt-2 text-white/85">Email the drawings to <span className="font-semibold">{CONTACT_EMAIL}</span>. Costed proposal back within 48 hours.</p>
          </div>
          <a href={mail} className="rounded bg-white px-6 py-3 font-semibold text-cloud hover:bg-ink hover:text-white">Email the drawings</a>
        </div>
      </section>

      <footer className="band border-t border-rule">
        <div className="wrap flex flex-wrap items-center gap-4 py-6 text-sm text-inkSoft">
          <span className="flex items-center gap-2 font-semibold text-ink"><Logo /> SiteLayer</span>
          <span>Vancouver, British Columbia</span>
          <a href={appHref} className="ml-auto hover:text-ink">Estimator</a>
          <a href={mail} className="hover:text-ink">Contact</a>
        </div>
      </footer>
    </div>
  );
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <rect x="1" y="5" width="16" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="5" y="1" width="16" height="16" rx="2" fill="#C8322B" />
    </svg>
  );
}

function HeroPicture({ price, margin, markup }: { price: string; margin: string; markup: string }) {
  const diff = [[150, 120], [270, 120], [390, 120], [150, 250], [270, 250], [390, 250], [520, 120], [520, 250]];
  return (
    <div className="relative min-w-0">
      <svg viewBox="0 0 640 460" className="w-full h-auto rounded-lg shadow-[0_20px_50px_-20px_rgba(27,42,65,.45)]" role="img" aria-label="A drawing sheet with measured ductwork and counted diffusers">
        <rect width="640" height="460" fill="#fff" />
        <defs>
          <pattern id="g" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#E6EBF2" strokeWidth="1" /></pattern>
          <pattern id="h" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#2F7D5B" strokeWidth="2" opacity=".35" /></pattern>
        </defs>
        <rect width="640" height="460" fill="url(#g)" />
        <rect x="14" y="14" width="612" height="432" fill="none" stroke="#1B2A41" strokeWidth="2" />
        <rect x="70" y="60" width="500" height="320" fill="none" stroke="#1B2A41" strokeWidth="6" />
        <line x1="70" y1="185" x2="570" y2="185" stroke="#1B2A41" strokeWidth="3" />
        <line x1="210" y1="60" x2="210" y2="185" stroke="#1B2A41" strokeWidth="3" />
        <line x1="330" y1="60" x2="330" y2="185" stroke="#1B2A41" strokeWidth="3" />
        <line x1="450" y1="60" x2="450" y2="185" stroke="#1B2A41" strokeWidth="3" />
        <rect x="74" y="300" width="150" height="76" fill="url(#h)" stroke="#2F7D5B" strokeWidth="2" />
        <text x="149" y="343" textAnchor="middle" fontSize="13" fontWeight="700" fill="#2F7D5B" fontFamily="Inter, Arial">42.6 m²</text>
        <path d="M555 100 V200 H110" fill="none" stroke="#1B2A41" strokeWidth="16" />
        <path d="M555 100 V200 H110" fill="none" stroke="#fff" strokeWidth="12" />
        <path d="M555 100 V200 H110" fill="none" stroke="#C8322B" strokeWidth="5" strokeLinecap="round" opacity=".9" />
        {[150, 270, 390, 520].map(x => <g key={x}><line x1={x} y1="200" x2={x} y2="120" stroke="#1B2A41" strokeWidth="9" /><line x1={x} y1="200" x2={x} y2="120" stroke="#fff" strokeWidth="6" /></g>)}
        {[150, 270, 390, 520].map(x => <g key={"b" + x}><line x1={x} y1="200" x2={x} y2="250" stroke="#1B2A41" strokeWidth="9" /><line x1={x} y1="200" x2={x} y2="250" stroke="#fff" strokeWidth="6" /></g>)}
        {diff.map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <rect x={x - 11} y={y - 11} width="22" height="22" fill="#fff" stroke="#1B2A41" strokeWidth="1.5" />
            <path d={`M${x - 11} ${y - 11}L${x + 11} ${y + 11}M${x + 11} ${y - 11}L${x - 11} ${y + 11}`} stroke="#1B2A41" />
            <circle cx={x + 11} cy={y - 11} r="7" fill="#2563EB" stroke="#fff" strokeWidth="2" />
          </g>
        ))}
        <g>
          <rect x="300" y="212" width="84" height="24" rx="4" fill="#C8322B" />
          <text x="342" y="229" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff" fontFamily="Inter, Arial">21.2 m</text>
        </g>
        <path d="M455 280c6-14 22-14 28-2c6-12 24-10 26 4c14 0 18 16 8 24c10 10 0 26-14 22c-4 14-24 14-30 2c-8 12-26 8-26-6c-14-2-16-20-4-26c-8-10 0-24 12-18z" fill="none" stroke="#C8322B" strokeWidth="2.5" />
        <text x="486" y="320" textAnchor="middle" fontSize="11" fontWeight="700" fill="#C8322B" fontFamily="Inter, Arial">REV B</text>
        <rect x="470" y="396" width="150" height="44" fill="#fff" stroke="#1B2A41" strokeWidth="1.5" />
        <text x="545" y="414" textAnchor="middle" fontSize="10" fill="#4A5568" fontFamily="Inter, Arial">LEVEL 1 HVAC PLAN</text>
        <text x="545" y="432" textAnchor="middle" fontSize="15" fontWeight="800" fill="#1B2A41" fontFamily="Archivo, Arial">M-101</text>
      </svg>
      <div className="absolute -bottom-6 left-3 w-[min(250px,62%)] rounded-lg border border-rule bg-white p-4 shadow-xl sm:left-auto sm:right-[-12px]">
        <div className="text-xs text-inkSoft">Proposal, HVAC works</div>
        <div className="font-display text-2xl font-extrabold tabular-nums">{price}</div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded bg-[#F3F5F8] p-1.5"><div className="text-inkSoft">Markup</div><div className="font-semibold">{markup}</div></div>
          <div className="rounded bg-approve/10 p-1.5"><div className="text-inkSoft">Margin</div><div className="font-semibold text-approve">{margin}</div></div>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-inkSoft"><span className="h-2 w-2 rounded-full bg-approve" /> 16 diffusers · 57 m of duct · signed off</div>
      </div>
    </div>
  );
}
