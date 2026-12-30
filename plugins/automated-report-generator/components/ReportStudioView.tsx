"use client";

import React, { useState, useMemo, useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  FileText,
  Table2,
  Mail,
  MessageSquare,
  Download,
  Printer,
  Copy,
  Check,
} from "lucide-react";
import {
  RenderedReportBundle,
  ReportDataAdapter,
  ReportSnapshot,
  ReportTemplateId,
  SnapshotWindowPreset,
} from "../types";
import {
  REPORT_TEMPLATES,
  WINDOW_PRESETS,
  formatCellValue,
} from "../core/etl";
import { PluginActionButton, PluginActionStatus } from "./PluginControls";

type StudioPreviewTab = "executive" | "spreadsheet" | "email" | "webhook";
type SheetPreviewTab = "summary" | "breakdown" | "register";
type WebhookPreviewKind = "slack" | "teams";

export interface ReportStudioViewProps {
  adapters: ReportDataAdapter<Record<string, unknown>>[];
  activeAdapterId: string;
  onAdapterChange: (id: string) => void;
  templateId: ReportTemplateId;
  onTemplateChange: (id: ReportTemplateId) => void;
  windowPreset: SnapshotWindowPreset;
  onWindowChange: (preset: SnapshotWindowPreset) => void;
  snapshot: ReportSnapshot<Record<string, unknown>>;
  bundle: RenderedReportBundle;
  isExportingXlsx: boolean;
  xlsxActionStatus?: PluginActionStatus;
  onDownloadXlsx: () => void;
  onDownloadCsv: () => void;
  onDownloadHtml: () => void;
  onNotify: (title: string, message: string, tone?: "success" | "warning" | "error" | "info") => void;
}

function formatUtcCompact(iso: string): string {
  try {
    return new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
  } catch {
    return iso;
  }
}

const emptySubscribe = () => () => {};

function subscribeDarkMode(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getIsDarkMode(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function formatUsdCompact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

interface BreakdownDatum {
  groupKey: string;
  count: number;
  sharePercent: number;
  exceptionCount: number;
  numericTotal: number;
}

interface BreakdownTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: BreakdownDatum }>;
  numericSummaryLabel?: string;
}

