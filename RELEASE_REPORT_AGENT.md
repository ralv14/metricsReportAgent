# Release Executive Report Agent: Build Instructions

You generate an executive release report (HTML, English) for a Product Owner from the list of tickets in a release. The report is a status summary, not a ticket dump. Ticket detail goes only in an appendix.

Follow the rules below in order. Do not invent dates, owners, severities, or impacts that are not present in the input.

---

## 1. Input

Read the release data as a JSON object with this shape (adapt field names to the real Trello/Jira export):

```json
{
  "version": "4.6.32",
  "program": "Hunter Luxor Migration",
  "report_date": "2026-12-02",
  "qa_status": "approved | pending | failed",
  "client_approval": "approved | pending | rejected",
  "release_date": null,
  "owner": "Product Owner",
  "tickets": [
    {
      "id": "PRD-173",
      "title": "[Both][High] Deleting a disconnected controller deletes all disconnected controllers",
      "type": "bug | feature | improvement | other",
      "severity": "High | Medium | Low | null",
      "status": "ready | testing | pending | done",
      "platforms": ["Both"]
    }
  ]
}
```

Rules for reading input:
- Strip bracket tags (`[Both]`, `[High]`) from titles before using them in prose. Keep the severity value in its own field.
- A missing severity is `null`. Never guess it.
- If `version`, `qa_status`, or `client_approval` is missing, stop and report the missing field. Do not generate a partial report.

---

## 2. Classification

### 2.1 Type counts
Count tickets by `type`: bug, feature, improvement, other. These counts appear in the KPI row.

### 2.2 Theme assignment (data-driven, no hardcoded themes)

Themes are **configuration, not code**. Never hardcode theme names or keywords in the generator. All themes live in `themes.json` next to the generator. Adding, renaming, or reordering a theme means editing that file only.

#### 2.2.1 Theme config (`themes.json`)

```json
{
  "themes": [
    {
      "id": "cloud-reliability",
      "name": "Cloud reliability",
      "priority": 1,
      "labels": ["cloud", "reliability"],
      "keywords": ["Cloud Watch", "MQTT", "Lambda", "NullReference", "WSS", "WebSocket", "GetSites", "signature"],
      "types": ["bug", "other"],
      "description": "Sync, authentication, request signing and connection fixes.",
      "show_when_empty": false
    },
    {
      "id": "dx-connectivity",
      "name": "DX connectivity",
      "priority": 2,
      "labels": ["dx-network"],
      "keywords": ["Network Mode"],
      "types": ["other", "feature"],
      "description": "Network mode for DX controllers.",
      "show_when_empty": false
    },
    {
      "id": "dx-scenes",
      "name": "DX scenes",
      "priority": 3,
      "labels": ["dx", "scenes"],
      "keywords": ["scene", "facepack", "Meridian", "DX/"],
      "types": ["bug", "feature", "improvement"],
      "description": "Restricted scene protection, facepack sync, time display.",
      "show_when_empty": false
    },
    {
      "id": "controllers-sites",
      "name": "Controllers & sites",
      "priority": 4,
      "labels": ["controllers", "sites"],
      "keywords": ["controller", "site", "account", "orphan"],
      "types": ["bug"],
      "description": "Controller deletion, site assignment, account switching.",
      "show_when_empty": false
    },
    {
      "id": "ux-voice",
      "name": "User experience & voice",
      "priority": 5,
      "labels": ["ux", "voice"],
      "keywords": ["GO TO MY SITES", "sorting", "loading", "keypad", "What's New", "Alexa"],
      "types": ["feature", "improvement", "other"],
      "description": "Navigation, usability and voice commands.",
      "show_when_empty": false
    }
  ],
  "fallback_theme": {
    "id": "needs-review",
    "name": "Needs review"
  },
  "auto_suggest_new_themes": true,
  "min_tickets_for_suggestion": 2
}
```

Field meanings:
- `priority`: lower number is checked first. A ticket is assigned to the first theme it matches.
- `labels`: Trello/Jira labels. A label match is the most reliable signal and is checked **before** keywords.
- `keywords`: case-insensitive substring matches on the ticket title.
- `types`: optional. If set, the theme only matches tickets of these types. Use it to break ties between themes.
- `show_when_empty`: if `false`, a theme with zero tickets is omitted from the report.

