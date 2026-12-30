import {
  ComputedKpiMetric,
  GroupedBreakdownRow,
  ReportBrandConfig,
  ReportDataAdapter,
  ReportFormat,
  ReportSnapshot,
  ReportTemplateId,
  ReportWindowBounds,
  SnapshotWindowPreset,
} from "../types";

export const REPORT_TEMPLATES: {
  id: ReportTemplateId;
  label: string;
  description: string;
}[] = [
  {
    id: "executive_summary",
    label: "Executive Summary",
    description: "KPI rollups, grouped breakdown chart, and top priority records.",
  },
  {
    id: "exceptions_risk",
    label: "Risk & Exceptions",
    description: "Filtered view isolating flagged, overdue, or non-compliant records.",
  },
  {
    id: "full_register",
    label: "Full Audit Register",
    description: "Complete frozen point-in-time record register for archiving.",
  },
];

export const WINDOW_PRESETS: {
  id: SnapshotWindowPreset;
  label: string;
  daysBack: number | null;
}[] = [
  { id: "all_active", label: "All Active Records", daysBack: null },
  { id: "last_7_days", label: "Last 7 Days", daysBack: 7 },
  { id: "last_30_days", label: "Last 30 Days", daysBack: 30 },
  { id: "current_quarter", label: "Current Quarter (90d)", daysBack: 90 },
];

export function resolveWindowBounds(
  preset: SnapshotWindowPreset,
  anchorDate: Date = new Date()
): ReportWindowBounds {
  const endIso = anchorDate.toISOString();
  const cfg = WINDOW_PRESETS.find((w) => w.id === preset) || WINDOW_PRESETS[0];

  if (cfg.daysBack === null) {
    return {
      preset: cfg.id,
      label: cfg.label,
      startIso: null,
      endIso,
    };
  }

  const start = new Date(anchorDate.getTime() - cfg.daysBack * 24 * 60 * 60 * 1000);
  return {
    preset: cfg.id,
    label: cfg.label,
    startIso: start.toISOString(),
    endIso,
  };
}

/**
 * Deterministic 64-bit hex fingerprint (runtime-agnostic across browser & Node without async crypto overhead).
 */
