"use client";

import React, { useState } from "react";
import { Copy, Check, Database, Code2, Upload, RotateCcw } from "lucide-react";
import { ReportDataAdapter } from "../types";

export interface AdapterGuideViewProps {
  activeAdapter: ReportDataAdapter<Record<string, unknown>>;
  adapters: ReportDataAdapter<Record<string, unknown>>[];
  onSelectAdapter: (id: string) => void;
  onLoadCustomDataset: (name: string, rows: Record<string, unknown>[]) => void;
  onNotify: (
    title: string,
    message: string,
    tone?: "success" | "warning" | "error" | "info"
  ) => void;
}

const DEFAULT_CUSTOM_JSON = JSON.stringify(
  [
    {
      sku: "INV-1042",
      productName: "Hydraulic Valve Assembly",
      warehouse: "Midwest Hub",
      unitsOnHand: 412,
      unitCost: 185,
      totalAmount: 76220,
      status: "IN_STOCK",
      auditDate: "2026-11-18",
    },
    {
      sku: "INV-1089",
      productName: "Thermal Pressure Sensor",
      warehouse: "West Coast",
      unitsOnHand: 18,
      unitCost: 340,
      totalAmount: 6120,
      status: "LOW_STOCK_RISK",
      auditDate: "2026-11-19",
    },
    {
      sku: "INV-1124",
      productName: "Carbon Drive Coupling",
      warehouse: "Midwest Hub",
      unitsOnHand: 0,
      unitCost: 420,
      totalAmount: 0,
      status: "HOLD_BACKORDER",
      auditDate: "2026-11-20",
    },
    {
      sku: "INV-1190",
      productName: "Industrial Relay Module",
      warehouse: "East Coast",
      unitsOnHand: 275,
      unitCost: 95,
      totalAmount: 26125,
      status: "IN_STOCK",
      auditDate: "2026-11-21",
    },
    {
      sku: "INV-1208",
      productName: "Precision Flow Controller",
      warehouse: "West Coast",
      unitsOnHand: 64,
      unitCost: 610,
      totalAmount: 39040,
      status: "IN_STOCK",
      auditDate: "2026-11-21",
    },
  ],
  null,
  2
);

const PORTABILITY_SNIPPET = `// 1. Copy the entire folder: /plugins/automated-report-generator
// 2. Define a typed adapter connecting your own database, Prisma query, or REST API:
import {
  AutomatedReportWorkspace,
  type ReportDataAdapter,
} from "@/plugins/automated-report-generator";

interface BillingRow extends Record<string, unknown> {
  invoiceId: string;
  customer: string;
  region: string;
  amount: number;
  status: "PAID" | "OVERDUE" | "OPEN";
  dueDate: string;
}

export const billingAdapter: ReportDataAdapter<BillingRow> = {
  id: "billing-ar",
  name: "Accounts Receivable Aging",
  domainLabel: "Finance Operations",
  description: "Automated AR aging digest pulled from Stripe / ERP.",
  recordLabelPlural: "invoices",
  dateField: "dueDate",
  groupByField: "region",
  groupByLabel: "Region",
  numericSummaryField: "amount",
  numericSummaryLabel: "Invoice Amount",
  exceptionPredicate: (row) => row.status === "OVERDUE",
  columns: [
    { key: "invoiceId", label: "Invoice", type: "string", align: "left", width: 16 },
    { key: "customer", label: "Customer", type: "string", align: "left", width: 26 },
    { key: "region", label: "Region", type: "string", align: "left", width: 14 },
    { key: "amount", label: "Amount", type: "currency", align: "right", width: 14 },
    { key: "dueDate", label: "Due Date", type: "date", align: "left", width: 14 },
    { key: "status", label: "Status", type: "status", align: "center", width: 12 },
  ],
  kpis: [
    {
      id: "total-ar",
      label: "Total Receivables",
      format: "currency",
      compute: (rows) => {
        const sum = rows.reduce((acc, r) => acc + r.amount, 0);
        return {
          rawValue: sum,
          formattedValue: \`$\${sum.toLocaleString("en-US")}\`,
          tone: "neutral",
        };
      },
    },
  ],
  extract: () => fetchYourRowsHere(),
};

// 3. Mount anywhere in your app:
// <AutomatedReportWorkspace
//   hostAdapters={[billingAdapter]}
//   brand={{ organizationName: "Acme Corp" }}
// />`;

