import { ReportColumnDefinition, ReportDataAdapter, ReportWindowBounds } from "../types";

export interface SaasRevenueRow extends Record<string, unknown> {
  accountName: string;
  segment: string;
  mrr: number;
  status: string;
  renewalDate: string;
  healthScore: number;
}

const SAMPLE_SAAS_ROWS: SaasRevenueRow[] = [
  {
    accountName: "Northstar Logistics Corp",
    segment: "Enterprise",
    mrr: 14500,
    status: "ACTIVE",
    renewalDate: "2027-01-15",
    healthScore: 94,
  },
  {
    accountName: "Redwood Manufacturing Co",
    segment: "Enterprise",
    mrr: 11200,
    status: "AT_RISK",
    renewalDate: "2026-12-04",
    healthScore: 52,
  },
  {
    accountName: "Harborline Freight Systems",
    segment: "Mid-Market",
    mrr: 5400,
    status: "ACTIVE",
    renewalDate: "2027-03-20",
    healthScore: 88,
  },
  {
    accountName: "Crestview Packaging Group",
    segment: "Mid-Market",
    mrr: 4800,
    status: "PAST_DUE",
    renewalDate: "2026-11-18",
    healthScore: 39,
  },
  {
    accountName: "Bluepeak Industrial Supply",
    segment: "Enterprise",
    mrr: 16800,
    status: "ACTIVE",
    renewalDate: "2027-06-30",
    healthScore: 96,
  },
  {
    accountName: "Summit Cold Chain LLC",
    segment: "Growth",
    mrr: 2400,
    status: "ACTIVE",
    renewalDate: "2027-02-11",
    healthScore: 84,
  },
  {
    accountName: "Pacific Dockside Services",
    segment: "Growth",
    mrr: 1950,
    status: "AT_RISK",
    renewalDate: "2026-12-01",
    healthScore: 58,
  },
  {
    accountName: "Keystone Distribution Inc",
    segment: "Mid-Market",
    mrr: 6200,
    status: "ACTIVE",
    renewalDate: "2027-04-09",
    healthScore: 91,
  },
];

/**
 * Built-in generic SaaS adapter demonstrating zero-coupling template portability.
 */
export const saasRevenueSampleAdapter: ReportDataAdapter<SaasRevenueRow> = {
  id: "sample-saas-revenue",
  name: "SaaS Revenue & Churn (Template Sample)",
  domainLabel: "Recurring Revenue Analytics",
  description:
    "Portable example adapter showing how MRR, account health, and renewal risk plug into the exact same reporting engine.",
  recordLabelPlural: "accounts",
  dateField: "renewalDate",
  groupByField: "segment",
  groupByLabel: "Customer Segment",
  numericSummaryField: "mrr",
  numericSummaryLabel: "Monthly Recurring Revenue",
  exceptionPredicate: (row) => row.status === "AT_RISK" || row.status === "PAST_DUE",
  columns: [
    { key: "accountName", label: "Account", type: "string", align: "left", width: 28 },
    { key: "segment", label: "Segment", type: "string", align: "left", width: 15 },
    { key: "mrr", label: "MRR", type: "currency", align: "right", width: 14 },
    { key: "healthScore", label: "Health", type: "percent", align: "right", width: 12 },
    { key: "renewalDate", label: "Renewal Date", type: "date", align: "left", width: 15 },
    { key: "status", label: "Billing Status", type: "status", align: "center", width: 14 },
  ],
  kpis: [
    {
      id: "total-mrr",
      label: "Total MRR",
      format: "currency",
      targetLabel: "Target $60,000",
      compute: (rows) => {
        const total = rows.reduce((sum, r) => sum + r.mrr, 0);
        return {
          rawValue: total,
          formattedValue: new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD",
            maximumFractionDigits: 0,
          }).format(total),
          deltaLabel: "+6.4% vs prior cycle",
          tone: total >= 60000 ? "positive" : "warning",
        };
      },
    },
    {
      id: "active-accounts",
      label: "Active Accounts",
      format: "number",
      compute: (rows) => ({
        rawValue: rows.length,
        formattedValue: String(rows.length),
        deltaLabel: `${rows.filter((r) => r.status === "ACTIVE").length} nominal`,
        tone: "neutral",
      }),
    },
    {
      id: "revenue-at-risk",
      label: "MRR at Risk",
      format: "currency",
      targetLabel: "Threshold < $15k",
      compute: (rows) => {
        const risk = rows
          .filter((r) => r.status === "AT_RISK" || r.status === "PAST_DUE")
          .reduce((sum, r) => sum + r.mrr, 0);
        return {
          rawValue: risk,
          formattedValue: new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD",
            maximumFractionDigits: 0,
          }).format(risk),
          deltaLabel: `${rows.filter((r) => r.status !== "ACTIVE").length} flagged accounts`,
          tone: risk > 15000 ? "danger" : risk > 0 ? "warning" : "positive",
        };
      },
    },
    {
      id: "avg-health",
      label: "Avg Account Health",
      format: "percent",
      targetLabel: "SLA 80%",
      compute: (rows) => {
        const avg =
          rows.length > 0
            ? rows.reduce((sum, r) => sum + r.healthScore, 0) / rows.length
            : 0;
        return {
          rawValue: Math.round(avg * 10) / 10,
          formattedValue: `${avg.toFixed(1)}%`,
          tone: avg >= 80 ? "positive" : avg >= 65 ? "warning" : "danger",
        };
      },
    },
  ],
  extract: (window: ReportWindowBounds) => {
    if (window.preset === "last_7_days") {
      return SAMPLE_SAAS_ROWS.slice(0, 5);
    }
    if (window.preset === "last_30_days") {
      return SAMPLE_SAAS_ROWS.slice(0, 7);
    }
    return SAMPLE_SAAS_ROWS;
  },
};

