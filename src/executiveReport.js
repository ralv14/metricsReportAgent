// Executive release report logic, following RELEASE_REPORT_AGENT.md.
// Pure functions only: no Trello calls, no file writes. The HTML lives in executiveReportTemplate.js.

import { renderExecutiveHtml } from "./executiveReportTemplate.js";

const TYPES = ["bug", "feature", "improvement", "other"];
const STATUSES = ["ready", "testing", "pending", "done"];
const SEVERITIES = ["Critical", "High", "Medium", "Low"];
const QA_VALUES = ["approved", "pending", "failed"];
const CLIENT_VALUES = ["approved", "pending", "rejected"];

const isDone = (status) => status === "ready" || status === "done";
const isHigh = (severity) => severity === "High" || severity === "Critical"; // Critical treated as High for blocking rules
const unique = (arr) => arr.filter((v, i) => arr.indexOf(v) === i);

/** Strip bracket tags and requester names so titles read as plain prose (section 1 rules). */
export function plainTitle(title) {
  return title
    .replace(/^(PRD-\d+|\d+\s*-)\s*/i, "") // the ID is shown in its own column
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s*Requested by.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Section 1: required fields must be present; never generate a partial report. */
export function validateInput(input) {
  const missing = ["version", "qa_status", "client_approval"].filter((k) => !input[k]);
  if (missing.length) {
    throw new Error(`Executive report stopped: missing field(s) ${missing.join(", ")}. No partial report generated.`);
  }
  if (!QA_VALUES.includes(input.qa_status)) throw new Error(`Invalid qa_status "${input.qa_status}".`);
  if (!CLIENT_VALUES.includes(input.client_approval)) throw new Error(`Invalid client_approval "${input.client_approval}".`);
  if (!Array.isArray(input.tickets)) throw new Error("Executive report stopped: tickets must be an array.");

  for (const t of input.tickets) {
    if (!TYPES.includes(t.type)) throw new Error(`Ticket ${t.id}: invalid type "${t.type}".`);
    if (!STATUSES.includes(t.status)) throw new Error(`Ticket ${t.id}: invalid status "${t.status}".`);
    if (t.severity != null && !SEVERITIES.includes(t.severity)) {
      throw new Error(`Ticket ${t.id}: invalid severity "${t.severity}".`);
    }
  }
}

/** Section 2.2.4: stop with a clear error on a broken themes.json. */
export function validateThemes(config) {
  const errors = [];
  const themes = config.themes || [];
  if (!config.fallback_theme) errors.push("fallback_theme is missing");

  const ids = themes.map((t) => t.id);
  const names = themes.map((t) => t.name);
  const priorities = themes.map((t) => t.priority);
  const dupes = (arr) => arr.filter((v, i) => arr.indexOf(v) !== i);
  if (dupes(ids).length) errors.push(`duplicate theme id(s): ${dupes(ids).join(", ")}`);
  if (dupes(names).length) errors.push(`duplicate theme name(s): ${dupes(names).join(", ")}`);
  if (dupes(priorities).length) errors.push(`duplicate priority: ${dupes(priorities).join(", ")}`);
  for (const t of themes) {
    if (!t.keywords?.length && !t.labels?.length) errors.push(`theme "${t.id}" has no keywords and no labels`);
  }
  if (errors.length) throw new Error(`themes.json is invalid: ${errors.join("; ")}`);
}

/** Section 2.2.2: label match first, then keywords by priority, then fallback. Each ticket gets exactly one theme. */
export function classifyTickets(tickets, config) {
  const sorted = [...config.themes].sort((a, b) => a.priority - b.priority);
  const fallback = config.fallback_theme;

  return tickets.map((t) => {
    const labels = (t.labels || []).map((l) => l.toLowerCase());
    const byLabel = sorted.find((th) => (th.labels || []).some((l) => labels.includes(l.toLowerCase())));
    const title = t.title.toLowerCase();
    const byKeyword = sorted.find(
      (th) =>
        (!th.types || th.types.includes(t.type)) &&
        (th.keywords || []).some((k) => title.includes(k.toLowerCase()))
    );
    const theme = byLabel || byKeyword;
    return {
      ...t,
      plainTitle: plainTitle(t.title),
      themeId: theme ? theme.id : fallback.id,
      themeName: theme ? theme.name : fallback.name,
      isFallback: !theme,
    };
  });
}

/** Section 2.2.3: propose new themes from unclassified tickets. Proposals are returned, never activated. */
export function proposeThemes(tickets, config) {
  const needs = tickets.filter((t) => t.isFallback);
  const min = config.min_tickets_for_suggestion ?? 2;
  if (!config.auto_suggest_new_themes || needs.length < min) return [];

  const STOP = new Set(["when", "after", "from", "with", "during", "that"]);
  const counts = new Map();
  for (const t of needs) {
    const words = (t.plainTitle.match(/\b[A-Za-z]{4,}\b/g) || []).map((w) => w.toLowerCase());
    const acronyms = (t.plainTitle.match(/\b[A-Z]{2,}\b/g) || []).map((w) => w.toLowerCase());
    for (const term of unique([...words, ...acronyms])) {
      if (STOP.has(term)) continue;
      counts.set(term, (counts.get(term) || 0) + 1);
    }
  }

  const proposals = [];
  for (const [term, n] of counts) {
    if (n < min) continue;
    const alreadyKeyword = config.themes.some((th) =>
      (th.keywords || []).some((k) => k.toLowerCase() === term)
    );
    if (alreadyKeyword) continue;
    const typeCounts = {};
    needs.filter((t) => t.plainTitle.toLowerCase().includes(term)).forEach((t) => {
      typeCounts[t.type] = (typeCounts[t.type] || 0) + 1;
    });
    const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0][0];
    proposals.push({
      name: term.charAt(0).toUpperCase() + term.slice(1),
      keywords: [term],
      types: [topType],
      ticket_ids: needs.filter((t) => t.plainTitle.toLowerCase().includes(term)).map((t) => t.id),
    });
  }
  return proposals;
}

