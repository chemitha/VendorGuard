import {
  RenderedReportBundle,
  ReportSnapshot,
} from "../types";
import { formatCellValue } from "./etl";

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsvCell(raw: string): string {
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function formatIsoDisplay(iso: string): string {
  try {
    return new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
  } catch {
    return iso;
  }
}

function toneHex(tone: string): { text: string; bg: string; border: string } {
  if (tone === "positive") {
    return { text: "#047857", bg: "#ecfdf5", border: "#a7f3d0" };
  }
  if (tone === "warning") {
    return { text: "#b45309", bg: "#fffbeb", border: "#fde68a" };
  }
  if (tone === "danger") {
    return { text: "#be123c", bg: "#fff1f2", border: "#fecdd3" };
  }
  return { text: "#334155", bg: "#f8fafc", border: "#e2e8f0" };
}

/**
 * Generates an inline SVG horizontal distribution chart for PDF/HTML executive reports.
 */
function buildBreakdownSvg<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>
): string {
  const items = snapshot.groupedBreakdown.slice(0, 6);
  if (items.length === 0) return "";

  const maxCount = Math.max(...items.map((i) => i.count), 1);
  const rowHeight = 32;
  const height = items.length * rowHeight + 16;
  const width = 620;
  const labelWidth = 170;
  const barMaxWidth = 340;

  const bars = items
    .map((item, idx) => {
      const y = 8 + idx * rowHeight;
      const barW = Math.max(6, Math.round((item.count / maxCount) * barMaxWidth));
      const fill = item.exceptionCount > 0 && item.exceptionCount === item.count
        ? "#e11d48"
        : item.exceptionCount > 0
        ? "#d97706"
        : "#0f172a";
      const safeLabel =
        item.groupKey.length > 22
          ? `${item.groupKey.slice(0, 21)}...`
          : item.groupKey;

      return `
        <g transform="translate(0, ${y})">
          <text x="0" y="16" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5" font-weight="500" fill="#334155">${escapeHtml(safeLabel)}</text>
          <rect x="${labelWidth}" y="5" width="${barMaxWidth}" height="14" rx="3" fill="#f1f5f9" />
          <rect x="${labelWidth}" y="5" width="${barW}" height="14" rx="3" fill="${fill}" />
          <text x="${labelWidth + barMaxWidth + 12}" y="16" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11" fill="#0f172a">${item.count} (${item.sharePercent.toFixed(1)}%)</text>
        </g>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" role="img" aria-label="Grouped distribution chart">${bars}</svg>`;
}

/**
 * 1. Print-Ready Executive HTML Report (used for standalone .html download and isolated PDF printing)
 */
export function renderExecutiveHtml<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>
): string {
  const kpiCards = snapshot.kpis
    .map((kpi) => {
      const palette = toneHex(kpi.tone);
      return `
        <td style="width:${Math.floor(100 / Math.max(snapshot.kpis.length, 1))}%;vertical-align:top;padding:14px 16px;border:1px solid #e2e8f0;background:#ffffff;">
          <div style="font-size:11px;font-weight:600;color:#64748b;margin-bottom:6px;">${escapeHtml(kpi.label)}</div>
          <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:22px;font-weight:700;color:${palette.text};line-height:1.15;">${escapeHtml(kpi.formattedValue)}</div>
          ${
            kpi.deltaLabel || kpi.targetLabel
              ? `<div style="font-size:11px;color:#64748b;margin-top:6px;">${escapeHtml(
                  [kpi.deltaLabel, kpi.targetLabel].filter(Boolean).join(" · ")
                )}</div>`
              : ""
          }
        </td>
      `;
    })
    .join("");

  const headerCells = snapshot.columns
    .map(
      (col) =>
        `<th style="text-align:${col.align || "left"};padding:9px 10px;border-bottom:2px solid #0f172a;font-size:11px;font-weight:600;color:#0f172a;background:#f8fafc;white-space:nowrap;">${escapeHtml(col.label)}</th>`
    )
    .join("");

  const bodyRows = snapshot.rows
    .map((row, idx) => {
      const bg = idx % 2 === 1 ? "#f8fafc" : "#ffffff";
      const cells = snapshot.columns
        .map((col) => {
          const val = formatCellValue(row, col);
          const isNumeric =
            col.type === "number" ||
            col.type === "currency" ||
            col.type === "percent" ||
            col.type === "date";
          return `<td style="text-align:${col.align || "left"};padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:11.5px;color:#1e293b;${
            isNumeric ? "font-family:ui-monospace,SFMono-Regular,Menlo,monospace;" : ""
          }">${escapeHtml(val)}</td>`;
        })
        .join("");
      return `<tr style="background:${bg};">${cells}</tr>`;
    })
    .join("");

  const breakdownRows = snapshot.groupedBreakdown
    .map(
      (g) => `
      <tr>
        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-size:11.5px;font-weight:500;color:#0f172a;">${escapeHtml(g.groupKey)}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:ui-monospace,SFMono-Regular,monospace;font-size:11.5px;color:#1e293b;">${g.count}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:ui-monospace,SFMono-Regular,monospace;font-size:11.5px;color:#475569;">${g.sharePercent.toFixed(1)}%</td>
        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:ui-monospace,SFMono-Regular,monospace;font-size:11.5px;color:${g.exceptionCount > 0 ? "#be123c" : "#047857"};">${g.exceptionCount}</td>
      </tr>
    `
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(snapshot.organizationName)} — ${escapeHtml(snapshot.templateLabel)}</title>
  <style>
    @page { size: letter portrait; margin: 0.5in; }
    body { margin: 0; padding: 32px; background: #ffffff; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.45; }
    .container { max-width: 960px; margin: 0 auto; }
    table { border-collapse: collapse; width: 100%; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="container">
    <div style="border-bottom:2px solid #0f172a;padding-bottom:16px;margin-bottom:22px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;">
      <div>
        <div style="font-size:11px;font-weight:600;color:#64748b;letter-spacing:0.04em;margin-bottom:4px;">${escapeHtml(snapshot.organizationName)} · ${escapeHtml(snapshot.domainLabel)}</div>
        <h1 style="margin:0;font-size:22px;font-weight:700;letter-spacing:-0.02em;color:#0f172a;">${escapeHtml(snapshot.templateLabel)}</h1>
        <div style="font-size:12px;color:#475569;margin-top:4px;">Source: ${escapeHtml(snapshot.adapterName)} · Window: ${escapeHtml(snapshot.window.label)}</div>
      </div>
      <div style="text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#475569;">
        <div>Snapshot: ${escapeHtml(snapshot.snapshotId)}</div>
        <div>Captured: ${escapeHtml(formatIsoDisplay(snapshot.capturedAt))}</div>
        <div>SHA-Hash: ${escapeHtml(snapshot.contentHash)}</div>
      </div>
    </div>

    <table style="margin-bottom:24px;border-spacing:0;">
      <tr>${kpiCards}</tr>
    </table>

    <div style="margin-bottom:24px;">
      <h2 style="font-size:14px;font-weight:600;color:#0f172a;margin:0 0 10px 0;">Distribution by ${escapeHtml(snapshot.groupByLabel)}</h2>
      <div style="border:1px solid #e2e8f0;padding:14px 16px;background:#ffffff;margin-bottom:14px;">
        ${buildBreakdownSvg(snapshot)}
      </div>
      <table>
        <thead>
          <tr>
            <th style="text-align:left;padding:8px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;color:#475569;background:#f8fafc;">${escapeHtml(snapshot.groupByLabel)}</th>
            <th style="text-align:right;padding:8px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;color:#475569;background:#f8fafc;">Records</th>
            <th style="text-align:right;padding:8px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;color:#475569;background:#f8fafc;">Share</th>
            <th style="text-align:right;padding:8px 10px;border-bottom:1px solid #cbd5e1;font-size:11px;color:#475569;background:#f8fafc;">Flagged</th>
          </tr>
        </thead>
        <tbody>${breakdownRows}</tbody>
      </table>
    </div>

    <div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;">
        <h2 style="font-size:14px;font-weight:600;color:#0f172a;margin:0;">Frozen Snapshot Register</h2>
        <span style="font-family:ui-monospace,SFMono-Regular,monospace;font-size:11px;color:#64748b;">Showing ${snapshot.rowCount} of ${snapshot.totalSourceRows} records</span>
      </div>
      <table>
        <thead><tr>${headerCells}</tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>

    <div style="margin-top:28px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-family:ui-monospace,SFMono-Regular,monospace;font-size:10.5px;color:#64748b;">
      <span>Automated Report Generator · Point-in-time frozen snapshot</span>
      <span>Integrity Hash: ${escapeHtml(snapshot.contentHash)}</span>
    </div>
  </div>
</body>
</html>`;
}

/**
 * 2. RFC-4180 CSV Renderer
 */
export function renderCsv<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>
): string {
  const headerLine = snapshot.columns
    .map((col) => escapeCsvCell(col.label))
    .join(",");

  const dataLines = snapshot.rows.map((row) =>
    snapshot.columns
      .map((col) => escapeCsvCell(formatCellValue(row, col)))
      .join(",")
  );

  return [headerLine, ...dataLines].join("\r\n");
}

/**
 * 3. Table-Safe Inline-Styled HTML Email Digest Renderer
 */
export function renderEmailHtml<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>
): string {
  const kpiCells = snapshot.kpis
    .map((kpi) => {
      const palette = toneHex(kpi.tone);
      return `
        <td style="padding:12px;border:1px solid #e2e8f0;background:#ffffff;vertical-align:top;">
          <div style="font-size:11px;color:#64748b;margin-bottom:4px;">${escapeHtml(kpi.label)}</div>
          <div style="font-family:Consolas,Menlo,monospace;font-size:18px;font-weight:700;color:${palette.text};">${escapeHtml(kpi.formattedValue)}</div>
          ${
            kpi.deltaLabel
              ? `<div style="font-size:10.5px;color:#64748b;margin-top:4px;">${escapeHtml(kpi.deltaLabel)}</div>`
              : ""
          }
        </td>
      `;
    })
    .join("");

  const previewRows = snapshot.rows.slice(0, 8);
  const tableHeaders = snapshot.columns
    .slice(0, 5)
    .map(
      (col) =>
        `<th style="text-align:${col.align || "left"};padding:8px;border-bottom:1px solid #cbd5e1;font-size:11px;color:#334155;background:#f8fafc;">${escapeHtml(col.label)}</th>`
    )
    .join("");

  const tableRows = previewRows
    .map((row) => {
      const cols = snapshot.columns
        .slice(0, 5)
        .map(
          (col) =>
            `<td style="text-align:${col.align || "left"};padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#0f172a;">${escapeHtml(formatCellValue(row, col))}</td>`
        )
        .join("");
      return `<tr>${cols}</tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;background:#0f172a;color:#ffffff;">
        <div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">${escapeHtml(snapshot.organizationName)} · Automated Digest</div>
        <div style="font-size:18px;font-weight:700;">${escapeHtml(snapshot.templateLabel)}</div>
        <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">${escapeHtml(snapshot.adapterName)} · ${escapeHtml(snapshot.window.label)}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 24px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:18px;">
          <tr>${kpiCells}</tr>
        </table>
        <div style="font-size:13px;font-weight:600;color:#0f172a;margin-bottom:8px;">Top Priority Records (${previewRows.length} of ${snapshot.rowCount})</div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:16px;">
          <thead><tr>${tableHeaders}</tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
        <div style="font-size:11px;font-family:Consolas,Menlo,monospace;color:#64748b;padding-top:12px;border-top:1px solid #e2e8f0;">
          Snapshot ${escapeHtml(snapshot.snapshotId)} · Hash ${escapeHtml(snapshot.contentHash)} · Captured ${escapeHtml(formatIsoDisplay(snapshot.capturedAt))}
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * 4. Slack Block Kit JSON Digest Renderer
 */
export function renderSlackBlockKit<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>,
  channelTarget = "#operations-reports"
): Record<string, unknown> {
  const kpiFields = snapshot.kpis.slice(0, 4).map((kpi) => ({
    type: "mrkdwn",
    text: `*${kpi.label}*\n${kpi.formattedValue}${kpi.deltaLabel ? ` (${kpi.deltaLabel})` : ""}`,
  }));

  const breakdownLines = snapshot.groupedBreakdown
    .slice(0, 5)
    .map(
      (g) =>
        `• *${g.groupKey}*: ${g.count} (${g.sharePercent.toFixed(1)}%)${
          g.exceptionCount > 0 ? ` — ${g.exceptionCount} flagged` : ""
        }`
    )
    .join("\n");

  return {
    channel: channelTarget,
    username: `${snapshot.organizationName} Report Pipeline`,
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: `${snapshot.templateLabel} — ${snapshot.adapterName}`,
          emoji: false,
        },
      },
      {
        type: "section",
        fields: kpiFields,
      },
      {
        type: "divider",
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Breakdown by ${snapshot.groupByLabel}*\n${breakdownLines || "No grouped records."}`,
        },
      },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `Window: *${snapshot.window.label}* | Snapshot: \`${snapshot.snapshotId}\` | Hash: \`${snapshot.contentHash}\` | Captured: ${formatIsoDisplay(snapshot.capturedAt)}`,
          },
        ],
      },
    ],
  };
}