/**
 * Dynamically wraps any arbitrary JSON array into a fully functional ReportDataAdapter.
 * Demonstrates drop-in template portability for custom datasets.
 */
export function createCustomJsonAdapter(
  name: string,
  rows: Record<string, unknown>[]
): ReportDataAdapter<Record<string, unknown>> {
  const safeRows = rows.filter((r) => r && typeof r === "object" && !Array.isArray(r));
  const firstRow = safeRows[0] || {};
  const keys = Object.keys(firstRow).slice(0, 8);

  const columns: ReportColumnDefinition<Record<string, unknown>>[] = keys.map((key) => {
    const sampleVal = firstRow[key];
    const lowerKey = key.toLowerCase();
    const isNum = typeof sampleVal === "number";
    const isCurrency =
      isNum &&
      (lowerKey.includes("amount") ||
        lowerKey.includes("price") ||
        lowerKey.includes("mrr") ||
        lowerKey.includes("revenue") ||
        lowerKey.includes("cost") ||
        lowerKey.includes("total"));
    const isPercent =
      isNum && (lowerKey.includes("rate") || lowerKey.includes("pct") || lowerKey.includes("score"));
    const isStatus = lowerKey.includes("status") || lowerKey.includes("state");
    const isDate = lowerKey.includes("date") || lowerKey.includes("at");

    return {
      key,
      label: key
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()),
      type: isCurrency
        ? "currency"
        : isPercent
        ? "percent"
        : isNum
        ? "number"
        : isStatus
        ? "status"
        : isDate
        ? "date"
        : "string",
      align: isNum ? "right" : isStatus ? "center" : "left",
      width: isNum ? 14 : 22,
    };
  });

  const groupCol =
    columns.find((c) => c.type === "status") ||
    columns.find((c) => c.type === "string" && c.key !== keys[0]) ||
    columns[0];
  const numericCol = columns.find(
    (c) => c.type === "currency" || c.type === "number" || c.type === "percent"
  );

  return {
    id: "custom-json-dataset",
    name: name.trim() || "Custom JSON Dataset",
    domainLabel: "Custom Imported Payload",
    description: "Schema auto-inferred directly from user-supplied JSON records.",
    recordLabelPlural: "records",
    groupByField: groupCol?.key || keys[0] || "group",
    groupByLabel: groupCol?.label || "Group",
    numericSummaryField: numericCol?.key,
    numericSummaryLabel: numericCol?.label,
    exceptionPredicate: (row) => {
      const statusCol = columns.find((c) => c.type === "status");
      if (!statusCol) return false;
      const val = String(row[statusCol.key] || "").toUpperCase();
      return (
        val.includes("FAIL") ||
        val.includes("RISK") ||
        val.includes("EXPIRED") ||
        val.includes("HOLD") ||
        val.includes("DUE") ||
        val.includes("WARN") ||
        val.includes("ERROR")
      );
    },
    columns,
    kpis: [
      {
        id: "custom-row-count",
        label: "Total Records",
        format: "number",
        compute: (list) => ({
          rawValue: list.length,
          formattedValue: String(list.length),
          tone: "neutral",
        }),
      },
      {
        id: "custom-group-count",
        label: `Distinct ${groupCol?.label || "Groups"}`,
        format: "number",
        compute: (list) => {
          const unique = new Set(list.map((r) => String(r[groupCol?.key || ""] ?? "")));
          return {
            rawValue: unique.size,
            formattedValue: String(unique.size),
            tone: "neutral",
          };
        },
      },
      ...(numericCol
        ? [
            {
              id: "custom-numeric-sum",
              label: `Total ${numericCol.label}`,
              format: (numericCol.type === "currency" ? "currency" : "number") as
                | "currency"
                | "number",
              compute: (list: Record<string, unknown>[]) => {
                const total = list.reduce((sum, r) => sum + (Number(r[numericCol.key]) || 0), 0);
                return {
                  rawValue: total,
                  formattedValue:
                    numericCol.type === "currency"
                      ? new Intl.NumberFormat("en-US", {
                          style: "currency",
                          currency: "USD",
                          maximumFractionDigits: 0,
                        }).format(total)
                      : new Intl.NumberFormat("en-US").format(Math.round(total * 100) / 100),
                  tone: "positive" as const,
                };
              },
            },
          ]
        : []),
    ],
    extract: () => safeRows,
  };
}
