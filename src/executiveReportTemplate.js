// Layout only, "Alt Design" memo style. All numbers and wording come from the model built in executiveReport.js.

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const CSS = `
:root {
  --ink: #1c1c1a;
  --muted: #6b6b66;
  --rule: #d8d6cf;
  --green: #0f5a45;
  --amber: #a25f00;
  --red: #9b2c2c;
  --paper: #fbfaf7;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  background: var(--paper);
  color: var(--ink);
  font-family: Georgia, "Iowan Old Style", "Times New Roman", serif;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
.page { max-width: 780px; margin: 0 auto; padding: 56px 28px 64px; }
.eyebrow {
  font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 11px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;
  color: var(--green);
}
h1 {
  font-weight: 400; font-size: 42px; line-height: 1.12; letter-spacing: -0.01em;
  margin: 18px 0 16px;
}
.deck { font-style: italic; font-size: 19px; color: var(--muted); line-height: 1.5; }
.heavy-rule { border: 0; border-top: 2px solid var(--ink); margin: 34px 0 26px; }
.label {
  font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted);
}
.status-row {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px;
  padding-bottom: 24px; border-bottom: 1px solid var(--rule);
}
.status-row .value { font-size: 22px; margin-top: 6px; }
.ok { color: var(--green); }
.wait { color: var(--amber); }
.bad { color: var(--red); }
.section { margin-top: 44px; }
.section > .label { margin-bottom: 18px; }
.numbers { display: flex; flex-wrap: wrap; gap: 30px 36px; }
.num .v { font-size: 40px; line-height: 1; font-weight: 400; }
.num .l { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 12px; color: var(--muted); margin-top: 6px; }
ol.changes { list-style: none; counter-reset: none; }
ol.changes li {
  display: grid; grid-template-columns: 48px 1fr; gap: 6px;
  padding: 16px 0; border-top: 1px solid var(--rule); font-size: 18px; line-height: 1.5;
}
ol.changes li:last-child { border-bottom: 1px solid var(--rule); }
ol.changes .n {
  font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 13px; font-weight: 700; color: var(--green); padding-top: 4px;
}
table.themes { width: 100%; border-collapse: collapse; }
table.themes td { padding: 16px 0; border-top: 1px solid var(--rule); vertical-align: top; }
table.themes tr:last-child td { border-bottom: 1px solid var(--rule); }
table.themes .name { width: 30%; font-weight: 700; font-size: 17px; padding-right: 18px; }
table.themes .desc { color: var(--muted); font-size: 16px; padding-right: 18px; }
table.themes .cnt { width: 90px; text-align: right; }
.count { font-size: 22px; color: var(--green); }
.tag {
  display: inline-block; margin-top: 6px;
  font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 11px; font-weight: 700; letter-spacing: 0.04em; padding: 2px 8px; border-radius: 3px;
}
.tag.ready { background: #e3efe9; color: var(--green); }
.tag.progress { background: #f6eddc; color: var(--amber); }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; }
.two ul, .two ol { list-style: none; }
.two li {
  border-left: 3px solid var(--amber); padding: 4px 0 4px 14px; margin-bottom: 14px; font-size: 17px; line-height: 1.45;
}
.two ol { counter-reset: dec; }
.two ol li { counter-increment: dec; }
.two ol li::before {
  content: counter(dec, decimal-leading-zero) " ";
  font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 12px; font-weight: 700; color: var(--green); margin-right: 6px;
}
details { margin-top: 48px; border-top: 1px solid var(--rule); padding-top: 20px; }
summary {
  cursor: pointer; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 13px; font-weight: 700; color: var(--green);
}
table.appendix { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 14px; }
table.appendix th {
  text-align: left; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted);
  padding: 6px 8px; border-bottom: 1px solid var(--rule);
}
table.appendix td { padding: 9px 8px; border-bottom: 1px solid #ecebe6; vertical-align: top; }
table.appendix .id { font-family: "Cascadia Mono", Consolas, monospace; font-size: 12px; color: var(--muted); white-space: nowrap; }
.flag { color: var(--amber); font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 11px; font-weight: 700; }
.footer {
  margin-top: 56px; padding-top: 18px; border-top: 1px solid var(--rule);
  font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 12px; color: var(--muted);
}
/* Print: zero page margins drop the browser's header (date, title) and footer (file path, page number). */
@page { size: A4; margin: 0; }
@media print {
  body { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { max-width: none; padding: 14mm 18mm; }
  /* Keep each section on one page: a heading never sits alone at the bottom of a page. */
  .section { break-inside: avoid; }
  /* Risks and decisions get their own page, after Scope by theme. */
  .section.two { break-before: page; }
  /* Scope by theme gets a page of its own, with the content vertically centered. */
  .section.scope {
    break-before: page; min-height: 262mm;
    display: flex; flex-direction: column; justify-content: center; margin-top: 0;
  }
  .section > .label, .two > div > .label, .label { break-after: avoid; }
  .heavy-rule, .status-row, table.themes tr, ol.changes li, .two li { break-inside: avoid; }
  /* Ticket detail starts on its own page, so its table is not split against the content above. */
  details { break-before: page; }
  details[open] summary { break-after: avoid; }
  table.appendix tr { break-inside: avoid; }
  table.appendix thead { display: table-header-group; }
  /* Tighter rows so the whole ticket list fits on one printed page with its header. */
  table.appendix { font-size: 12px; margin-top: 8px; }
  table.appendix th { padding: 4px 6px; }
  table.appendix td { padding: 4px 6px; }
  table.appendix .tag { margin-top: 0; }
}
@media (max-width: 720px) {
  .page { padding: 36px 20px 48px; }
  h1 { font-size: 32px; }
  .status-row { grid-template-columns: 1fr; gap: 14px; }
  .numbers { gap: 22px 28px; }
  .two { grid-template-columns: 1fr; gap: 28px; }
  table.themes .name, table.themes .desc { display: block; width: auto; }
  table.themes td.cnt { width: auto; text-align: left; }
  table.themes tr { display: block; padding: 10px 0; border-top: 1px solid var(--rule); }
  table.themes td { display: block; padding: 4px 0; border: 0; }
}
`;

