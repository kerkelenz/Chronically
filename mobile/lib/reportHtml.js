import { buildTrendChartSvg, formatApptDatePdf, DOW_LABELS } from "./reportData";
import { resolveReportOptions } from "../theme/reportOptions";
import { CHART_ABOVE, CHART_BELOW } from "../theme/reportChart";

const FOOTER = `<div class="footer">Self-reported data recorded by the patient via Chronically (mychronically.app)</div>`;

// Free-text the patient typed (notes, names) lands in an HTML document — escape
// it so a stray < or & can't break the report.
const esc = (s) =>
  String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

// Build <tbody> rows from a 2D array. centerCols: 0-indexed columns that get class="center".
const trows = (rows, centerCols = []) =>
  rows.map((cells) =>
    `<tr>${cells.map((c, i) =>
      `<td${centerCols.includes(i) ? ' class="center"' : ""}>${c ?? "—"}</td>`
    ).join("")}</tr>`
  ).join("\n    ");

// Most of these are printed in black and white: words are never lighter than
// #555555, nothing is smaller than 7pt, and rules are #BBBBBB so they survive a
// photocopy. Headings and table heads are the brand's plum rather than its
// lavender, which prints as a mid grey. The web report uses the same values.
const css = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Lato', Arial, Helvetica, sans-serif;
    font-size: 9pt;
    color: #2D2540;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .page { padding: 28px 32px; }

  .report-title {
    font-family: 'Playfair Display', Georgia, 'Times New Roman', serif;
    font-weight: 500;
    font-size: 14pt;
    color: #5A3A60;
    margin-bottom: 5px;
  }
  .report-meta { font-size: 8pt; color: #555555; margin-bottom: 2px; }
  .report-subtitle { font-size: 8.5pt; font-style: italic; color: #555555; margin-bottom: 3px; }

  /* Brand lockup: the C-and-sprig mark on a purple tile, as the app's own
     header shows it. The artwork is white, so on paper it needs the tile —
     without it the mark would print as nothing. */
  .report-head { display: flex; align-items: center; gap: 10px; }
  .brand-mark {
    width: 34px;
    height: 34px;
    flex: none;
    border-radius: 8px;
    background: rgb(124, 107, 174);
    text-align: center;
    line-height: 34px;
  }
  .brand-mark img { width: 23px; height: 23px; vertical-align: middle; }

  .section-title {
    font-size: 11pt;
    font-weight: 700;
    color: #5A3A60;
    margin: 14px 0 6px;
    /* a heading never strands alone at the bottom of a page */
    page-break-after: avoid;
  }

  .glance {
    background: rgb(240, 235, 248);
    border-radius: 6px;
    border: 1px solid #BBBBBB;
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 8px 0 12px;
    overflow: hidden;
    /* small atomic block — keep the whole 2×2 together */
    page-break-inside: avoid;
  }
  .glance-cell { padding: 10px 14px; }
  .glance-cell:nth-child(1),
  .glance-cell:nth-child(2) { border-bottom: 1px solid #BBBBBB; }
  .glance-cell:nth-child(odd) { border-right: 1px solid #BBBBBB; }
  /* a full-width cell closes the block, so it draws its own top rule rather
     than relying on the 2-up cells above it */
  .glance-cell.full {
    grid-column: 1 / -1;
    border-right: none;
    border-top: 1px solid #BBBBBB;
  }
  .glance-label { font-size: 7pt; color: #555555; margin-bottom: 3px; }
  .glance-value { font-size: 10pt; font-weight: 700; color: #2D2540; }

  /* the panels share one date axis, so they stay on one page */
  .chart-wrap { margin: 6px 0 10px; page-break-inside: avoid; }
  .chart-wrap .framing { margin-bottom: 2px; }
  .no-data { font-size: 8pt; color: #555555; margin: 6px 0 12px; }

  /* tables split across pages, with the header row repeating and no row torn */
  table { width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 10px; page-break-inside: auto; }
  tr { page-break-inside: avoid; }
  thead { display: table-header-group; }
  thead th {
    background: #5A3A60;
    color: #fff;
    font-weight: 700;
    font-size: 9pt;
    padding: 4px 6px;
    border: 1px solid #5A3A60;
  }
  tbody td { color: #2D2540; padding: 3px 6px; border: 1px solid #BBBBBB; }
  .center { text-align: center; }
  .muted   { color: #555555; }

  /* small atomic strip — keep the averages row on one page */
  .averages-table { page-break-inside: avoid; }
  .averages-table tbody td {
    font-size: 13pt;
    font-weight: 700;
    text-align: center;
    padding: 6px 4px;
  }

  .notable-table { border: none; }
  .notable-table td { border: none; }
  .notable-cell { padding: 3px 0; font-size: 8pt; }

  /* a day row and its note stay together, like the medication groups */
  tbody.day-group { page-break-inside: avoid; }

  .flare-summary { font-size: 9pt; color: #2D2540; margin-bottom: 4px; }
  /* heading, summary and list together: iOS ignores page-break-after */
  .flares { page-break-inside: avoid; }

  /* Observed Patterns — borderless cards, one per row so none is torn */
  .framing { font-size: 7.5pt; font-style: italic; color: #555555; margin-bottom: 6px; }
  .patterns-table { border: none; }
  .patterns-table td { border: none; }
  .pattern-cell { padding: 4px 0 6px; }
  .pattern-headline { font-size: 9pt; font-weight: 700; color: #2D2540; }
  .pattern-body { font-size: 8pt; color: #2D2540; margin-top: 1px; }
  .pattern-evidence { font-size: 7pt; color: #555555; margin-top: 1px; }

  /* medication notes sit under their row, full width, so nothing is truncated */
  .note-row td {
    font-size: 7.5pt;
    font-style: italic;
    color: #555555;
    border-top: none;
    padding: 2px 6px 4px 10px;
  }
  /* each medication and its note stay together across a page break */
  tbody.med-group { page-break-inside: avoid; }

  .dow-table tbody td {
    font-size: 11pt;
    font-weight: 700;
    text-align: center;
    padding: 5px 4px;
  }

  .footer {
    margin-top: 24px;
    font-size: 7pt;
    color: #555555;
    text-align: center;
    border-top: 1px solid #BBBBBB;
    padding-top: 8px;
  }
`;

// Returns a complete HTML string for the doctor report — one continuous
// document (summary → medications & appointments → daily logs) that the print
// engine paginates naturally, rather than fixed chapters on hard page breaks.
//
// The range and the sections were fixed when computeReportData ran; `options`
// here is read only for `heading`, so a caller can title the same data
// differently. Without one, the heading computeReportData resolved is used.
export function buildReportHtml(data, username, insights = null, logoUri = null, options = {}) {
  const { range, titles, truncation, flareSummary, flareRows, medChangeRows, helpedTableRows } = data;
  const has = (key) => range.sections.has(key);
  const heading = options && options.heading !== undefined
    ? resolveReportOptions({ heading: options.heading }, data.todayStr).heading
    : range.heading;
  const {
    periodCheckIns, totalDaysTracked, dailyData, chartFlares,
    avgPain, avgMood, avgEnergy, avgAnxiety, avgAppetite, avgSleep,
    symptomStats, notableLines,
    glanceAdherenceText, glanceSevereText, glanceMostFreqSymptom,
    periodStart, periodEnd, generatedDate,
    medications, prnTaken,
    medListRows, medListNotes, adherenceRows, medLogRows,
    dailyRows, adherenceByDay, skipReasonRows, recentAppts, upcomingAppts, hasWeather,
    hasPain, hasSleep, untrackedNote, dailyNotes,
  } = data;

  // ── Page 1 helpers ────────────────────────────────────────────────────────

  const daysWithAnyData = dailyData.filter(
    (d) => d.pain !== null || d.mood !== null || d.energy !== null || d.anxiety !== null || d.appetite !== null
  );
  const chartHtml = daysWithAnyData.length < 2
    ? `<p class="no-data">Not enough data to display a trend chart.</p>`
    : `<p class="framing">${CHART_ABOVE}</p>
    ${buildTrendChartSvg(dailyData, chartFlares)}
    <p class="framing">${CHART_BELOW}</p>`;

  const notableRowsHtml = notableLines.length > 0
    ? notableLines.map((line) => `<tr><td class="notable-cell">${line}</td></tr>`).join("\n    ")
    : `<tr><td class="notable-cell muted">No severe days recorded in this period.</td></tr>`;

  const symptomRowsHtml = symptomStats.length > 0
    ? trows(symptomStats.map((s) => [s.name, s.days, `${s.percentage}%`]), [1, 2])
    : `<tr><td colspan="3" class="center muted">No symptoms logged in this period</td></tr>`;

  // ── Page 2 helpers ────────────────────────────────────────────────────────

  const MED_COLS = ["Name", "Type", "Dosage", "Schedule", "Status"];
  const medListHeadHtml = MED_COLS.map((h) => `<th>${h}</th>`).join("");
  // one <tbody> per medication so its note can't be orphaned onto the next page
  const medListBodyHtml = medications.length === 0
    ? `<tbody><tr><td colspan="${MED_COLS.length}" class="center muted">No medications tracked</td></tr></tbody>`
    : medListRows.map((cells, i) => {
        const row = `<tr>${cells.map((c) => `<td>${c ?? "—"}</td>`).join("")}</tr>`;
        const note = medListNotes[i];
        const noteRow = note
          ? `<tr class="note-row"><td colspan="${MED_COLS.length}">${esc(note)}</td></tr>`
          : "";
        return `<tbody class="med-group">${row}${noteRow}</tbody>`;
      }).join("\n    ");

  const adherenceBodyHtml = adherenceRows.length === 0
    ? `<tr><td colspan="6" class="center muted">No scheduled medications in this period</td></tr>`
    : trows(adherenceRows, [1, 2, 3, 4, 5]);

  const prnLineHtml = prnTaken > 0
    ? `<p class="no-data">As-needed doses taken: ${prnTaken}</p>`
    : "";

  const dowBodyHtml = `<tr>${adherenceByDay.map((p) => `<td class="center">${p ?? "—"}</td>`).join("")}</tr>`;

  const skipBodyHtml = skipReasonRows.length > 0
    ? trows(skipReasonRows, [1])
    : `<tr><td colspan="2" class="muted">No doses were skipped in this period</td></tr>`;

  const recentApptBodyHtml = recentAppts.length > 0
    ? trows(recentAppts.map((a) => [
        formatApptDatePdf(a.date), a.doctorName || "—", a.specialty || "—",
        a.reason || "—", a.notesAfter || "—",
      ]))
    : `<tr><td colspan="5" class="center muted">No appointments in this period</td></tr>`;

  const upcomingApptBodyHtml = upcomingAppts.length > 0
    ? trows(upcomingAppts.map((a) => [
        formatApptDatePdf(a.date), a.doctorName || "—", a.specialty || "—",
        a.reason || "—", a.notesBefore || "—",
      ]))
    : `<tr><td colspan="5" class="center muted">No upcoming appointments</td></tr>`;

  // ── Page 3 helpers ────────────────────────────────────────────────────────

  // Date, then the numeric metrics, then Symptoms (and Weather). Pain drops out
  // when nobody answered it, so the centred columns are counted rather than
  // hardcoded: 4 metrics without pain, 5 with.
  const dailyMetricCount = hasPain ? 5 : 4;
  const dailyCenterCols = Array.from({ length: dailyMetricCount }, (_, i) => i + 1);
  // One <tbody> per day so a note can never be torn from the row it belongs to.
  // The note is the user's own free text, so it goes through esc() — trows()
  // does not escape, which is safe for the numbers it normally carries.
  const dailyColCount = dailyRows.length > 0 ? dailyRows[0].length : dailyMetricCount + 2;
  const dailyBodyHtml = dailyRows.map((cells, i) => {
    const row = `<tr>${cells.map((c, col) =>
      `<td${dailyCenterCols.includes(col) ? ' class="center"' : ""}>${c ?? "—"}</td>`
    ).join("")}</tr>`;
    const note = (dailyNotes || [])[i];
    const noteRow = note
      ? `<tr class="note-row"><td colspan="${dailyColCount}">${
          note.split("\n").map((line) => esc(line)).join("<br/>")
        }</td></tr>`
      : "";
    return `<tbody class="day-group">${row}${noteRow}</tbody>`;
  }).join("\n    ");
  const dailyMetricW = hasWeather ? 8 : 9;
  const dailyHeadHtml = [
    `<th style="width:8%">Date</th>`,
    ...(hasPain ? [`<th style="width:${dailyMetricW}%">Pain</th>`] : []),
    `<th style="width:${dailyMetricW}%">Mood</th>`,
    `<th style="width:${dailyMetricW}%">Enrg</th>`,
    `<th style="width:${dailyMetricW}%">Anx</th>`,
    `<th style="width:${dailyMetricW}%">App</th>`,
    `<th${hasWeather ? ' style="width:22%"' : ""}>Symptoms</th>`,
    ...(hasWeather ? [`<th style="width:20%">Weather</th>`] : []),
  ].join("\n        ");

  const medLogBodyHtml = medLogRows.length > 0
    ? trows(medLogRows)
    : `<tr><td colspan="7" class="center muted">No medication logs in this period</td></tr>`;

  // ── Assemble ──────────────────────────────────────────────────────────────

  // Observed Patterns is a bonus section: no insights (API down, or too few
  // days for a pattern to clear the thresholds) simply means no section.
  const patternCards = has("patterns") ? insights?.cards || [] : [];
  const patternsHtml = patternCards.length === 0 ? "" : `
  <div class="section-title">Observed Patterns</div>
  <p class="framing">Associations in this patient's self-reported data over the last 90 days. Correlational only — not causal, and not clinically validated.</p>
  <table class="patterns-table">
    <tbody>
    ${patternCards.map((c) => `<tr><td class="pattern-cell">
        <div class="pattern-headline">${esc(c.headline)}</div>
        <div class="pattern-body">${esc(c.body)}</div>
        <div class="pattern-evidence">${esc(c.evidence)}</div>
      </td></tr>`).join("\n    ")}
    </tbody>
  </table>
`;

  // ── The three optional sections — absent when there's nothing to show ──────

  const flaresHtml = !has("flares") || flareRows.length === 0 ? "" : `
  <div class="flares">
  <div class="section-title">Flares</div>
  <p class="flare-summary">${esc(flareSummary)}</p>
  <table class="notable-table">
    ${flareRows.map((f) => `<tbody class="day-group"><tr><td class="notable-cell">${esc(f.line)}</td></tr>${
      f.note ? `<tr class="note-row"><td>${esc(f.note)}</td></tr>` : ""
    }</tbody>`).join("\n    ")}
  </table>
  </div>
`;

  const medChangesHtml = !has("medChanges") || medChangeRows.length === 0 ? "" : `
  <div class="section-title">Medication Changes</div>
  <p class="framing">Changes the patient recorded in Chronically. "Added" is when a medication was added to the app.</p>
  <table>
    <thead>
      <tr>
        <th style="width:16%">Date</th>
        <th style="width:28%">Medication</th>
        <th>Change</th>
      </tr>
    </thead>
    <tbody>
    ${medChangeRows.map((r) => `<tr><td>${esc(r.date)}</td><td>${esc(r.medName)}</td><td>${
      r.lines.map((line) => esc(line)).join("<br/>")
    }</td></tr>`).join("\n    ")}
    </tbody>
  </table>
`;

  const helpedHtml = !has("helped") || helpedTableRows.length === 0 ? "" : `
  <div class="section-title">As-needed Ratings</div>
  <p class="framing">The patient's own note, after taking an as-needed dose, of whether it helped.</p>
  <table>
    <thead>
      <tr>
        <th style="width:29%">Medication</th>
        <th style="width:13%">Taken</th>
        <th>Ratings</th>
      </tr>
    </thead>
    <tbody>
    ${helpedTableRows.map((r) => `<tr><td>${esc(r.name)}</td><td class="center">${r.taken}</td><td>${esc(r.ratings)}</td></tr>`).join("\n    ")}
    </tbody>
  </table>
`;

  const medsChapter = has("medications") || has("adherence") || has("skipReasons") ||
    has("appointments") || medChangesHtml !== "" || helpedHtml !== "";
  const logsChapter = has("dailyLog") || has("medLog");

  // Each block is kept exactly as it printed before sections existed, so the
  // default report is unchanged; `on` simply drops what wasn't chosen.
  const on = (key, html) => (has(key) ? html : "");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500&family=Lato:wght@300;400;700&display=swap" rel="stylesheet"/>
<style>${css}</style>
</head>
<body>

<!-- ═══ PAGE 1: SUMMARY ═══ -->
<div class="page">
  <div class="report-head">
    ${logoUri ? `<div class="brand-mark"><img src="${logoUri}" alt=""/></div>` : ""}
    <div>
      <div class="report-title">Chronically Health Report</div>
      ${heading ? `<p class="report-subtitle">${esc(heading)}</p>
      ` : ""}<p class="report-meta">Patient: ${esc(username)}&nbsp;&nbsp;&nbsp;Generated: ${generatedDate}</p>
      <p class="report-meta">Period: ${periodStart} – ${periodEnd}</p>
    ${truncation ? `<p class="report-meta">${esc(truncation)}</p>
    ` : ""}</div>
  </div>
${on("glance", `
  <div class="section-title">At a Glance</div>
  <div class="glance">
    <div class="glance-cell">
      <div class="glance-label">Check-ins</div>
      <div class="glance-value">${periodCheckIns.length} over ${totalDaysTracked} of ${titles.glanceDays} days</div>
    </div>
    <div class="glance-cell">
      <div class="glance-label">Medication adherence</div>
      <div class="glance-value">${glanceAdherenceText}</div>
    </div>
    <div class="glance-cell">
      <div class="glance-label">Most frequent symptom</div>
      <div class="glance-value">${glanceMostFreqSymptom}</div>
    </div>
    <div class="glance-cell">
      <div class="glance-label">Severe days</div>
      <div class="glance-value">${glanceSevereText}</div>
    </div>
    ${hasSleep ? `<div class="glance-cell full">
      <div class="glance-label">Average sleep quality</div>
      <div class="glance-value">${avgSleep} / 5</div>
    </div>` : ""}
  </div>
`)}${on("trend", `
  <div class="section-title">${titles.trend}</div>
  <div class="chart-wrap">
    ${chartHtml}
  </div>
`)}${on("averages", `
  <div class="section-title">${titles.averages}</div>
  <table class="averages-table">
    <thead>
      <tr>${hasPain ? "<th>Pain</th>" : ""}<th>Mood</th><th>Energy</th><th>Anxiety</th><th>Appetite</th>${hasSleep ? "<th>Sleep</th>" : ""}</tr>
    </thead>
    <tbody>
      <tr>${hasPain ? `<td>${avgPain}</td>` : ""}<td>${avgMood}</td><td>${avgEnergy}</td><td>${avgAnxiety}</td><td>${avgAppetite}</td>${hasSleep ? `<td>${avgSleep}</td>` : ""}</tr>
    </tbody>
  </table>
  ${untrackedNote ? `<p class="no-data">${untrackedNote}</p>` : ""}
`)}${on("notable", `
  <div class="section-title">Notable Events</div>
  <table class="notable-table">
    <tbody>
    ${notableRowsHtml}
    </tbody>
  </table>
`)}${flaresHtml}${on("symptoms", `
  <div class="section-title">Symptom Frequency</div>
  <table>
    <thead>
      <tr>
        <th style="width:60%">Symptom</th>
        <th style="width:15%">Days</th>
        <th style="width:25%">% of days tracked</th>
      </tr>
    </thead>
    <tbody>
    ${symptomRowsHtml}
    </tbody>
  </table>
`)}${patternsHtml}${medsChapter ? `
  <!-- ═══ MEDICATIONS & APPOINTMENTS ═══ -->
  <div class="section-title">Medications &amp; Appointments</div>
` : ""}${on("medications", `
  <div class="section-title">Current Medications</div>
  <table>
    <thead><tr>${medListHeadHtml}</tr></thead>
    ${medListBodyHtml}
  </table>
`)}${medChangesHtml}${on("adherence", `
  <div class="section-title">${titles.adherence}</div>
  <table>
    <thead>
      <tr>
        <th style="width:29%">Name</th>
        <th style="width:13%">Scheduled</th>
        <th style="width:13%">Taken</th>
        <th style="width:13%">Skipped</th>
        <th style="width:13%">Missed</th>
        <th style="width:18%">Adherence %</th>
      </tr>
    </thead>
    <tbody>
    ${adherenceBodyHtml}
    </tbody>
  </table>
  ${prnLineHtml}

  <div class="section-title">Adherence by Day of Week</div>
  <table class="dow-table">
    <thead>
      <tr>${DOW_LABELS.map((d) => `<th>${d}</th>`).join("")}</tr>
    </thead>
    <tbody>
    ${dowBodyHtml}
    </tbody>
  </table>
`)}${helpedHtml}${on("skipReasons", `
  <div class="section-title">Most Common Skip Reasons</div>
  <table>
    <thead>
      <tr>
        <th style="width:82%">Reason</th>
        <th style="width:18%">Times</th>
      </tr>
    </thead>
    <tbody>
    ${skipBodyHtml}
    </tbody>
  </table>
`)}${on("appointments", `
  <div class="section-title">${titles.recentAppts}</div>
  <table>
    <thead>
      <tr>
        <th style="width:19%">Date</th>
        <th style="width:18%">Doctor</th>
        <th style="width:15%">Specialty</th>
        <th style="width:16%">Reason</th>
        <th>Notes After</th>
      </tr>
    </thead>
    <tbody>
    ${recentApptBodyHtml}
    </tbody>
  </table>

  <div class="section-title">Upcoming Appointments</div>
  <table>
    <thead>
      <tr>
        <th style="width:19%">Date</th>
        <th style="width:18%">Doctor</th>
        <th style="width:15%">Specialty</th>
        <th style="width:16%">Reason</th>
        <th>Notes Before</th>
      </tr>
    </thead>
    <tbody>
    ${upcomingApptBodyHtml}
    </tbody>
  </table>
`)}${logsChapter ? `
  <!-- ═══ DAILY LOGS ═══ -->
  <div class="section-title">Daily Logs</div>
` : ""}${on("dailyLog", `
  <div class="section-title">Daily Health Log</div>
  <table>
    <thead>
      <tr>
        ${dailyHeadHtml}
      </tr>
    </thead>
    ${dailyBodyHtml}
  </table>
`)}${on("medLog", `
  <div class="section-title">Daily Medication Log</div>
  <table>
    <thead>
      <tr>
        <th style="width:8%">Date</th>
        <th style="width:21%">Medication</th>
        <th style="width:11%">Type</th>
        <th style="width:12%">Scheduled</th>
        <th style="width:10%">Status</th>
        <th style="width:12%">Time Taken</th>
        <th>Skip Reason</th>
      </tr>
    </thead>
    <tbody>
    ${medLogBodyHtml}
    </tbody>
  </table>
`)}
  ${FOOTER}
</div>

</body>
</html>`;
}