/** Section 3.2: first matching rule wins. */
function overallStatus(input, tickets) {
  const highOpen = tickets.some((t) => t.type === "bug" && isHigh(t.severity) && !isDone(t.status));
  if (input.qa_status === "failed" || highOpen) return "Blocked";
  if (tickets.some((t) => t.status === "pending" || t.status === "testing")) return "In progress";
  const allReady = tickets.every((t) => isDone(t.status));
  if (allReady && input.qa_status === "approved" && input.client_approval === "pending") {
    return "QA approved, awaiting client approval";
  }
  if (allReady && input.qa_status === "approved" && input.client_approval === "approved") return "Ready to release";
  return "In progress";
}

const STATUS_PHRASE = {
  "Ready to release": "ready to release",
  "QA approved, awaiting client approval": "QA-approved and waiting on client sign-off",
  "In progress": "in progress",
  Blocked: "blocked",
};

/** Title as a clause inside a sentence: no trailing full stop. */
const clause = (t) => t.plainTitle.replace(/[.]+$/, "");

/** Section 4.2: key messages, priority order, max 4. Describes what changed, claims no impact or metrics. */
function keyMessages(tickets, themeRows, config) {
  const messages = [];
  const highBugs = tickets.filter((t) => t.type === "bug" && isHigh(t.severity));
  if (highBugs.length) {
    const themes = unique(highBugs.map((t) => t.themeName));
    messages.push(
      `${highBugs.length} High-severity bug${highBugs.length === 1 ? " is" : "s are"} fixed, in ${themes.join(" and ")}.`
    );
  }

  const cloudTheme = config.themes.find((th) => th.id === "cloud-reliability");
  const cloudRows = tickets.filter((t) => t.themeId === "cloud-reliability");
  if (cloudTheme && cloudRows.length) {
    messages.push(`Cloud reliability: ${cloudRows.length} item${cloudRows.length === 1 ? "" : "s"}. ${cloudTheme.description}`);
  }

  const features = tickets.filter((t) => t.type === "feature");
  const improvements = tickets.filter((t) => t.type === "improvement");
  if (features.length || improvements.length) {
    const parts = [];
    if (features.length) parts.push(`New features: ${features.map(clause).join("; ")}.`);
    if (improvements.length) {
      const shown = improvements.slice(0, 3).map(clause);
      const more = improvements.length > 3 ? ` and ${improvements.length - 3} more` : "";
      parts.push(`Improvements: ${shown.join("; ")}${more}.`);
    }
    messages.push(parts.join(" "));
  }

  const others = tickets.filter((t) => t.type === "other" && t.themeId !== "cloud-reliability");
  if (messages.length < 4 && others.length) {
    messages.push(`Other items: ${others.map(clause).join("; ")}.`);
  }
  return messages.slice(0, 4);
}

/** Section 5: at most 5 risks, in fixed order. */
function risksFor(input, tickets, proposals) {
  const risks = [];
  if (input.client_approval !== "approved") {
    risks.push("No release date can be committed until client approval is received.");
  }
  const cloud = tickets.filter((t) => t.themeId === "cloud-reliability");
  if (cloud.length) {
    risks.push("Cloud reliability issues are the most visible to users if they recur in production.");
  }
  const cloudwatch = tickets.some((t) =>
    /cloudwatch/i.test(t.title || "") || (t.labels || []).some((l) => /cloudwatch/i.test(l))
  );
  if (cloudwatch) {
    risks.push("CloudWatch is for internal support purposes.");
  }
  const unrated = tickets.filter((t) => t.type === "bug" && t.severity == null);
  if (unrated.length) {
    risks.push(`${unrated.length} defect(s) have no severity rating (${unrated.map((t) => t.id).join(", ")}).`);
  }
  const unclassified = tickets.filter((t) => t.isFallback);
  if (unclassified.length) {
    risks.push(`${unclassified.length} item(s) could not be classified.`);
  }
  if (proposals.length) {
    risks.push(`Proposed new theme(s): ${proposals.map((p) => p.name).join(", ")}. Pending review.`);
  }
  return risks.length ? risks.slice(0, 5) : ["No open risks identified."];
}