/**
 * 5. Microsoft Teams Adaptive Card v1.5 JSON Digest Renderer
 */
export function renderTeamsAdaptiveCard<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>
): Record<string, unknown> {
  const facts = snapshot.kpis.map((kpi) => ({
    title: kpi.label,
    value: kpi.deltaLabel ? `${kpi.formattedValue} (${kpi.deltaLabel})` : kpi.formattedValue,
  }));

  const groupFacts = snapshot.groupedBreakdown.slice(0, 5).map((g) => ({
    title: g.groupKey,
    value: `${g.count} records (${g.sharePercent.toFixed(1)}%)`,
  }));

  return {
    type: "message",
    attachments: [
      {
        contentType: "application/vnd.microsoft.card.adaptive",
        content: {
          $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
          type: "AdaptiveCard",
          version: "1.5",
          body: [
            {
              type: "TextBlock",
              text: `${snapshot.organizationName} · ${snapshot.templateLabel}`,
              weight: "Bolder",
              size: "Medium",
              wrap: true,
            },
            {
              type: "TextBlock",
              text: `Source: ${snapshot.adapterName} | Window: ${snapshot.window.label}`,
              isSubtle: true,
              spacing: "None",
              wrap: true,
            },
            {
              type: "FactSet",
              separator: true,
              facts,
            },
            {
              type: "TextBlock",
              text: `Breakdown by ${snapshot.groupByLabel}`,
              weight: "Bolder",
              spacing: "Medium",
            },
            {
              type: "FactSet",
              facts: groupFacts,
            },
            {
              type: "TextBlock",
              text: `Snapshot ${snapshot.snapshotId} | Hash ${snapshot.contentHash} | ${formatIsoDisplay(snapshot.capturedAt)}`,
              size: "Small",
              isSubtle: true,
              separator: true,
              wrap: true,
            },
          ],
        },
      },
    ],
  };
}

export function renderAllFormats<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>,
  slackChannel?: string
): { bundle: RenderedReportBundle; renderMs: number } {
  const tStart = performance.now();
  const bundle: RenderedReportBundle = {
    executiveHtml: renderExecutiveHtml(snapshot),
    csvContent: renderCsv(snapshot),
    emailHtml: renderEmailHtml(snapshot),
    slackPayload: renderSlackBlockKit(snapshot, slackChannel),
    teamsPayload: renderTeamsAdaptiveCard(snapshot),
  };
  const renderMs = Math.max(1, Math.round(performance.now() - tStart));
  return { bundle, renderMs };
}
