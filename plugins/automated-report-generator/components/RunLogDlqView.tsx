"use client";

import React, { useState, useMemo, useSyncExternalStore } from "react";
import {
  RotateCw,
  CopyCheck,
  ChevronDown,
  ChevronUp,
  Search,
  AlertTriangle,
  CheckCircle2,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import {
  DeadLetterEntry,
  PipelineRunRecord,
  PipelineRunStatus,
} from "../types";
import { PluginHoldConfirmButton } from "./PluginControls";

const emptySubscribe = () => () => {};

interface RunChartDatum {
  label: string;
  totalMs: number;
  extractMs: number;
  transformMs: number;
  renderMs: number;
  deliverMs: number;
  status: PipelineRunStatus;
  scheduleName: string;
  rowCount: number;
  executedAt: string;
}

function RunLatencyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: RunChartDatum }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const r = payload[0].payload;
  const statusTone =
    r.status === "DELIVERED"
      ? "text-emerald-600 dark:text-emerald-400"
      : r.status === "FAILED"
      ? "text-rose-600 dark:text-rose-400"
      : "text-amber-600 dark:text-amber-400";

  return (
    <div className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md shadow-xl p-2.5 min-w-[200px] text-xs font-sans pointer-events-none select-none">
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-200/80 dark:border-zinc-800">
        <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
          {r.scheduleName}
        </span>
        <span className={`font-mono font-bold tabular-nums text-[11px] shrink-0 ${statusTone}`}>
          {r.totalMs}ms
        </span>
      </div>
      <div className="space-y-1 font-mono text-[10px] tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-500 dark:text-zinc-400">Status:</span>
          <span className={`font-semibold ${statusTone}`}>{r.status}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-500 dark:text-zinc-400">Extract / Transform:</span>
          <span className="text-slate-800 dark:text-zinc-200">
            {r.extractMs}ms / {r.transformMs}ms
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-500 dark:text-zinc-400">Render / Deliver:</span>
          <span className="text-slate-800 dark:text-zinc-200">
            {r.renderMs}ms / {r.deliverMs}ms
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-zinc-800">
          <span className="text-slate-500 dark:text-zinc-400">Records:</span>
          <span className="font-semibold text-slate-900 dark:text-zinc-100">{r.rowCount}</span>
        </div>
      </div>
    </div>
  );
}

export interface RunLogDlqViewProps {
  runs: PipelineRunRecord[];
  dlq: DeadLetterEntry[];
  isRunning: boolean;
  onTestDuplicateRetry: (run: PipelineRunRecord) => void;
  onReplayDlq: (entry: DeadLetterEntry) => void;
  onDismissDlq: (dlqId: string) => void;
  onClearHistory: () => void;
  onRunFirstReport: () => void;
  isDarkMode?: boolean;
}

function formatUtcTime(iso: string): string {
  try {
    return new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
  } catch {
    return iso;
  }
}

