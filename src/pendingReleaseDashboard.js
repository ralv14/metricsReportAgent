/**
 * Project-dashboard style HTML for the Pending to Release report.
 * Self-contained (inline CSS + small vanilla JS filter), no external assets.
 */

// Heading shown on the dashboard and in the browser tab.
const PAGE_TITLE = "Tickets pending to Release";

// Status = the Trello column a pending card currently sits in.
const STATUS_META = {
  "Ready to Release": { color: "#f59e0b", short: "Ready to Release" },
  "In progress":      { color: "#8b5cf6", short: "In progress" },
  "Code Review":      { color: "#10b981", short: "Code Review" },
  "Ready to test":    { color: "#f97316", short: "Ready to test" },
  "Test in Progress": { color: "#0ea5e9", short: "Test in Progress" },
};

// Work category colours (matches the category names from groupCardsByLabels).
// PRD-prefixed tickets are bugs, so "PRD - Priority Bugs" and "Bug Fixes" both display as "Bugs".
const CATEGORY_DISPLAY = {
  "PRD - Priority Bugs": "Bugs",
  "Bug Fixes": "Bugs",
};

const CATEGORY_COLORS = {
  "Bugs": "#ef4444",
  "New Features": "#3b82f6",
  "Improvements": "#14b8a6",
  "Currently In Testing": "#a855f7",
  "Other": "#64748b",
};

function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