const qaClass = (v) => (v === "approved" ? "ok" : v === "failed" ? "bad" : "wait");
const clientClass = (v) => (v === "approved" ? "ok" : v === "rejected" ? "bad" : "wait");
const qaText = (v) => ({ approved: "Approved", pending: "Pending", failed: "Failed" })[v] ?? v;
const clientText = (v) => ({ approved: "Approved", pending: "Pending", rejected: "Rejected" })[v] ?? v;

function statusText(s) {
  return s === "ready" || s === "done" ? "Ready" : s === "testing" ? "Testing" : "Pending";
}
function statusClass(s) {
  return s === "ready" || s === "done" ? "ready" : "progress";
}

export function renderExecutiveHtml(m) {
  const c = m.counts;

  const numbers = [
    [c.total, "items in scope"],
    [c.bug, "bug fixes"],
    [c.feature, "new features"],
    [c.improvement, "improvements"],
    [c.other, "stability & UX"],
  ]
    .map(([v, l]) => `<div class="num"><div class="v">${v}</div><div class="l">${esc(l)}</div></div>`)
    .join("");

  const changes = m.keyMessages
    .map((k, i) => `<li><span class="n">${String(i + 1).padStart(2, "0")}</span><span>${esc(k)}</span></li>`)
    .join("");

  const themes = m.themeRows
    .map(
      (r) => `<tr>
        <td class="name">${esc(r.name)}</td>
        <td class="desc">${esc(r.delivers)}</td>
        <td class="cnt"><span class="count">${r.count}</span></td>
      </tr>`
    )
    .join("");

  const risks = m.risks.map((r) => `<li>${esc(r)}</li>`).join("");
  const decisions = m.decisions.map((d) => `<li>${esc(d)}</li>`).join("");

  const appendix = m.appendix
    .map((t) => {
      const sev = t.severity ?? "Severity not set";
      const flag = t.isFallback ? ` <span class="flag">NEEDS REVIEW</span>` : "";
      return `<tr>
        <td>${esc(t.plainTitle)}${flag}</td>
        <td>${esc(t.type)}</td>
        <td>${esc(sev)}</td>
        <td><span class="tag ${statusClass(t.status)}">${esc(statusText(t.status))}</span></td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Release Executive Report - ${esc(m.version)}</title>
<style>${CSS}</style>
</head>
<body>
<main class="page">

  <div class="eyebrow">Release notes · ${esc(m.program)}</div>
  <h1>${esc(m.headline)}</h1>

  <hr class="heavy-rule">

  <div class="status-row">
    <div>
      <div class="label">QA</div>
      <div class="value ${qaClass(m.qa_status)}">${esc(qaText(m.qa_status))}</div>
    </div>
    <div>
      <div class="label">Client approval</div>
      <div class="value ${clientClass(m.client_approval)}">${esc(clientText(m.client_approval))}</div>
    </div>
    <div>
      <div class="label">Release date</div>
      <div class="value">${esc(m.release_date ?? "To be set")}</div>
    </div>
  </div>

  <section class="section">
    <div class="label">The numbers</div>
    <div class="numbers">${numbers}</div>
  </section>

  <section class="section">
    <div class="label">What this release changes</div>
    <ol class="changes">${changes}</ol>
  </section>

  <section class="section scope">
    <div class="label">Scope by theme</div>
    <table class="themes"><tbody>${themes}</tbody></table>
  </section>

  ${m.client_approval !== "approved" ? `
  <section class="section two">
    <div>
      <div class="label" style="margin-bottom:16px">Risks</div>
      <ul>${risks}</ul>
    </div>
    <div>
      <div class="label" style="margin-bottom:16px">Decisions for the Product Owner</div>
      <ol>${decisions}</ol>
    </div>
  </section>` : ""}

  <details>
    <summary>Ticket detail (${c.total} items)</summary>
    <table class="appendix">
      <thead><tr><th>Title</th><th>Type</th><th>Severity</th><th>Status</th></tr></thead>
      <tbody>${appendix}</tbody>
    </table>
  </details>

  <div class="footer">${esc(m.program)} · Release v${esc(m.version)} · ${esc(m.report_date)}</div>
</main>
</body>
</html>
`;
}