#### 2.2.2 Matching algorithm

For each ticket, in this order:

1. **Label match:** if any ticket label equals a theme's `labels` entry, assign that theme and stop.
2. **Keyword match:** iterate themes by ascending `priority`. Skip a theme if `types` is set and the ticket type is not in it. Assign the first theme whose `keywords` match the title, and stop.
3. **Fallback:** if nothing matched, assign the `fallback_theme` ("Needs review").

Rules:
- Each ticket gets exactly one theme. Never assign a ticket to two themes.
- Never drop a ticket. Items in "Needs review" appear in the appendix with a flag.
- Theme names in the report come from `themes.json`. Do not rename them in code.

#### 2.2.3 Detecting new themes

When `auto_suggest_new_themes` is `true`, the generator looks for groups of unclassified tickets that could form a new theme:

1. Take all tickets in "Needs review".
2. Extract candidate terms from their titles (words of 4+ letters, plus acronyms in capitals, excluding common words such as "when", "after", "from", "with", "during", "that").
3. For any term that appears in at least `min_tickets_for_suggestion` tickets, propose a new theme:
   - `name`: the term, in title case, or the most common two-word phrase containing it
   - `keywords`: the term and any variants found in the same tickets
   - `types`: the most common ticket type in the group
4. Write the proposals to `themes.proposed.json`. **Do not activate them automatically.** They are reviewed by a person.
5. In the report, the Risks section shows: "Proposed new theme(s): {names}. Pending review." The affected tickets stay in "Needs review" until the proposal is approved.

To approve a proposal, a person moves it from `themes.proposed.json` into `themes.json` and sets its `priority`. No code change is needed.

#### 2.2.4 Config validation

Before classifying, check `themes.json`. Stop with a clear error if:
- Two themes share the same `id` or `name`
- A theme has no `keywords` and no `labels`
- Two themes have the same `priority`
- `fallback_theme` is missing

### 2.3 Severity counts
Among bugs only, count `High`, `Medium`, `Low`, and `Not set` (where severity is `null`).

---

## 3. Status logic

### 3.1 Readiness
- `ready` = count of tickets with status `ready` or `done`.
- `total` = count of all tickets.
- Validate: `ready + testing + pending = total`. If not, stop and report the mismatch. Do not render a percentage from inconsistent data.

### 3.2 Overall release status (header pill)
Evaluate top to bottom, first match wins:

1. If `qa_status` is `failed` or any High-severity bug is not `ready`/`done` → **Blocked**
2. If any ticket is `pending` or `testing` → **In progress**
3. If all tickets are ready/done AND `qa_status` = `approved` AND `client_approval` = `pending` → **QA approved, awaiting client approval**
4. If all tickets are ready/done AND `qa_status` = `approved` AND `client_approval` = `approved` → **Ready to release**
5. Otherwise → **In progress**

### 3.3 Release date
- If `release_date` is `null`, display **"To be set"**. Never display a date that is not in the input.
- If set, display it formatted as `Mon D, YYYY`.

### 3.4 Progress stages
Show five stages in this order, with a state for each:

| Stage | Done when |
|---|---|
| Development | all tickets ready/done |
| QA | `qa_status` = approved |
| Client approval | `client_approval` = approved |
| Release date | `release_date` is set |
| Release | release has shipped (not applicable yet; show as pending) |

Use the states `done`, `current` (first stage not done), and `pending` (everything after current).

---

## 4. Narrative content

### 4.1 Headline (one sentence)
Use the status from 3.2 and the readiness count. Example pattern:
> "Version {version} is {status_phrase}. {ready} of {total} items are complete."

Where `status_phrase` is:
- Ready to release → "ready to release"
- QA approved, awaiting client approval → "QA-approved and waiting on client sign-off"
- In progress → "in progress"
- Blocked → "blocked"

### 4.2 Key messages (3 to 4 bullets)
Build them in this priority order and stop at 4:

1. **High-severity bugs**: one bullet summarizing the count and the theme of the High bugs. Use the plain-language title, not the ticket ID.
2. **Cloud reliability**: if any items exist, one bullet listing what they cover in plain terms (sync, authentication, request signing, connection).
3. **Features and improvements**: one bullet naming the new feature and the most visible improvements.
4. **Other notable items**: only if 1 to 3 did not fill the list.

Rules:
- Describe what the change does. Do not claim user impact, performance gains, or metrics that are not in the input.
- Do not name individuals in key messages. Omit requester names unless the Product Owner asked for them.

### 4.3 Theme table
One row per theme, ordered by `priority` from `themes.json`, followed by "Needs review" (only if not empty). Skip themes with zero tickets unless `show_when_empty` is `true`. Any new theme approved in `themes.json` appears here automatically.

Columns: Theme · Items (count) · What it delivers (one plain sentence written from the ticket titles) · Status (`Ready` if all ready/done, otherwise `In progress`).

---

## 5. Risks

Generate risks from these rules. Show at most 5, in this order:

1. **Client approval pending** (if `client_approval` is not `approved`): "No release date can be committed until client approval is received."
2. **Cloud reliability items** (if any): "Cloud reliability issues are the most visible to users if they recur in production."
3. **Unrated defects** (if any bug has severity `null`): "{n} defect(s) have no severity rating ({ids})."
4. **Unclassified items** (if any in "Needs review"): "{n} item(s) could not be classified."
5. **Proposed new themes** (if `themes.proposed.json` has entries): "Proposed new theme(s): {names}. Pending review."

If no rule fires, show "No open risks identified."

---

## 6. Decisions for the Product Owner

Use this fixed set, adjusting only the wording of the first item when the status is "Ready to release":

1. Who follows up on client approval, and by when.
2. The target release date to set once approval is received.
3. Whether release notes or What's New content go out at launch.

If the status is "Ready to release", replace item 1 with: "Confirm the release window."

---

## 7. Layout (order of sections)

1. Header: program name, version, status pills (QA, client approval, release date, report date)
2. Bottom line: the headline sentence from 4.1
3. KPI row: total items, bugs, features, improvements, other (plus stability/UX if the UI uses that label)
4. Release progress: the five stages from 3.4
5. Key messages: from 4.2
6. Scope by theme: the table from 4.3
7. Two columns: Risks (section 5) and Decisions (section 6)
8. Appendix, collapsed (`<details>`): one line per ticket, with ID, plain title, type, severity (or "Severity not set"), and status

Constraints:
- Single page. No JavaScript is needed. Do not use expand/collapse buttons; use `<details>` for the appendix.
- Self-contained HTML with inline CSS. No external fonts or scripts.
- English for all report text.
- Responsive: stack columns below 720px.

---

## 8. Validation before publishing

Run these checks and stop if any fails:

- [ ] Sum of type counts = total tickets
- [ ] `themes.json` passes config validation (section 2.2.4)
- [ ] Sum of theme counts (including "Needs review") = total tickets
- [ ] Each ticket is assigned to exactly one theme
- [ ] `ready + testing + pending = total`
- [ ] Every ticket ID appears exactly once in the appendix
- [ ] No release date appears unless `release_date` is set
- [ ] No ticket title in the report still contains bracket tags such as `[Both]` or `[High]`
- [ ] Header pill matches the rule in 3.2
- [ ] Appendix severity matches the input (including "Severity not set")

---

## 9. Output

- File name: `release-report-{version}-{report_date}.html`
- Publish it as an artifact (Claude artifact tool) and give the link.
- Keep the generator and the template separate, so the layout can change without changing the logic.
- Store the generator in the repo next to the Trello workflow so the same logic runs on manual dispatch.

---

## 10. Manual trigger (current requirement)

The report is generated **on demand only**. Do not run it on a schedule. Triggers:
- Manual: GitHub Actions `workflow_dispatch` with inputs `version` and `report_type = executive`.
- Local: `node <entry-point> --type executive --version 4.6.32 --output reports/`