function fmtDate(d) {
  if (!d) return "N/A";
  return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function daysBetween(from, to) {
  if (!from) return null;
  const ms = to.getTime() - new Date(from).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
}

/**
 * @param {Array} cards              flat list of pending cards (with .source, .labels, .movedToDoneDate)
 * @param {Object} groupedByCategory { categoryName: cards[] } from groupCardsByLabels
 */
function generatePendingReleaseDashboardHTML(cards, groupedByCategory, reportTitle, boardName, startDateStr, endDateStr) {
  const now = new Date();

  // Enrich each card with status, category, and age.
  const categoryOf = new Map();
  for (const [cat, list] of Object.entries(groupedByCategory)) {
    for (const c of list) categoryOf.set(c, CATEGORY_DISPLAY[cat] || cat);
  }
  const rows = cards.map((c) => {
    const status = c.source || "Ready to Release";
    const hasReleaseSoon = !!(c.labels && c.labels.some((l) => l.name.toLowerCase().includes("release soon")));
    const dateRef = c.movedToDoneDate || c.dateLastActivity || null;
    return {
      id: c.idShort ? `#${c.idShort}` : (c.shortLink || "-"),
      name: c.name,
      status,
      category: categoryOf.get(c) || "Other",
      releaseSoon: hasReleaseSoon,
      dateRef,
      age: daysBetween(dateRef, now),
      url: c.shortUrl || c.url || null,
    };
  });

  const total = rows.length;
  const countBy = (fn) => rows.reduce((acc, r) => { const k = fn(r); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  const byStatus = countBy((r) => r.status);
  const byCategory = countBy((r) => r.category);
  const pendingOnly = rows.filter((r) => r.status === "Ready to Release" && !r.releaseSoon).length;
  const inReview = (byStatus["Code Review"] || 0);
  const inTesting = (byStatus["Ready to test"] || 0) + (byStatus["Test in Progress"] || 0);
  const inDev = (byStatus["In progress"] || 0);

  const pct = (n) => (total ? ((n / total) * 100) : 0);

  // Donut: conic-gradient over status shares.
  let acc = 0;
  const statusKeys = Object.keys(STATUS_META).filter((k) => byStatus[k]);
  const conicStops = statusKeys.map((k) => {
    const start = acc;
    acc += pct(byStatus[k]);
    return `${STATUS_META[k].color} ${start.toFixed(2)}% ${acc.toFixed(2)}%`;
  });
  const donutBg = conicStops.length ? `conic-gradient(${conicStops.join(", ")})` : "conic-gradient(#374151 0% 100%)";

  const statusLegend = statusKeys.map((k) => `
        <div class="legend-row">
          <span class="dot" style="background:${STATUS_META[k].color}"></span>
          <span class="legend-label">${esc(STATUS_META[k].short)}</span>
          <span class="legend-value">${byStatus[k]} <small>${pct(byStatus[k]).toFixed(0)}%</small></span>
        </div>`).join("") || `<div class="empty">No pending cards</div>`;

  const categoryKeys = Object.keys(byCategory).sort((a, b) => byCategory[b] - byCategory[a]);
  const maxCat = Math.max(1, ...Object.values(byCategory));
  const categoryBars = categoryKeys.map((k) => `
        <div class="bar-row">
          <div class="bar-head"><span class="cat-tag" style="background:${CATEGORY_COLORS[k] || "#64748b"}">${esc(k)}</span><span class="bar-count">${byCategory[k]}</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${((byCategory[k] / maxCat) * 100).toFixed(1)}%;background:${CATEGORY_COLORS[k] || "#64748b"}"></div></div>
        </div>`).join("") || `<div class="empty">No categories</div>`;

  // Status filter chips
  const filterChips = [`<button class="chip active" data-filter="all">All <span>${total}</span></button>`]
    .concat(statusKeys.map((k) => `<button class="chip" data-filter="${esc(k)}"><span class="dot" style="background:${STATUS_META[k].color}"></span>${esc(STATUS_META[k].short)} <span>${byStatus[k]}</span></button>`))
    .join("");

  // Order: Ready to Release, then Ready to test / Test in Progress, then Code Review, then In progress.
  // Within each group, oldest first.
  const STATUS_ORDER = {
    "Ready to Release": 0,
    "Ready to test": 1,
    "Test in Progress": 1,
    "Code Review": 2,
    "In progress": 3,
  };
  const statusRank = (s) => STATUS_ORDER[s] ?? 4;
  const sortedRows = [...rows].sort((a, b) =>
    statusRank(a.status) - statusRank(b.status) || (b.age ?? -1) - (a.age ?? -1));
  const tableRows = sortedRows.map((r) => {
    const catColor = CATEGORY_COLORS[r.category] || "#64748b";
    const stColor = STATUS_META[r.status]?.color || "#64748b";
    // Bug tickets: drop the leading PRD-# identifier from the displayed title.
    const displayName = r.category === "Bugs" ? r.name.replace(/^PRD-\d+\s*/i, "") : r.name;
    const name = r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(displayName)}</a>` : esc(displayName);
    return `
        <tr data-status="${esc(r.status)}">
          <td>${name}${r.releaseSoon ? ' <span class="tag-soon">release soon</span>' : ""}</td>
          <td><span class="cat-tag" style="background:${catColor}">${esc(r.category)}</span></td>
          <td><span class="status-pill" style="color:${stColor};border-color:${stColor}">${esc(STATUS_META[r.status]?.short || r.status)}</span></td>
        </tr>`;
  }).join("") || `<tr><td colspan="3" class="empty">No pending cards</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(PAGE_TITLE)} - ${esc(boardName)}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  :root {
    --body: #F1F0EC;
    --surface: #FFFEFC;
    --surface-2: #F7F6F2;
    --border: #E4E1D8;
    --text: #0b1f3a;
    --muted: #6b7280;
    --faint: #9ca3af;
    --track: #E7E5DF;
  }
  body { font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background:var(--body); color:var(--text); font-size:14px; min-height:100vh; }
  .mono { font-family: Consolas, "SFMono-Regular", Menlo, monospace; font-size:12.5px; }
  header { background:#0b1f3a; color:#cbd5e1; padding:28px 36px 24px; border-bottom:1px solid #15294a; }
  header .top { display:flex; justify-content:space-between; align-items:flex-start; gap:24px; flex-wrap:wrap; max-width:1400px; margin:0 auto; }
  header h1 { font-size:22px; font-weight:600; color:#fff; letter-spacing:.2px; }
  header .sub { margin-top:4px; color:#8ea3c2; font-size:13px; }
  header .meta { text-align:right; font-size:12px; color:#8ea3c2; line-height:1.6; }
  header .meta b { color:#e2e8f0; font-weight:600; }
  .live { display:inline-block; width:8px; height:8px; border-radius:50%; background:#22c55e; margin-right:6px; }
  main { padding:24px 36px 40px; max-width:1400px; margin:0 auto; }
  .kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:14px; margin-bottom:20px; }
  .kpi { background:var(--surface); border:1px solid var(--border); border-top:3px solid var(--c); border-radius:8px; padding:16px 18px; box-shadow:0 1px 2px rgba(0,0,0,.25); }
  .kpi .label { font-size:11px; text-transform:uppercase; letter-spacing:.8px; color:var(--muted); }
  .kpi .value { font-size:28px; font-weight:700; margin-top:6px; color:var(--text); font-variant-numeric:tabular-nums; }
  .kpi .hint { font-size:12px; color:var(--faint); margin-top:2px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); gap:16px; margin-bottom:20px; }
  .panel { background:var(--surface); border:1px solid var(--border); border-radius:8px; padding:18px 20px; box-shadow:0 1px 2px rgba(0,0,0,.25); }
  .panel h2 { font-size:13px; text-transform:uppercase; letter-spacing:.8px; color:var(--text); margin-bottom:14px; display:flex; justify-content:space-between; }
  .panel h2 span { color:var(--faint); font-weight:500; text-transform:none; letter-spacing:0; }
  .donut-wrap { display:flex; align-items:center; gap:22px; }
  .donut { width:150px; height:150px; border-radius:50%; position:relative; flex:0 0 150px; }
  .donut::after { content:""; position:absolute; inset:28px; background:var(--surface); border-radius:50%; }
  .donut-center { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; z-index:1; }
  .donut-center b { font-size:26px; color:var(--text); }
  .donut-center small { font-size:11px; color:var(--muted); text-transform:uppercase; letter-spacing:.6px; }
  .legend { flex:1; min-width:0; }
  .legend-row { display:flex; align-items:center; gap:8px; padding:6px 0; border-bottom:1px dashed var(--border); }
  .legend-row:last-child { border-bottom:none; }
  .dot { display:inline-block; width:9px; height:9px; border-radius:3px; flex:0 0 9px; }
  .legend-label { flex:1; }
  .legend-value { font-variant-numeric:tabular-nums; font-weight:600; }
  .legend-value small { color:var(--faint); font-weight:500; margin-left:4px; }
  .bar-row { margin-bottom:12px; }
  .bar-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; }
  .bar-count { font-weight:700; font-variant-numeric:tabular-nums; }
  .bar-track { height:8px; background:var(--track); border-radius:999px; overflow:hidden; }
  .bar-fill { height:100%; border-radius:999px; }
  .cat-tag { display:inline-block; color:#fff; font-size:11px; font-weight:600; padding:3px 9px; border-radius:8px; white-space:nowrap; }
  .table-panel { padding:0; overflow:hidden; }
  .table-head { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:16px 20px; border-bottom:1px solid var(--border); flex-wrap:wrap; }
  .table-head h2 { font-size:13px; text-transform:uppercase; letter-spacing:.8px; color:var(--text); }
  .chips { display:flex; gap:8px; flex-wrap:wrap; }
  .chip { border:1px solid #D6D2C6; background:var(--surface); border-radius:999px; padding:5px 12px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; color:#374151; font-family:inherit; }
  .chip span { font-weight:700; color:var(--text); }
  .chip.active { background:#0b1f3a; border-color:#0b1f3a; color:#fff; }
  .chip.active span { color:#fff; }
  table { width:100%; border-collapse:collapse; }
  th { text-align:left; font-size:11px; text-transform:uppercase; letter-spacing:.7px; color:var(--muted); background:var(--surface-2); padding:10px 16px; border-bottom:1px solid var(--border); }
  td { padding:11px 16px; border-bottom:1px solid #EFECE5; vertical-align:middle; }
  tr:last-child td { border-bottom:none; }
  tfoot.print-gap { display:none; }
  tr:hover td { background:var(--surface-2); }
  td a { color:var(--text); text-decoration:none; }
  td a:hover { text-decoration:underline; }
  .status-pill { display:inline-block; font-size:11px; font-weight:600; padding:3px 10px; border:1px solid; border-radius:999px; white-space:nowrap; background:transparent; }
  .tag-soon { font-size:10px; background:#fef3c7; color:#92400e; padding:2px 7px; border-radius:6px; margin-left:4px; }
  .empty { color:var(--faint); text-align:center; padding:18px; }
  footer { text-align:center; color:var(--faint); font-size:11px; padding:0 0 24px; }
  /* Print: zero page margin hides the browser's date/title header and URL/page-number footer.
     Spacing is moved onto the body so the content keeps its margins. */
  @page { size: auto; margin: 0; }
  @media print {
    body { -webkit-print-color-adjust:exact; print-color-adjust:exact; padding:10mm; }
    header { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    /* Print-only table look: visible grid lines, repeating header, rows kept whole across pages. */
    .table-panel { overflow:visible; }
    thead { display:table-header-group; }
    /* Space above the repeated column headings (top of each new page) and below the table
       on each page (repeating tfoot gap), so pages are visually separated. */
    thead th { padding-top:12mm; border-top:none; }
    tfoot.print-gap { display:table-footer-group; }
    tfoot.print-gap td { border:none; border-left:1px solid #D6D2C6; border-right:1px solid #D6D2C6; height:12mm; padding:0; }
    tfoot.print-gap td:last-child { border-right:1px solid #D6D2C6; }
    table { border:1px solid #D6D2C6; }
    th { border-bottom:2px solid #D6D2C6; border-right:1px solid #D6D2C6; }
    td { border-bottom:1px solid #D6D2C6; border-right:1px solid #E4E1D8; }
    th:last-child, td:last-child { border-right:none; }
    tr:last-child td { border-bottom:1px solid #D6D2C6; }
    tr { break-inside:avoid; page-break-inside:avoid; }
  }
</style>
</head>
<body>
<header>
  <div class="top">
    <div>
      <h1>${esc(PAGE_TITLE)}</h1>
      <div class="sub">${esc(boardName)} &middot; Pending work across Ready to Release, Code Review and testing</div>
    </div>
    <div class="meta">
      <div><span class="live"></span><b>${total}</b> pending items</div>
      <div>Snapshot: <b>${esc(fmtDate(now))}</b></div>
    </div>
  </div>
</header>

<main>
  <section class="kpis">
    <div class="kpi" style="--c:#0b1f3a"><div class="label">Total pending</div><div class="value">${total}</div><div class="hint">across ${statusKeys.length} columns</div></div>
    <div class="kpi" style="--c:#f59e0b"><div class="label">Ready to Release</div><div class="value">${pendingOnly}</div><div class="hint">without "Release Soon" tag</div></div>
    <div class="kpi" style="--c:#8b5cf6"><div class="label">In development</div><div class="value">${inDev}</div><div class="hint">In progress</div></div>
    <div class="kpi" style="--c:#10b981"><div class="label">In review</div><div class="value">${inReview}</div><div class="hint">Code Review</div></div>
    <div class="kpi" style="--c:#0ea5e9"><div class="label">In testing</div><div class="value">${inTesting}</div><div class="hint">Ready to test + Test in Progress</div></div>
  </section>

  <section class="grid">
    <div class="panel">
      <h2>Status distribution <span>${total} items</span></h2>
      <div class="donut-wrap">
        <div class="donut" style="background:${donutBg}">
          <div class="donut-center"><b>${total}</b><small>pending</small></div>
        </div>
        <div class="legend">${statusLegend}</div>
      </div>
    </div>

    <div class="panel">
      <h2>Work categories <span>${categoryKeys.length} categories</span></h2>
      ${categoryBars}
    </div>
  </section>

  <section class="panel table-panel">
    <div class="table-head">
      <h2>Pending items</h2>
      <div class="chips">${filterChips}</div>
    </div>
    <div style="overflow-x:auto">
    <table>
      <thead>
        <tr><th>Ticket</th><th>Category</th><th>Status</th></tr>
      </thead>
      <tfoot class="print-gap">
        <tr><td colspan="3"></td></tr>
      </tfoot>
      <tbody id="rows">${tableRows}
      </tbody>
    </table>
    </div>
  </section>
</main>


<script>
  (function () {
    var chips = document.querySelectorAll('.chip');
    var rows = document.querySelectorAll('#rows tr[data-status]');
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        chips.forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        var f = chip.getAttribute('data-filter');
        rows.forEach(function (r) {
          r.style.display = (f === 'all' || r.getAttribute('data-status') === f) ? '' : 'none';
        });
      });
    });
  })();
</script>
</body>
</html>`;
}

export { generatePendingReleaseDashboardHTML };