/** Build the full report model and run the section 8 checks. Throws instead of publishing bad data. */
export function buildExecutiveModel(input, config) {
  validateInput(input);
  validateThemes(config);

  const normalized = input.tickets.map((t) => ({ ...t, severity: t.severity ?? null, labels: t.labels || [] }));
  const tickets = classifyTickets(normalized, config);
  const total = tickets.length;

  // Section 8 checks
  const byType = (type) => tickets.filter((t) => t.type === type).length;
  const counts = {
    total,
    bug: byType("bug"),
    feature: byType("feature"),
    improvement: byType("improvement"),
    other: byType("other"),
    ready: tickets.filter((t) => isDone(t.status)).length,
    testing: tickets.filter((t) => t.status === "testing").length,
    pending: tickets.filter((t) => t.status === "pending").length,
  };
  if (counts.bug + counts.feature + counts.improvement + counts.other !== total) {
    throw new Error("Validation failed: type counts do not sum to total tickets.");
  }
  if (counts.ready + counts.testing + counts.pending !== total) {
    throw new Error("Validation failed: ready + testing + pending does not equal total. No percentage rendered.");
  }
  const ids = tickets.map((t) => t.id).filter((id) => id != null);
  if (new Set(ids).size !== ids.length) {
    throw new Error("Validation failed: duplicate ticket IDs.");
  }
  if (tickets.some((t) => /\[[^\]]*\]/.test(t.plainTitle))) {
    throw new Error("Validation failed: a plain title still contains bracket tags.");
  }

  const bugs = tickets.filter((t) => t.type === "bug");
  const severity = {
    High: bugs.filter((t) => t.severity === "High").length,
    Critical: bugs.filter((t) => t.severity === "Critical").length,
    Medium: bugs.filter((t) => t.severity === "Medium").length,
    Low: bugs.filter((t) => t.severity === "Low").length,
    notSet: bugs.filter((t) => t.severity == null).length,
  };

  const status = overallStatus(input, tickets);
  const statusPhrase = STATUS_PHRASE[status];
  const headline = `Version ${input.version} is ${statusPhrase}. ${counts.ready} of ${total} items are complete.`;

  // Section 3.4 stages: first stage not done is current; Release is always pending.
  const allDev = counts.ready === total;
  const flags = [allDev, input.qa_status === "approved", input.client_approval === "approved", !!input.release_date];
  const firstOpen = flags.indexOf(false);
  const stageNames = ["Development", "QA", "Client approval", "Release date", "Release"];
  const stages = stageNames.map((name, i) => {
    if (i === 4) return { name, state: "pending" };
    if (firstOpen === -1 || i < firstOpen) return { name, state: "done" };
    return { name, state: i === firstOpen ? "current" : "pending" };
  });

  const themeRows = [];
  const orderedThemes = [...config.themes].sort((a, b) => a.priority - b.priority);
  for (const th of orderedThemes) {
    const rows = tickets.filter((t) => t.themeId === th.id);
    if (!rows.length && !th.show_when_empty) continue;
    themeRows.push({
      name: th.name,
      count: rows.length,
      delivers: th.description,
      status: rows.every((t) => isDone(t.status)) ? "Ready" : "In progress",
    });
  }
  const review = tickets.filter((t) => t.isFallback);
  if (review.length) {
    themeRows.push({
      name: config.fallback_theme.name,
      count: review.length,
      delivers: "Not matched by any theme. Listed in the appendix for review.",
      status: review.every((t) => isDone(t.status)) ? "Ready" : "In progress",
    });
  }
  if (themeRows.reduce((s, r) => s + r.count, 0) !== total) {
    throw new Error("Validation failed: theme table counts do not sum to total tickets.");
  }

  const proposals = proposeThemes(tickets, config);
  const approved = input.client_approval === "approved";
  const decisions = [
    status === "Ready to release" ? "Confirm the release window." : "Who follows up on client approval, and by when.",
    // Only relevant while approval is pending; once approved, the release date is no longer a decision.
    ...(approved ? [] : ["The target release date to set once approval is received."]),
    "Whether release notes or What's New content go out at launch.",
  ];

  return {
    version: input.version,
    program: input.program || "",
    report_date: input.report_date,
    qa_status: input.qa_status,
    client_approval: input.client_approval,
    release_date: input.release_date ?? null,
    owner: input.owner || "Product Owner",
    counts,
    severity,
    status,
    headline,
    stages,
    keyMessages: keyMessages(tickets, themeRows, config),
    themeRows,
    risks: risksFor(input, tickets, proposals),
    decisions,
    proposals,
    appendix: tickets,
  };
}

/** Full build: model, HTML and file name (section 9). */
export function buildExecutiveReport(input, config) {
  const model = buildExecutiveModel(input, config);
  const html = renderExecutiveHtml(model);
  const filename = `release-report-${model.version}-${model.report_date}.html`;
  return { model, html, filename };
}