function BreakdownTooltip({
  active,
  payload,
  numericSummaryLabel,
}: BreakdownTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  const allFlagged = item.exceptionCount > 0 && item.exceptionCount === item.count;
  const someFlagged = item.exceptionCount > 0 && !allFlagged;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md shadow-xl p-2.5 min-w-[180px] text-xs font-sans pointer-events-none select-none">
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-200/80 dark:border-zinc-800">
        <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
          {item.groupKey}
        </span>
        <span
          className={`font-mono font-bold tabular-nums shrink-0 ${
            allFlagged
              ? "text-rose-600 dark:text-rose-400"
              : someFlagged
              ? "text-amber-600 dark:text-amber-400"
              : "text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {item.sharePercent.toFixed(1)}%
        </span>
      </div>
      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-zinc-400">Records:</span>
          <span className="font-semibold text-slate-900 dark:text-zinc-100">
            {item.count}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-zinc-400">Flagged:</span>
          <span
            className={`font-semibold ${
              item.exceptionCount > 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-slate-600 dark:text-zinc-400"
            }`}
          >
            {item.exceptionCount}
          </span>
        </div>
        {numericSummaryLabel && Number.isFinite(item.numericTotal) && (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100 dark:border-zinc-800">
            <span className="text-slate-500 dark:text-zinc-400 truncate">
              {numericSummaryLabel}:
            </span>
            <span className="font-semibold text-slate-900 dark:text-zinc-100">
              {formatUsdCompact(item.numericTotal)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportStudioView({
  adapters,
  activeAdapterId,
  onAdapterChange,
  templateId,
  onTemplateChange,
  windowPreset,
  onWindowChange,
  snapshot,
  bundle,
  isExportingXlsx,
  xlsxActionStatus = "idle",
  onDownloadXlsx,
  onDownloadCsv,
  onDownloadHtml,
  onNotify,
}: ReportStudioViewProps) {
  const [previewTab, setPreviewTab] = useState<StudioPreviewTab>("executive");
  const [sheetTab, setSheetTab] = useState<SheetPreviewTab>("register");
  const [webhookKind, setWebhookKind] = useState<WebhookPreviewKind>("slack");
  const [showRawEmailHtml, setShowRawEmailHtml] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const isChartClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDarkMode = useSyncExternalStore(
    subscribeDarkMode,
    getIsDarkMode,
    () => false
  );

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify("Copied to Clipboard", `${label} copied cleanly.`, "info");
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      onNotify("Copy Failed", "Clipboard permission was denied by the browser.", "warning");
    }
  };

  // Isolated Print-to-PDF lifecycle (hides host UI via html.printing-report rules in globals.css)
  useEffect(() => {
    if (!isPrinting) return;
    document.documentElement.classList.add("printing-report");

    const cleanup = () => {
      document.documentElement.classList.remove("printing-report");
      setIsPrinting(false);
    };

    const handleAfterPrint = () => cleanup();
    window.addEventListener("afterprint", handleAfterPrint);

    const timer = window.setTimeout(() => {
      window.print();
    }, 80);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", handleAfterPrint);
      document.documentElement.classList.remove("printing-report");
    };
  }, [isPrinting]);

  const activeWebhookJson = useMemo(() => {
    const payload =
      webhookKind === "slack" ? bundle.slackPayload : bundle.teamsPayload;
    return JSON.stringify(payload, null, 2);
  }, [webhookKind, bundle]);

  const breakdownChartHeight = useMemo(
    () => Math.max(168, snapshot.groupedBreakdown.length * 40 + 28),
    [snapshot.groupedBreakdown.length]
  );

  return (
    <div className="space-y-6">
      {/* 1. Pipeline Configuration Strip */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] p-4 sm:p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* Adapter Selector */}
          <div className="lg:col-span-3 space-y-1.5">
            <label
              htmlFor="report-adapter-select"
              className="block text-xs font-medium text-slate-600 dark:text-zinc-400"
            >
              Data Source Adapter
            </label>
            <select
              id="report-adapter-select"
              value={activeAdapterId}
              onChange={(e) => onAdapterChange(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#121318] text-xs font-medium text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400 dark:focus:border-zinc-600 cursor-pointer"
            >
              {adapters.map((adapter) => (
                <option key={adapter.id} value={adapter.id}>
                  {adapter.name}
                </option>
              ))}
            </select>
          </div>

          {/* Snapshot Window Picker */}
          <div className="lg:col-span-3 space-y-1.5">
            <label
              htmlFor="report-window-select"
              className="block text-xs font-medium text-slate-600 dark:text-zinc-400"
            >
              Snapshot Time Window
            </label>
            <select
              id="report-window-select"
              value={windowPreset}
              onChange={(e) => onWindowChange(e.target.value as SnapshotWindowPreset)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#121318] text-xs font-medium text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400 dark:focus:border-zinc-600 cursor-pointer"
            >
              {WINDOW_PRESETS.map((win) => (
                <option key={win.id} value={win.id}>
                  {win.label}
                </option>
              ))}
            </select>
          </div>

          {/* Report Template Switcher */}
          <div className="lg:col-span-6 space-y-1.5">
            <span className="block text-xs font-medium text-slate-600 dark:text-zinc-400">
              Report Template
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#121318] border border-slate-200/80 dark:border-zinc-800">
              {REPORT_TEMPLATES.map((tpl) => {
                const active = tpl.id === templateId;
                const shortLabel =
                  tpl.id === "executive_summary"
                    ? "Executive"
                    : tpl.id === "exceptions_risk"
                    ? "Risk & Issues"
                    : "Full Register";
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onTemplateChange(tpl.id)}
                    className={`px-2 sm:px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                      active
                        ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                    }`}
                    title={tpl.description}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Unboxed Frozen Snapshot Metadata Strip (Zero-pill discipline) */}
        <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums text-[11px]">
            <span className="text-slate-700 dark:text-zinc-300 font-medium">
              Snapshot {snapshot.snapshotId}
            </span>
            <span aria-hidden="true">·</span>
            <span>Hash {snapshot.contentHash}</span>
            <span aria-hidden="true">·</span>
            <span>
              {snapshot.rowCount} / {snapshot.totalSourceRows} rows
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                snapshot.exceptionCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }
            >
              {snapshot.exceptionCount} flagged
            </span>
          </div>
          <span className="font-mono tabular-nums text-[11px]">
            Captured {formatUtcCompact(snapshot.capturedAt)}
          </span>
        </div>
      </section>

      {/* 2. Format Preview Switcher & Direct Export Actions */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-zinc-800/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Interactive Preview Tabs (2x2 rounded-2xl grid on mobile, capsule pill on md+) */}
          <div className="grid grid-cols-2 w-full md:w-auto md:inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#121318] border border-slate-200/80 dark:border-zinc-800 self-start">
            {(
              [
                { id: "executive", label: "Executive PDF / HTML", shortLabel: "Executive", icon: FileText },
                { id: "spreadsheet", label: "Excel & CSV", shortLabel: "Excel & CSV", icon: Table2 },
                { id: "email", label: "Email Digest", shortLabel: "Email", icon: Mail },
                { id: "webhook", label: "Slack & Teams", shortLabel: "Slack / Teams", icon: MessageSquare },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = previewTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewTab(tab.id)}
                  className={`inline-flex items-center justify-center md:justify-start gap-1.5 px-2.5 md:px-3 py-2 md:py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Direct Artifact Exports */}
          <div className="flex flex-wrap items-center gap-2">
            {previewTab === "executive" && (
              <>
                <PluginActionButton
                  onClick={onDownloadHtml}
                  icon={<Download className="w-3.5 h-3.5 shrink-0" />}
                  label="Download HTML"
                  loadingLabel="Exporting..."
                  successLabel="Exported"
                  className="px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setIsPrinting(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
              </>
            )}

            {previewTab === "spreadsheet" && (
              <>
                <PluginActionButton
                  onClick={onDownloadCsv}
                  icon={<Download className="w-3.5 h-3.5 shrink-0" />}
                  label="Download CSV"
                  loadingLabel="Exporting..."
                  successLabel="Exported"
                  className="px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors"
                />
                <PluginActionButton
                  onClick={onDownloadXlsx}
                  status={isExportingXlsx ? "loading" : xlsxActionStatus}
                  disabled={isExportingXlsx}
                  icon={<Download className="w-3.5 h-3.5 shrink-0" />}
                  label="Download Styled XLSX"
                  loadingLabel="Building XLSX..."
                  successLabel="Exported"
                  className="px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors"
                />
              </>
            )}

            {previewTab === "email" && (
              <>
                <button
                  type="button"
                  onClick={() => setShowRawEmailHtml((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>{showRawEmailHtml ? "Visual Preview" : "Inspect HTML Source"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText("email-html", bundle.emailHtml, "HTML email payload")
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === "email-html" ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copy Email HTML</span>
                </button>
              </>
            )}

            {previewTab === "webhook" && (
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    "webhook-json",
                    activeWebhookJson,
                    webhookKind === "slack" ? "Slack Block Kit JSON" : "Teams Adaptive Card JSON"
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedKey === "webhook-json" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>Copy JSON Payload</span>
              </button>
            )}
          </div>
        </div>

        {/* 3. Live Preview Canvas */}
        <div className="p-4 sm:p-6">
          {/* A. EXECUTIVE REPORT PREVIEW */}
          {previewTab === "executive" && (
            <div className="max-w-4xl mx-auto border border-slate-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#121318] p-6 sm:p-8 space-y-6">
              {/* Document Header */}
              <div className="pb-5 border-b border-slate-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {snapshot.organizationName} · {snapshot.domainLabel}
                  </p>
                  <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100 mt-1">
                    {snapshot.templateLabel}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                    {snapshot.adapterName} · Window: {snapshot.window.label}
                  </p>
                </div>
                <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-zinc-400 sm:text-right space-y-0.5">
                  <div>Snapshot: {snapshot.snapshotId}</div>
                  <div>Captured: {formatUtcCompact(snapshot.capturedAt)}</div>
                  <div>Integrity: {snapshot.contentHash}</div>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-lg">
                {snapshot.kpis.map((kpi) => (
                  <div key={kpi.id} className="p-4">
                    <div className="text-xs text-slate-500 dark:text-zinc-400">
                      {kpi.label}
                    </div>
                    <div
                      className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold tracking-tight ${
                        kpi.tone === "positive"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : kpi.tone === "warning"
                          ? "text-amber-600 dark:text-amber-400"
                          : kpi.tone === "danger"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-900 dark:text-zinc-100"
                      }`}
                    >
                      {kpi.formattedValue}
                    </div>
                    {(kpi.deltaLabel || kpi.targetLabel) && (
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                        {[kpi.deltaLabel, kpi.targetLabel].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Distribution Breakdown (Interactive Recharts BarChart + Tooltip) */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    Distribution by {snapshot.groupByLabel}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                    {snapshot.groupedBreakdown.length} groups · Hover bars for details
                  </span>
                </div>
                <div className="border border-slate-200 dark:border-zinc-800 rounded-lg p-3 sm:p-4 bg-white dark:bg-[#121318]/40">
                  {snapshot.groupedBreakdown.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                      No grouped distribution data available for this snapshot window.
                    </div>
                  ) : isChartClient ? (
                    <div
                      className="w-full font-mono text-[11px]"
                      style={{ height: breakdownChartHeight }}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={snapshot.groupedBreakdown}
                          layout="vertical"
                          margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            horizontal={false}
                            stroke={
                              isDarkMode
                                ? "rgba(161, 161, 170, 0.16)"
                                : "rgba(148, 163, 184, 0.25)"
                            }
                          />
                          <XAxis
                            type="number"
                            allowDecimals={false}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: isDarkMode ? "#a1a1aa" : "#64748b", fontSize: 11 }}
                          />
                          <YAxis
                            type="category"
                            dataKey="groupKey"
                            width={126}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: isDarkMode ? "#a1a1aa" : "#64748b", fontSize: 11 }}
                            tickFormatter={(val: string) =>
                              val.length > 18 ? `${val.slice(0, 17)}...` : val
                            }
                          />
                          <Tooltip
                            cursor={{
                              fill: isDarkMode
                                ? "rgba(244, 244, 245, 0.07)"
                                : "rgba(15, 23, 42, 0.06)",
                            }}
                            wrapperStyle={{ outline: "none", zIndex: 30 }}
                            content={(props) => (
                              <BreakdownTooltip
                                active={props.active}
                                payload={
                                  props.payload as unknown as Array<{
                                    payload: BreakdownDatum;
                                  }>
                                }
                                numericSummaryLabel={snapshot.numericSummaryLabel}
                              />
                            )}
                          />
                          <Bar
                            dataKey="count"
                            name="Records"
                            radius={[0, 4, 4, 0]}
                            barSize={18}
                            animationDuration={320}
                          >
                            {snapshot.groupedBreakdown.map((item) => {
                              const fill =
                                item.exceptionCount > 0 && item.exceptionCount === item.count
                                  ? isDarkMode
                                    ? "#fb7185"
                                    : "#e11d48"
                                  : item.exceptionCount > 0
                                  ? isDarkMode
                                    ? "#fbbf24"
                                    : "#d97706"
                                  : isDarkMode
                                  ? "#e4e4e7"
                                  : "#0f172a";
                              return (
                                <Cell
                                  key={item.groupKey}
                                  fill={fill}
                                />
                              );
                            })}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs font-mono text-slate-400 dark:text-zinc-500">
                      Rendering distribution chart...
                    </div>
                  )}
                </div>
              </div>

              {/* Register Table Preview */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    Frozen Snapshot Register
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                    Previewing {Math.min(snapshot.rows.length, 12)} of {snapshot.rowCount} rows
                  </span>
                </div>
                <div className="overflow-x-auto border border-slate-200 dark:border-zinc-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400">
                        {snapshot.columns.map((col) => (
                          <th
                            key={col.key}
                            className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                              col.align === "right"
                                ? "text-right"
                                : col.align === "center"
                                ? "text-center"
                                : "text-left"
                            }`}
                          >
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-zinc-800/70">
                      {snapshot.rows.slice(0, 12).map((row, idx) => (
                        <tr
                          key={`exec-row-${idx}`}
                          className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/50"
                        >
                          {snapshot.columns.map((col) => {
                            const val = formatCellValue(row, col);
                            const isMono =
                              col.type === "number" ||
                              col.type === "currency" ||
                              col.type === "percent" ||
                              col.type === "date";
                            return (
                              <td
                                key={col.key}
                                className={`py-2 px-3 whitespace-nowrap text-slate-800 dark:text-zinc-200 ${
                                  isMono ? "font-mono tabular-nums" : ""
                                } ${
                                  col.align === "right"
                                    ? "text-right"
                                    : col.align === "center"
                                    ? "text-center"
                                    : "text-left"
                                }`}
                              >
                                {val}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* B. SPREADSHEET (XLSX / CSV) PREVIEW */}
          {previewTab === "spreadsheet" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#121318] border border-slate-200/80 dark:border-zinc-800">
                  {(
                    [
                      { id: "summary", label: "Sheet 1: Executive Summary" },
                      { id: "breakdown", label: "Sheet 2: Group Breakdown (Formulas)" },
                      { id: "register", label: "Sheet 3: Audit Register" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSheetTab(st.id)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        sheetTab === st.id
                          ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                          : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                  3 worksheets · Live Excel SUM formulas · Auto-filter enabled
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#121318]">
                {sheetTab === "summary" && (
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="bg-slate-900 dark:bg-zinc-800 text-white">
                        <th className="py-2.5 px-3 font-semibold">Key Metric</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Computed Value</th>
                        <th className="py-2.5 px-3 font-semibold">Delta / Context</th>
                        <th className="py-2.5 px-3 font-semibold">Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                      {snapshot.kpis.map((kpi) => (
                        <tr key={kpi.id}>
                          <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-zinc-100">
                            {kpi.label}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-zinc-100">
                            {kpi.formattedValue}
                          </td>
                          <td className="py-2.5 px-3 font-sans text-slate-600 dark:text-zinc-400">
                            {kpi.deltaLabel || "—"}
                          </td>
                          <td className="py-2.5 px-3 font-sans text-slate-600 dark:text-zinc-400">
                            {kpi.targetLabel || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {sheetTab === "breakdown" && (
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="bg-slate-900 dark:bg-zinc-800 text-white">
                        <th className="py-2.5 px-3 font-semibold">{snapshot.groupByLabel}</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Record Count</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Share %</th>
                        {snapshot.numericSummaryLabel && (
                          <th className="py-2.5 px-3 font-semibold text-right">
                            {snapshot.numericSummaryLabel}
                          </th>
                        )}
                        <th className="py-2.5 px-3 font-semibold text-right">Flagged</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                      {snapshot.groupedBreakdown.map((g) => (
                        <tr key={g.groupKey}>
                          <td className="py-2 px-3 font-sans font-medium text-slate-900 dark:text-zinc-100">
                            {g.groupKey}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-800 dark:text-zinc-200">
                            {g.count}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600 dark:text-zinc-400">
                            {g.sharePercent.toFixed(1)}%
                          </td>
                          {snapshot.numericSummaryLabel && (
                            <td className="py-2 px-3 text-right text-slate-800 dark:text-zinc-200">
                              {new Intl.NumberFormat("en-US", {
                                style: "currency",
                                currency: "USD",
                                maximumFractionDigits: 0,
                              }).format(g.numericTotal)}
                            </td>
                          )}
                          <td className="py-2 px-3 text-right text-slate-800 dark:text-zinc-200">
                            {g.exceptionCount}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-100 dark:bg-zinc-900 font-semibold border-t-2 border-slate-900 dark:border-zinc-500">
                        <td className="py-2.5 px-3 font-sans text-slate-900 dark:text-zinc-100">
                          Total (=SUM formula in XLSX)
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-900 dark:text-zinc-100">
                          {snapshot.totalSourceRows}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-900 dark:text-zinc-100">
                          100.0%
                        </td>
                        {snapshot.numericSummaryLabel && (
                          <td className="py-2.5 px-3 text-right text-slate-900 dark:text-zinc-100">
                            {new Intl.NumberFormat("en-US", {
                              style: "currency",
                              currency: "USD",
                              maximumFractionDigits: 0,
                            }).format(
                              snapshot.groupedBreakdown.reduce((s, x) => s + x.numericTotal, 0)
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right text-slate-900 dark:text-zinc-100">
                          {snapshot.exceptionCount}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}

                {sheetTab === "register" && (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-900 dark:bg-zinc-800 text-white">
                        <th className="py-2.5 px-3 font-mono text-[11px] w-10 text-right">#</th>
                        {snapshot.columns.map((col) => (
                          <th
                            key={col.key}
                            className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                              col.align === "right"
                                ? "text-right"
                                : col.align === "center"
                                ? "text-center"
                                : "text-left"
                            }`}
                          >
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                      {snapshot.rows.slice(0, 15).map((row, idx) => (
                        <tr
                          key={`sheet-row-${idx}`}
                          className={
                            idx % 2 === 1 ? "bg-slate-50/70 dark:bg-zinc-900/40" : ""
                          }
                        >
                          <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-400 dark:text-zinc-500 text-right">
                            {idx + 1}
                          </td>
                          {snapshot.columns.map((col) => (
                            <td
                              key={col.key}
                              className={`py-2 px-3 whitespace-nowrap text-slate-800 dark:text-zinc-200 ${
                                col.type !== "string" ? "font-mono tabular-nums" : ""
                              } ${
                                col.align === "right"
                                  ? "text-right"
                                  : col.align === "center"
                                  ? "text-center"
                                  : "text-left"
                              }`}
                            >
                              {formatCellValue(row, col)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* C. EMAIL HTML DIGEST PREVIEW */}
          {previewTab === "email" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-400">
                <div>
                  <span className="font-medium text-slate-900 dark:text-zinc-100">Subject:</span>{" "}
                  [Automated Report] {snapshot.templateLabel} — {snapshot.adapterName} (
                  {snapshot.window.label})
                </div>
                <div className="font-mono tabular-nums text-[11px]">
                  Table-safe inline HTML · {(bundle.emailHtml.length / 1024).toFixed(1)} KB
                </div>
              </div>

              {showRawEmailHtml ? (
                <pre className="p-4 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-[11px] font-mono text-slate-800 dark:text-zinc-200 overflow-x-auto max-h-[520px]">
                  {bundle.emailHtml}
                </pre>
              ) : (
                <div className="rounded-lg border border-slate-200 dark:border-zinc-800 overflow-hidden bg-slate-50">
                  <iframe
                    title="Email HTML Digest Preview"
                    srcDoc={bundle.emailHtml}
                    className="w-full h-[540px] border-0 bg-white"
                    sandbox=""
                  />
                </div>
              )}
            </div>
          )}

          {/* D. SLACK & TEAMS BLOCK DIGEST PREVIEW */}
          {previewTab === "webhook" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#121318] border border-slate-200/80 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setWebhookKind("slack")}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      webhookKind === "slack"
                        ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    Slack Block Kit
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebhookKind("teams")}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      webhookKind === "teams"
                        ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    Microsoft Teams Adaptive Card
                  </button>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                  {webhookKind === "slack" ? "application/json · Block Kit" : "AdaptiveCard Schema v1.5"}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                {/* Visual Rendered Card Preview */}
                <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#121318] p-5 space-y-4">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {webhookKind === "slack"
                      ? `${snapshot.organizationName} Report Pipeline · #operations-reports`
                      : `${snapshot.organizationName} · Adaptive Card Preview`}
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {snapshot.templateLabel} — {snapshot.adapterName}
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      {snapshot.kpis.slice(0, 4).map((kpi) => (
                        <div key={kpi.id}>
                          <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            {kpi.label}
                          </div>
                          <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                            {kpi.formattedValue}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                        Breakdown by {snapshot.groupByLabel}
                      </div>
                      {snapshot.groupedBreakdown.slice(0, 5).map((g) => (
                        <div
                          key={g.groupKey}
                          className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400"
                        >
                          <span>{g.groupKey}</span>
                          <span className="font-mono tabular-nums">
                            {g.count} ({g.sharePercent.toFixed(1)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="pt-2.5 border-t border-slate-200 dark:border-zinc-800 font-mono text-[10.5px] text-slate-500 dark:text-zinc-400">
                      Window: {snapshot.window.label} · Snapshot {snapshot.snapshotId} · Hash{" "}
                      {snapshot.contentHash}
                    </div>
                  </div>
                </div>

                {/* Raw JSON Payload */}
                <pre className="p-4 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-[11px] font-mono text-slate-800 dark:text-zinc-200 overflow-x-auto max-h-[420px]">
                  {activeWebhookJson}
                </pre>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Isolated Print-to-PDF Portal (only rendered when printing) */}
      {isPrinting &&
        typeof document !== "undefined" &&
        createPortal(
          <div id="printable-report-portal" className="hidden print:block bg-white text-slate-950">
            <div className="space-y-5 p-2">
              <div className="pb-4 border-b-2 border-slate-900 flex items-end justify-between">
                <div>
                  <div className="text-xs text-slate-600">
                    {snapshot.organizationName} · {snapshot.domainLabel}
                  </div>
                  <h1 className="text-2xl font-bold text-slate-950 mt-0.5">
                    {snapshot.templateLabel}
                  </h1>
                  <div className="text-xs text-slate-600 mt-1">
                    Source: {snapshot.adapterName} · Window: {snapshot.window.label}
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-slate-600">
                  <div>Snapshot: {snapshot.snapshotId}</div>
                  <div>Captured: {formatUtcCompact(snapshot.capturedAt)}</div>
                  <div>Hash: {snapshot.contentHash}</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                {snapshot.kpis.map((kpi) => (
                  <div key={kpi.id} className="p-3 border border-slate-300">
                    <div className="text-[11px] text-slate-600">{kpi.label}</div>
                    <div className="font-mono text-lg font-bold text-slate-950 mt-1">
                      {kpi.formattedValue}
                    </div>
                    {kpi.deltaLabel && (
                      <div className="text-[10px] text-slate-600 mt-0.5">{kpi.deltaLabel}</div>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <h2 className="text-sm font-bold text-slate-950 mb-2">
                  Distribution by {snapshot.groupByLabel}
                </h2>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-400 bg-slate-100">
                      <th className="py-1.5 px-2 text-left">{snapshot.groupByLabel}</th>
                      <th className="py-1.5 px-2 text-right">Records</th>
                      <th className="py-1.5 px-2 text-right">Share</th>
                      <th className="py-1.5 px-2 text-right">Flagged</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.groupedBreakdown.map((g) => (
                      <tr key={g.groupKey} className="border-b border-slate-200">
                        <td className="py-1.5 px-2">{g.groupKey}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{g.count}</td>
                        <td className="py-1.5 px-2 text-right font-mono">
                          {g.sharePercent.toFixed(1)}%
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono">{g.exceptionCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h2 className="text-sm font-bold text-slate-950 mb-2">
                  Frozen Snapshot Register ({snapshot.rowCount} records)
                </h2>
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b-2 border-slate-900 bg-slate-100">
                      {snapshot.columns.map((col) => (
                        <th
                          key={col.key}
                          className={`py-1.5 px-2 ${
                            col.align === "right" ? "text-right" : "text-left"
                          }`}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.rows.map((row, idx) => (
                      <tr key={`print-row-${idx}`} className="border-b border-slate-200">
                        {snapshot.columns.map((col) => (
                          <td
                            key={col.key}
                            className={`py-1.5 px-2 ${
                              col.align === "right" ? "text-right font-mono" : "text-left"
                            }`}
                          >
                            {formatCellValue(row, col)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