export function RunLogDlqView({
  runs,
  dlq,
  isRunning,
  onTestDuplicateRetry,
  onReplayDlq,
  onDismissDlq,
  onClearHistory,
  onRunFirstReport,
  isDarkMode = false,
}: RunLogDlqViewProps) {
  const isChartClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [subTab, setSubTab] = useState<"runs" | "dlq">("runs");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PipelineRunStatus>("ALL");
  const [query, setQuery] = useState("");
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  const pendingDlqCount = useMemo(
    () => dlq.filter((d) => d.status === "PENDING_RETRY").length,
    [dlq]
  );

  const filteredRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return runs.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.scheduleName.toLowerCase().includes(q) ||
        r.adapterName.toLowerCase().includes(q) ||
        r.idempotencyKey.toLowerCase().includes(q) ||
        r.snapshotHash.toLowerCase().includes(q) ||
        r.targetEndpoint.toLowerCase().includes(q)
      );
    });
  }, [runs, statusFilter, query]);

  const runChartData = useMemo<RunChartDatum[]>(
    () =>
      [...filteredRuns]
        .slice(0, 14)
        .reverse()
        .map((r, idx) => ({
          label: `#${idx + 1}`,
          totalMs: r.timings.totalMs,
          extractMs: r.timings.extractMs,
          transformMs: r.timings.transformMs,
          renderMs: r.timings.renderMs,
          deliverMs: r.timings.deliverMs,
          status: r.status,
          scheduleName: r.scheduleName,
          rowCount: r.rowCount,
          executedAt: r.executedAt,
        })),
    [filteredRuns]
  );

  return (
    <div className="space-y-6">
      {/* Compact Run Latency & Outcome Chart with Interactive Recharts Tooltip */}
      {subTab === "runs" && isChartClient && runChartData.length > 0 && (
        <section className="relative z-10 rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Recent Pipeline Run Duration
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400">
              Last {runChartData.length} runs · Hover bars for stage timings
            </span>
          </div>
          <div className="w-full h-36 font-mono text-[10px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={runChartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDarkMode ? "rgba(161,161,170,0.16)" : "rgba(148,163,184,0.28)"}
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: isDarkMode ? "#a1a1aa" : "#64748b", fontSize: 10 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v}ms`}
                  tick={{ fill: isDarkMode ? "#a1a1aa" : "#64748b", fontSize: 10 }}
                />
                <Tooltip
                  cursor={{
                    fill: isDarkMode ? "rgba(244,244,245,0.06)" : "rgba(15,23,42,0.05)",
                  }}
                  wrapperStyle={{ outline: "none", zIndex: 30 }}
                  content={(props) => (
                    <RunLatencyTooltip
                      active={props.active}
                      payload={props.payload as unknown as Array<{ payload: RunChartDatum }>}
                    />
                  )}
                />
                <Bar dataKey="totalMs" radius={[4, 4, 0, 0]} maxBarSize={32} animationDuration={280}>
                  {runChartData.map((item, i) => {
                    const fill =
                      item.status === "DELIVERED"
                        ? "#10b981"
                        : item.status === "FAILED"
                        ? "#f43f5e"
                        : "#f59e0b";
                    return <Cell key={`${item.label}-${i}`} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Top Tab Bar & Filter Controls */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-zinc-800/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#121318] border border-slate-200/80 dark:border-zinc-800 self-start">
            <button
              type="button"
              onClick={() => setSubTab("runs")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                subTab === "runs"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
              }`}
            >
              Delivery Run Log ({runs.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("dlq")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                subTab === "dlq"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
              }`}
            >
              Dead-Letter Queue ({pendingDlqCount} pending)
            </button>
          </div>

          {subTab === "runs" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by key, hash, schedule..."
                  className="h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400 w-52"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | PipelineRunStatus)
                }
                aria-label="Filter runs by status"
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-700 dark:text-zinc-300 focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="DELIVERED">Delivered</option>
                <option value="DEDUPLICATED">Deduplicated</option>
                <option value="FAILED">Failed (DLQ)</option>
              </select>

              {runs.length > 0 && (
                <PluginHoldConfirmButton
                  onConfirm={onClearHistory}
                  holdDurationMs={1200}
                  variant="fill"
                  label="Clear Log"
                  holdingLabel="Hold..."
                  confirmedLabel="Cleared"
                  title="Clear pipeline run history"
                  className="h-8 px-3 rounded-full border border-slate-200 dark:border-zinc-800 text-xs text-slate-600 hover:text-rose-700 dark:text-zinc-400 dark:hover:text-rose-300 cursor-pointer"
                />
              )}
            </div>
          )}
        </div>

        {/* RUN LOG CONTENT */}
        {subTab === "runs" && (
          <div>
            {filteredRuns.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <CheckCircle2 className="w-7 h-7 mx-auto text-slate-400 dark:text-zinc-600" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">
                    {runs.length === 0
                      ? "No pipeline runs recorded yet"
                      : "No runs match your current filter"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                    Execute a report run to capture an immutable snapshot hash, stage timings, idempotency key, and delivery receipt.
                  </p>
                </div>
                {runs.length === 0 && (
                  <button
                    type="button"
                    onClick={onRunFirstReport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors cursor-pointer"
                  >
                    Run First Report
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-zinc-800">
                {filteredRuns.map((run) => {
                  const isExpanded = expandedRunId === run.runId;
                  const statusTone =
                    run.status === "DELIVERED"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : run.status === "DEDUPLICATED"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-rose-600 dark:text-rose-400";

                  return (
                    <div key={run.runId} className="transition-colors">
                      <div className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className={`font-mono font-semibold ${statusTone}`}>
                              {run.status}
                            </span>
                            <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-zinc-100">
                              {run.scheduleName}
                            </span>
                            <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-500 dark:text-zinc-400">
                              {run.deliveryChannel.replace("_", " ")} → {run.targetEndpoint}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums text-[11px] text-slate-500 dark:text-zinc-400">
                            <span>{formatUtcTime(run.executedAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span>Key: {run.idempotencyKey}</span>
                            <span aria-hidden="true">·</span>
                            <span>Hash: {run.snapshotHash}</span>
                            <span aria-hidden="true">·</span>
                            <span>{run.timings.totalMs}ms total</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {run.status === "DELIVERED" && (
                            <button
                              type="button"
                              disabled={isRunning}
                              onClick={() => onTestDuplicateRetry(run)}
                              title="Re-submit the exact same Idempotency-Key to verify duplicate suppression"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <CopyCheck className="w-3.5 h-3.5" />
                              <span>Test Duplicate Retry</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRunId(isExpanded ? null : run.runId)
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-600 dark:text-zinc-300 cursor-pointer"
                          >
                            <span>Inspect</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Expanded Stage Timings & Delivery Receipt */}
                      {isExpanded && (
                        <div className="px-5 pb-4 pt-2 border-t border-slate-100 dark:border-zinc-800/80 bg-slate-50/70 dark:bg-[#121318]/60 space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
                            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                              <div className="text-[11px] font-sans text-slate-500 dark:text-zinc-400">
                                1. Extract &amp; Snapshot
                              </div>
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                                {run.timings.extractMs} ms
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                              <div className="text-[11px] font-sans text-slate-500 dark:text-zinc-400">
                                2. Transform &amp; KPIs
                              </div>
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                                {run.timings.transformMs} ms
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                              <div className="text-[11px] font-sans text-slate-500 dark:text-zinc-400">
                                3. Multi-Format Render
                              </div>
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                                {run.timings.renderMs} ms
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                              <div className="text-[11px] font-sans text-slate-500 dark:text-zinc-400">
                                4. Delivery &amp; Ack
                              </div>
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                                {run.timings.deliverMs} ms
                              </div>
                            </div>
                          </div>

                          {run.receipt && (
                            <div className="space-y-1.5">
                              <div className="text-xs text-slate-600 dark:text-zinc-400">
                                <span className="font-medium text-slate-900 dark:text-zinc-100">
                                  Receipt:
                                </span>{" "}
                                HTTP {run.receipt.httpStatus} {run.receipt.statusText} ·{" "}
                                {run.receipt.responseSummary}
                              </div>
                              <pre className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121318] text-[11px] font-mono text-slate-700 dark:text-zinc-300 overflow-x-auto max-h-48">
                                {run.receipt.payloadPreview}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* DEAD-LETTER QUEUE CONTENT */}
        {subTab === "dlq" && (
          <div>
            {dlq.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">
                  Dead-letter queue is clear
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                  Toggle &ldquo;Simulate Failure&rdquo; in the top bar and run a report to test dead-letter capture and safe idempotent replay.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-zinc-800">
                {dlq.map((entry) => (
                  <div
                    key={entry.dlqId}
                    className="px-5 py-4 space-y-2.5 hover:bg-slate-50/60 dark:hover:bg-zinc-900/40"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <AlertTriangle
                            className={`w-3.5 h-3.5 shrink-0 ${
                              entry.status === "PENDING_RETRY"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          />
                          <span className="font-semibold text-slate-900 dark:text-zinc-100">
                            {entry.scheduleName}
                          </span>
                          <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              entry.status === "PENDING_RETRY"
                                ? "text-rose-600 dark:text-rose-400"
                                : entry.status === "REPLAYED"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-500 dark:text-zinc-400"
                            }`}
                          >
                            {entry.status.replace("_", " ")}
                          </span>
                        </div>
                        <p className="text-xs text-rose-700 dark:text-rose-300">
                          {entry.errorDetail}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 font-mono tabular-nums text-[11px] text-slate-500 dark:text-zinc-400">
                          <span>Failed {formatUtcTime(entry.failedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>Attempts: {entry.attemptCount}</span>
                          <span aria-hidden="true">·</span>
                          <span>Key: {entry.idempotencyKey}</span>
                          <span aria-hidden="true">·</span>
                          <span>Snapshot: {entry.snapshotHash}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {entry.status === "PENDING_RETRY" && (
                          <button
                            type="button"
                            disabled={isRunning}
                            onClick={() => onReplayDlq(entry)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Replay Delivery</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDismissDlq(entry.dlqId)}
                          title="Dismiss dead-letter record"
                          className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