export function AdapterGuideView({
  activeAdapter,
  adapters,
  onSelectAdapter,
  onLoadCustomDataset,
  onNotify,
}: AdapterGuideViewProps) {
  const [customName, setCustomName] = useState("Warehouse Inventory Snapshot");
  const [jsonInput, setJsonInput] = useState(DEFAULT_CUSTOM_JSON);
  const [parseError, setParseError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyStarter = async () => {
    try {
      await navigator.clipboard.writeText(PORTABILITY_SNIPPET);
      setCopiedCode(true);
      onNotify("Starter Template Copied", "Drop-in adapter TypeScript code copied.", "info");
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onNotify("Copy Failed", "Clipboard permission was denied by the browser.", "warning");
    }
  };

  const handleLoadJson = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(jsonInput);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setParseError("Provide a non-empty JSON array of record objects.");
        return;
      }
      const validObjects = parsed.filter(
        (item) => item && typeof item === "object" && !Array.isArray(item)
      ) as Record<string, unknown>[];
      if (validObjects.length === 0) {
        setParseError("Each array item must be a flat JSON object with key-value fields.");
        return;
      }
      setParseError(null);
      onLoadCustomDataset(customName.trim() || "Custom JSON Dataset", validObjects);
    } catch (err) {
      setParseError(
        err instanceof Error ? `Invalid JSON: ${err.message}` : "Failed to parse JSON payload."
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Active Adapter Contract Inspector */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
              <span>Active Data Adapter Schema</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              This plugin has zero hard-coded domain logic. Swap adapters below to inspect how any dataset maps into PDF, Excel, Email, Slack, and Teams outputs.
            </p>
          </div>
          <select
            value={activeAdapter.id}
            onChange={(e) => onSelectAdapter(e.target.value)}
            aria-label="Inspect adapter schema"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-xs font-medium text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
          >
            {adapters.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="p-5 space-y-5">
          {/* Unboxed Adapter Metadata */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
            <span className="font-mono text-slate-900 dark:text-zinc-100 font-medium">
              id: {activeAdapter.id}
            </span>
            <span aria-hidden="true">·</span>
            <span>Domain: {activeAdapter.domainLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              Group By: <code className="font-mono">{activeAdapter.groupByField}</code>
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeAdapter.columns.length} columns</span>
            <span aria-hidden="true">·</span>
            <span>{activeAdapter.kpis.length} KPI aggregators</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Columns Table */}
            <div className="lg:col-span-7 overflow-x-auto border border-slate-200 dark:border-zinc-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-slate-600 dark:text-zinc-400">
                    <th className="py-2 px-3 font-semibold">Field Key</th>
                    <th className="py-2 px-3 font-semibold">Column Label</th>
                    <th className="py-2 px-3 font-semibold">Type</th>
                    <th className="py-2 px-3 font-semibold text-right">Align</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-zinc-800/70">
                  {activeAdapter.columns.map((col) => (
                    <tr key={col.key}>
                      <td className="py-2 px-3 font-mono text-slate-900 dark:text-zinc-100">
                        {col.key}
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-zinc-300">
                        {col.label}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-500 dark:text-zinc-400">
                        {col.type}
                      </td>
                      <td className="py-2 px-3 font-mono text-right text-slate-500 dark:text-zinc-400">
                        {col.align || "left"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* KPI Aggregators */}
            <div className="lg:col-span-5 border border-slate-200 dark:border-zinc-800 rounded-lg divide-y divide-slate-200/70 dark:divide-zinc-800/70">
              <div className="px-3.5 py-2 bg-slate-50 dark:bg-[#121318] text-xs font-semibold text-slate-600 dark:text-zinc-400">
                Registered KPI Aggregators
              </div>
              {activeAdapter.kpis.map((kpi) => (
                <div
                  key={kpi.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-zinc-100">
                      {kpi.label}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                      {kpi.id}
                      {kpi.targetLabel ? ` · ${kpi.targetLabel}` : ""}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                    {kpi.format}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Test Custom JSON Dataset */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Test Portability with Any Custom JSON Dataset
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Paste any JSON array of records (orders, inventory, tickets, invoices). The plugin infers column types, KPI totals, grouping, Excel formulas, and Slack/Teams cards automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCustomName("Warehouse Inventory Snapshot");
              setJsonInput(DEFAULT_CUSTOM_JSON);
              setParseError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Sample JSON</span>
          </button>
        </div>

        <form onSubmit={handleLoadJson} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="custom-dataset-name"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
              >
                Dataset Display Name
              </label>
              <input
                id="custom-dataset-name"
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="custom-json-textarea"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
            >
              Raw JSON Array Payload
            </label>
            <textarea
              id="custom-json-textarea"
              rows={9}
              value={jsonInput}
              onChange={(e) => {
                setJsonInput(e.target.value);
                if (parseError) setParseError(null);
              }}
              spellCheck={false}
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400"
            />
          </div>

          {parseError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
              {parseError}
            </p>
          )}

          <div className="flex items-center justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Load Custom Dataset into Studio</span>
            </button>
          </div>
        </form>
      </section>

      {/* 3. Reuse & Handover Template Code */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Code2 className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
              <span>Drop-In Template Integration Guide</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Hand over or reuse this entire plugin across other Next.js / React projects by copying one folder and writing a typed adapter.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyStarter}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
          >
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>Copy Starter Code</span>
          </button>
        </div>

        <pre className="p-4 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-[11px] font-mono text-slate-800 dark:text-zinc-200 overflow-x-auto max-h-[420px]">
          {PORTABILITY_SNIPPET}
        </pre>
      </section>
    </div>
  );
}
