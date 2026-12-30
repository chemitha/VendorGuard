import ExcelJS from "exceljs";
import { ReportSnapshot } from "../types";
import { formatCellValue } from "./etl";

/**
 * Generates an authentic, multi-sheet styled Excel (.xlsx) workbook with live SUM/AVERAGE formulas,
 * frozen headers, auto-filters, currency/percent number formats, and fitted column widths.
 */
export async function buildStyledXlsxWorkbook<TRow extends Record<string, unknown>>(
  snapshot: ReportSnapshot<TRow>
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${snapshot.organizationName} Automated Report Generator`;
  workbook.created = new Date(snapshot.capturedAt);

  // =========================================================================
  // SHEET 1: Executive Summary & KPI Rollups
  // =========================================================================
  const summarySheet = workbook.addWorksheet("Executive Summary", {
    views: [{ state: "frozen", ySplit: 5 }],
  });

  summarySheet.columns = [
    { key: "metric", width: 32 },
    { key: "value", width: 22 },
    { key: "context", width: 32 },
    { key: "target", width: 24 },
  ];

  summarySheet.mergeCells("A1:D1");
  const titleCell = summarySheet.getCell("A1");
  titleCell.value = `${snapshot.organizationName} — ${snapshot.templateLabel}`;
  titleCell.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FF0F172A" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  summarySheet.getRow(1).height = 28;

  summarySheet.mergeCells("A2:D2");
  const subCell = summarySheet.getCell("A2");
  subCell.value = `Source: ${snapshot.adapterName} | Window: ${snapshot.window.label} | Snapshot: ${snapshot.snapshotId} | Hash: ${snapshot.contentHash}`;
  subCell.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
  summarySheet.getRow(2).height = 20;

  summarySheet.getRow(3).values = [
    "Captured At (UTC)",
    snapshot.capturedAt,
    "Frozen Register Rows",
    snapshot.rowCount,
  ];
  summarySheet.getRow(3).font = { name: "Calibri", size: 10, color: { argb: "FF334155" } };

  const kpiHeaderRow = summarySheet.getRow(5);
  kpiHeaderRow.values = ["Key Metric", "Computed Value", "Delta / Context", "SLA Target"];
  kpiHeaderRow.height = 24;
  kpiHeaderRow.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  snapshot.kpis.forEach((kpi, idx) => {
    const row = summarySheet.addRow([
      kpi.label,
      kpi.format === "currency" || kpi.format === "number"
        ? kpi.rawValue
        : kpi.format === "percent"
        ? kpi.rawValue / 100
        : kpi.formattedValue,
      kpi.deltaLabel || "—",
      kpi.targetLabel || "—",
    ]);
    row.height = 22;
    const valueCell = row.getCell(2);
    if (kpi.format === "currency") {
      valueCell.numFmt = "$#,##0";
    } else if (kpi.format === "percent") {
      valueCell.numFmt = "0.0%";
    } else if (kpi.format === "number") {
      valueCell.numFmt = "#,##0";
    }
    valueCell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: {
        argb:
          kpi.tone === "positive"
            ? "FF047857"
            : kpi.tone === "danger"
            ? "FFBE123C"
            : kpi.tone === "warning"
            ? "FFB45309"
            : "FF0F172A",
      },
    };
    if (idx % 2 === 1) {
      row.eachCell((c) => {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      });
    }
  });

  // =========================================================================
  // SHEET 2: Group Breakdown with Live Excel SUM Formulas
  // =========================================================================
  const groupSheet = workbook.addWorksheet("Group Breakdown", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const hasNumericSummary = Boolean(snapshot.numericSummaryLabel);
  groupSheet.columns = [
    { header: snapshot.groupByLabel, key: "groupKey", width: 28 },
    { header: "Record Count", key: "count", width: 16 },
    { header: "Share %", key: "share", width: 14 },
    ...(hasNumericSummary
      ? [{ header: snapshot.numericSummaryLabel || "Total", key: "numericTotal", width: 20 }]
      : []),
    { header: "Flagged Exceptions", key: "exceptionCount", width: 20 },
  ];

  const groupHeader = groupSheet.getRow(1);
  groupHeader.height = 24;
  groupHeader.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  snapshot.groupedBreakdown.forEach((item, idx) => {
    const rowData: Record<string, unknown> = {
      groupKey: item.groupKey,
      count: item.count,
      share: item.sharePercent / 100,
      exceptionCount: item.exceptionCount,
    };
    if (hasNumericSummary) {
      rowData.numericTotal = item.numericTotal;
    }
    const row = groupSheet.addRow(rowData);
    row.getCell("count").numFmt = "#,##0";
    row.getCell("share").numFmt = "0.0%";
    row.getCell("exceptionCount").numFmt = "#,##0";
    if (hasNumericSummary) {
      row.getCell("numericTotal").numFmt = "$#,##0";
    }
    if (idx % 2 === 1) {
      row.eachCell((c) => {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      });
    }
  });

  const lastDataRow = snapshot.groupedBreakdown.length + 1;
  if (snapshot.groupedBreakdown.length > 0) {
    const totalRowData: Record<string, unknown> = {
      groupKey: "Total",
      count: { formula: `SUM(B2:B${lastDataRow})` },
      share: { formula: `SUM(C2:C${lastDataRow})` },
      exceptionCount: {
        formula: hasNumericSummary
          ? `SUM(E2:E${lastDataRow})`
          : `SUM(D2:D${lastDataRow})`,
      },
    };
    if (hasNumericSummary) {
      totalRowData.numericTotal = { formula: `SUM(D2:D${lastDataRow})` };
    }
    const totalRow = groupSheet.addRow(totalRowData);
    totalRow.height = 24;
    totalRow.getCell("count").numFmt = "#,##0";
    totalRow.getCell("share").numFmt = "0.0%";
    totalRow.getCell("exceptionCount").numFmt = "#,##0";
    if (hasNumericSummary) {
      totalRow.getCell("numericTotal").numFmt = "$#,##0";
    }
    totalRow.eachCell((c) => {
      c.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF0F172A" } };
      c.border = { top: { style: "medium", color: { argb: "FF0F172A" } } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    });
  }

  // =========================================================================
  // SHEET 3: Full Frozen Register with Auto-Filter & Typed Formatting
  // =========================================================================
  const registerSheet = workbook.addWorksheet("Audit Register", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  registerSheet.columns = snapshot.columns.map((col) => ({
    header: col.label,
    key: col.key,
    width: Math.max(col.width || 18, col.label.length + 4),
  }));

  const regHeader = registerSheet.getRow(1);
  regHeader.height = 24;
  regHeader.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  snapshot.rows.forEach((row, idx) => {
    const rowObj: Record<string, unknown> = {};
    for (const col of snapshot.columns) {
      const raw = row[col.key];
      if (col.type === "currency" || col.type === "number") {
        rowObj[col.key] = typeof raw === "number" ? raw : formatCellValue(row, col);
      } else if (col.type === "percent" && typeof raw === "number") {
        rowObj[col.key] = raw / 100;
      } else {
        rowObj[col.key] = formatCellValue(row, col);
      }
    }
    const added = registerSheet.addRow(rowObj);
    snapshot.columns.forEach((col, colIdx) => {
      const cell = added.getCell(colIdx + 1);
      if (col.type === "currency" && typeof row[col.key] === "number") {
        cell.numFmt = "$#,##0";
      } else if (col.type === "percent" && typeof row[col.key] === "number") {
        cell.numFmt = "0.0%";
      } else if (col.type === "number" && typeof row[col.key] === "number") {
        cell.numFmt = "#,##0";
      }
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    });
  });

  if (snapshot.columns.length > 0) {
    registerSheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(snapshot.rows.length + 1, 1), column: snapshot.columns.length },
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