export function computeDeterministicHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const part1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const part2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${part1}${part2}`;
}

export function computeIdempotencyKey(params: {
  scheduleId: string;
  adapterId: string;
  templateId: ReportTemplateId;
  windowPreset: SnapshotWindowPreset;
  formats: ReportFormat[];
  snapshotHash: string;
  bucketDateIso?: string;
}): string {
  const dayBucket = (params.bucketDateIso || new Date().toISOString()).slice(0, 10);
  const sortedFormats = [...params.formats].sort().join(",");
  const raw = [
    params.scheduleId,
    params.adapterId,
    params.templateId,
    params.windowPreset,
    sortedFormats,
    dayBucket,
    params.snapshotHash,
  ].join("|");
  return `idem_${computeDeterministicHash(raw)}`;
}

export function formatCellValue<TRow extends Record<string, unknown>>(
  row: TRow,
  col: ReportDataAdapter<TRow>["columns"][number]
): string {
  const val = row[col.key];
  if (col.format) return col.format(val, row);
  if (val === null || val === undefined || val === "") return "—";

  if (col.type === "currency" && typeof val === "number") {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(val);
  }
  if (col.type === "percent" && typeof val === "number") {
    return `${val.toFixed(1)}%`;
  }
  if (col.type === "number" && typeof val === "number") {
    return new Intl.NumberFormat("en-US").format(val);
  }
  return String(val);
}

/**
 * Stage 2 & Stage 3: Freezes a timestamp-bounded deep-cloned snapshot and computes KPIs & group breakdowns.
 */
export function buildReportSnapshot<TRow extends Record<string, unknown>>(
  adapter: ReportDataAdapter<TRow>,
  options: {
    templateId: ReportTemplateId;
    windowPreset: SnapshotWindowPreset;
    brand?: ReportBrandConfig;
    anchorDate?: Date;
  }
): { snapshot: ReportSnapshot<TRow>; extractMs: number; transformMs: number } {
  const tExtractStart = performance.now();
  const capturedDate = options.anchorDate || new Date();
  const window = resolveWindowBounds(options.windowPreset, capturedDate);

  // Extract raw records and immediately freeze a deep copy so concurrent writes cannot skew totals
  const rawExtracted = adapter.extract(window);
  const frozenAllRows: TRow[] = rawExtracted.map((row) => ({ ...row }));
  const extractMs = Math.max(1, Math.round(performance.now() - tExtractStart));

  const tTransformStart = performance.now();
  const exceptionPredicate = adapter.exceptionPredicate || (() => false);
  const allExceptions = frozenAllRows.filter(exceptionPredicate);

  let scopedRows = frozenAllRows;
  if (options.templateId === "exceptions_risk") {
    scopedRows = allExceptions;
  } else if (options.templateId === "executive_summary") {
    // Prioritize exceptions first, then top records up to 25 rows for executive readability
    const nonExceptions = frozenAllRows.filter((r) => !exceptionPredicate(r));
    scopedRows = [...allExceptions, ...nonExceptions].slice(0, 25);
  }

  // Always compute top-level KPIs against the full frozen window snapshot so totals stay accurate
  const kpis: ComputedKpiMetric[] = adapter.kpis.map((kpiDef) => {
    const computed = kpiDef.compute(frozenAllRows);
    return {
      id: kpiDef.id,
      label: kpiDef.label,
      format: kpiDef.format,
      rawValue: computed.rawValue,
      formattedValue: computed.formattedValue,
      deltaLabel: computed.deltaLabel,
      targetLabel: kpiDef.targetLabel,
      tone: computed.tone || "neutral",
    };
  });

  // Group breakdown aggregation
  const groupMap = new Map<
    string,
    { count: number; numericTotal: number; exceptionCount: number }
  >();

  for (const row of frozenAllRows) {
    const rawGroup = row[adapter.groupByField];
    const groupKey =
      rawGroup !== null && rawGroup !== undefined && String(rawGroup).trim()
        ? String(rawGroup)
        : "Uncategorized";
    const prev = groupMap.get(groupKey) || {
      count: 0,
      numericTotal: 0,
      exceptionCount: 0,
    };
    prev.count += 1;
    if (adapter.numericSummaryField) {
      const n = Number(row[adapter.numericSummaryField]);
      if (Number.isFinite(n)) {
        prev.numericTotal += n;
      }
    }
    if (exceptionPredicate(row)) {
      prev.exceptionCount += 1;
    }
    groupMap.set(groupKey, prev);
  }

  const totalCount = frozenAllRows.length || 1;
  const groupedBreakdown: GroupedBreakdownRow[] = Array.from(groupMap.entries())
    .map(([groupKey, stats]) => ({
      groupKey,
      count: stats.count,
      sharePercent: Math.round((stats.count / totalCount) * 1000) / 10,
      numericTotal: Math.round(stats.numericTotal * 100) / 100,
      exceptionCount: stats.exceptionCount,
    }))
    .sort((a, b) => b.count - a.count);

  const hashPayload = JSON.stringify({
    adapterId: adapter.id,
    templateId: options.templateId,
    windowPreset: options.windowPreset,
    rowCount: scopedRows.length,
    kpis: kpis.map((k) => [k.id, k.rawValue]),
    groups: groupedBreakdown.map((g) => [g.groupKey, g.count, g.numericTotal]),
  });
  const contentHash = computeDeterministicHash(hashPayload);

  const templateMeta =
    REPORT_TEMPLATES.find((t) => t.id === options.templateId) || REPORT_TEMPLATES[0];

  const transformMs = Math.max(1, Math.round(performance.now() - tTransformStart));

  const snapshot: ReportSnapshot<TRow> = {
    snapshotId: `snap_${contentHash.slice(0, 10)}`,
    adapterId: adapter.id,
    adapterName: adapter.name,
    domainLabel: adapter.domainLabel,
    templateId: options.templateId,
    templateLabel: templateMeta.label,
    organizationName: options.brand?.organizationName || "Internal Operations",
    capturedAt: capturedDate.toISOString(),
    window,
    totalSourceRows: frozenAllRows.length,
    rowCount: scopedRows.length,
    exceptionCount: allExceptions.length,
    contentHash,
    columns: adapter.columns,
    kpis,
    groupByLabel: adapter.groupByLabel,
    numericSummaryLabel: adapter.numericSummaryLabel,
    groupedBreakdown,
    rows: scopedRows,
  };

  return { snapshot, extractMs, transformMs };
}
