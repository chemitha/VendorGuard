"use client";

import React, { useState, useMemo } from "react";
import {
  Plus,
  Play,
  Pause,
  Trash2,
  Copy,
  Check,
  Clock,
  Terminal,
} from "lucide-react";
import {
  DeliveryChannel,
  ReportDataAdapter,
  ReportFormat,
  ReportSchedule,
  ReportTemplateId,
  SnapshotWindowPreset,
} from "../types";
import {
  CRON_PRESETS,
  computeNextCronRuns,
  validateCronExpression,
} from "../core/cron";
import { REPORT_TEMPLATES, WINDOW_PRESETS } from "../core/etl";
import { PluginHoldConfirmButton, PluginTooltip } from "./PluginControls";

export interface SchedulesViewProps {
  schedules: ReportSchedule[];
  adapters: ReportDataAdapter<Record<string, unknown>>[];
  isRunning: boolean;
  onCreateSchedule: (schedule: ReportSchedule) => void;
  onToggleSchedule: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
  onRunScheduleNow: (schedule: ReportSchedule) => void;
  onNotify: (title: string, message: string, tone?: "success" | "warning" | "error" | "info") => void;
}

const FORMAT_OPTIONS: { id: ReportFormat; label: string }[] = [
  { id: "pdf_html", label: "Executive PDF/HTML" },
  { id: "xlsx", label: "Styled Excel (XLSX)" },
  { id: "csv", label: "CSV" },
  { id: "email_html", label: "Email HTML" },
  { id: "slack", label: "Slack Block Kit" },
  { id: "teams", label: "Teams Adaptive Card" },
];

const CHANNEL_OPTIONS: { id: DeliveryChannel; label: string; placeholder: string }[] = [
  { id: "email_html", label: "Email Digest (HTML)", placeholder: "controller@company.com" },
  { id: "slack", label: "Slack Webhook", placeholder: "https://hooks.slack.com/services/... or #channel" },
  { id: "teams", label: "Microsoft Teams Webhook", placeholder: "https://outlook.office.com/webhook/..." },
  { id: "webhook", label: "Custom JSON Webhook", placeholder: "https://api.yourdomain.com/reports/ingest" },
  { id: "download_only", label: "Local Archive Only", placeholder: "Browser Download Archive" },
];

function formatUtcTimestamp(iso?: string): string {
  if (!iso) return "Never";
  try {
    return new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  } catch {
    return iso;
  }
}

export function SchedulesView({
  schedules,
  adapters,
  isRunning,
  onCreateSchedule,
  onToggleSchedule,
  onDeleteSchedule,
  onRunScheduleNow,
  onNotify,
}: SchedulesViewProps) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState("");
  const [adapterId, setAdapterId] = useState(adapters[0]?.id || "host-vendor-compliance");
  const [templateId, setTemplateId] = useState<ReportTemplateId>("executive_summary");
  const [windowPreset, setWindowPreset] = useState<SnapshotWindowPreset>("last_30_days");
  const [cronExpression, setCronExpression] = useState("0 9 * * 1");
  const [deliveryChannel, setDeliveryChannel] = useState<DeliveryChannel>("email_html");
  const [targetEndpoint, setTargetEndpoint] = useState("finance-ops@company.com");
  const [selectedFormats, setSelectedFormats] = useState<ReportFormat[]>([
    "pdf_html",
    "xlsx",
    "email_html",
  ]);
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);

  const cronCheck = useMemo(
    () => validateCronExpression(cronExpression),
    [cronExpression]
  );

  const nextRuns = useMemo(
    () => (cronCheck.valid ? computeNextCronRuns(cronExpression, 3) : []),
    [cronCheck.valid, cronExpression]
  );

  const toggleFormat = (fmt: ReportFormat) => {
    setSelectedFormats((prev) =>
      prev.includes(fmt)
        ? prev.length > 1
          ? prev.filter((f) => f !== fmt)
          : prev
        : [...prev, fmt]
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify("Schedule Name Required", "Provide a descriptive name for this report job.", "warning");
      return;
    }
    if (!cronCheck.valid) {
      onNotify("Invalid Cron Expression", cronCheck.error || "Check the 5-field cron syntax.", "warning");
      return;
    }

    const nowIso = new Date().toISOString();
    const newSchedule: ReportSchedule = {
      id: `sched_${Date.now().toString(36)}`,
      name: name.trim(),
      adapterId,
      templateId,
      windowPreset,
      cronExpression: cronExpression.trim(),
      timezone: "UTC",
      formats: selectedFormats,
      deliveryChannel,
      targetEndpoint: targetEndpoint.trim() || "Local Archive",
      recipients: targetEndpoint.trim() || "stakeholders@company.com",
      enabled: true,
      createdAt: nowIso,
      nextRunAt: nextRuns[0] || nowIso,
    };

    onCreateSchedule(newSchedule);
    setName("");
    setShowCreateForm(false);
    onNotify("Schedule Created", `"${newSchedule.name}" registered for automated runs.`, "success");
  };

  const activeScheduleForSnippet = schedules[0];
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-app.example.com";

  const curlSnippet = `curl -X POST "${origin}/api/reports/run" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer \${REPORT_CRON_SECRET}" \\
  -H "Idempotency-Key: ${activeScheduleForSnippet?.id || "sched-weekly"}_$(date -u +%Y-%m-%d)" \\
  -d '{
    "scheduleId": "${activeScheduleForSnippet?.id || "sched-weekly-exec"}",
    "scheduleName": "${activeScheduleForSnippet?.name || "Weekly Executive Digest"}",
    "adapterId": "${activeScheduleForSnippet?.adapterId || "host-vendor-compliance"}",
    "templateId": "${activeScheduleForSnippet?.templateId || "executive_summary"}",
    "windowPreset": "${activeScheduleForSnippet?.windowPreset || "all_active"}",
    "formats": ["pdf_html", "xlsx", "email_html"],
    "deliveryChannel": "${activeScheduleForSnippet?.deliveryChannel || "email_html"}",
    "targetEndpoint": "${activeScheduleForSnippet?.targetEndpoint || "finance@company.com"}",
    "triggerSource": "cron_api"
  }'`;

  const ghActionsSnippet = `name: Automated Compliance Report
on:
  schedule:
    - cron: "${activeScheduleForSnippet?.cronExpression || "0 9 * * 1"}"
  workflow_dispatch:

jobs:
  dispatch-report:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Report Pipeline (Idempotent)
        run: |
          curl --fail-with-body -X POST "\${{ secrets.APP_URL }}/api/reports/run" \\
            -H "Content-Type: application/json" \\
            -H "Authorization: Bearer \${{ secrets.REPORT_CRON_SECRET }}" \\
            -H "Idempotency-Key: ${activeScheduleForSnippet?.id || "sched-weekly"}_$(date -u +%Y-%m-%d)" \\
            -d '{"scheduleId":"${activeScheduleForSnippet?.id || "sched-weekly-exec"}","adapterId":"${activeScheduleForSnippet?.adapterId || "host-vendor-compliance"}","templateId":"executive_summary","windowPreset":"all_active","deliveryChannel":"slack","triggerSource":"cron_api"}'`;

  const copySnippet = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSnippet(key);
      onNotify("Copied Snippet", `${label} copied to clipboard.`, "info");
      window.setTimeout(() => {
        setCopiedSnippet((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      onNotify("Copy Failed", "Could not access system clipboard.", "warning");
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Scheduled Jobs Registry */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Recurring Schedules &amp; Event Triggers
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              {schedules.filter((s) => s.enabled).length} active · {schedules.length} total configured jobs
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showCreateForm ? "Close Builder" : "New Schedule"}</span>
          </button>
        </div>

        {/* Inline Schedule Builder */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="p-5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#121318]/60 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Schedule Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Monday CFO Audit Summary"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400 dark:focus:border-zinc-600"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Data Source Adapter
                </label>
                <select
                  value={adapterId}
                  onChange={(e) => setAdapterId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
                >
                  {adapters.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Report Template &amp; Window
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value as ReportTemplateId)}
                    className="h-9 px-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
                  >
                    {REPORT_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={windowPreset}
                    onChange={(e) => setWindowPreset(e.target.value as SnapshotWindowPreset)}
                    className="h-9 px-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
                  >
                    {WINDOW_PRESETS.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Cron Expression + Presets */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Cron Expression (UTC)
                </label>
                <input
                  type="text"
                  value={cronExpression}
                  onChange={(e) => setCronExpression(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400"
                />
                <div className="flex flex-wrap gap-1.5">
                  {CRON_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setCronExpression(preset.expression)}
                      className={`px-2.5 py-1 rounded-full border text-[11px] transition-colors cursor-pointer ${
                        cronExpression.trim() === preset.expression
                          ? "border-slate-900 dark:border-zinc-200 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium"
                          : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="text-[11px] font-mono">
                  {cronCheck.valid ? (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Valid · {cronCheck.humanSummary}
                    </span>
                  ) : (
                    <span className="text-rose-600 dark:text-rose-400">{cronCheck.error}</span>
                  )}
                </div>
                {nextRuns.length > 0 && (
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 space-y-0.5 pt-1">
                    <div className="text-slate-600 dark:text-zinc-300 font-sans font-medium">
                      Next 3 scheduled runs:
                    </div>
                    {nextRuns.map((iso) => (
                      <div key={iso}>{formatUtcTimestamp(iso)}</div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                      Delivery Channel
                    </label>
                    <select
                      value={deliveryChannel}
                      onChange={(e) => {
                        const next = e.target.value as DeliveryChannel;
                        setDeliveryChannel(next);
                        const found = CHANNEL_OPTIONS.find((c) => c.id === next);
                        if (found) setTargetEndpoint(found.placeholder);
                      }}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
                    >
                      {CHANNEL_OPTIONS.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {ch.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                      Target Endpoint / Recipient
                    </label>
                    <input
                      type="text"
                      value={targetEndpoint}
                      onChange={(e) => setTargetEndpoint(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                    Rendered Output Artifacts
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {FORMAT_OPTIONS.map((fmt) => {
                      const active = selectedFormats.includes(fmt.id);
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => toggleFormat(fmt.id)}
                          className={`px-3 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? "border-slate-900 dark:border-zinc-200 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950"
                              : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400"
                          }`}
                        >
                          {fmt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <PluginTooltip
                content="Save recurring report schedule"
                disabledReason={
                  !cronCheck.valid
                    ? cronCheck.error || "Enter a valid 5-field cron expression"
                    : undefined
                }
                align="end"
              >
                <button
                  type="submit"
                  disabled={!cronCheck.valid}
                  className="px-4 py-1.5 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-medium text-white dark:text-zinc-950 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Save Schedule
                </button>
              </PluginTooltip>
            </div>
          </form>
        )}

        {/* Schedule Rows */}
        {schedules.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Clock className="w-6 h-6 mx-auto text-slate-400 dark:text-zinc-600" />
            <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">
              No report schedules configured
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Create a recurring cron job to automatically extract, render, and dispatch reports.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-zinc-800">
            {schedules.map((sched) => {
              const validation = validateCronExpression(sched.cronExpression);
              return (
                <div
                  key={sched.id}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 dark:hover:bg-zinc-900/40 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                        {sched.name}
                      </span>
                      <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          sched.enabled
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-400 dark:text-zinc-500"
                        }`}
                      >
                        {sched.enabled ? "Active" : "Paused"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                      <span className="font-mono text-slate-700 dark:text-zinc-300">
                        {sched.cronExpression}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{validation.humanSummary}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {sched.deliveryChannel.replace("_", " ")} → {sched.targetEndpoint}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400 dark:text-zinc-500">
                      <span>Next: {formatUtcTimestamp(sched.nextRunAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Last: {formatUtcTimestamp(sched.lastRunAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Formats: {sched.formats.join(", ")}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => onRunScheduleNow(sched)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-800 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3 h-3" />
                      <span>Run Now</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSchedule(sched.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer"
                    >
                      {sched.enabled ? (
                        <>
                          <Pause className="w-3 h-3" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>
                    <PluginHoldConfirmButton
                      onConfirm={() => onDeleteSchedule(sched.id)}
                      holdDurationMs={1200}
                      variant="ring"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      title="Delete schedule"
                      aria-label={`Delete ${sched.name}`}
                      className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. External Cron & Webhook API Trigger Snippets */}
      <section className="rounded-[20px] border border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#17181f] shadow-[0_20px_40px_-15px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_30px_rgba(0,0,0,0.45)] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
              <span>Headless Cron &amp; Event Webhook Endpoint</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Trigger this plugin from Unix cron, AWS EventBridge, Vercel Cron, or GitHub Actions. Supplying an{" "}
              <code className="font-mono text-slate-700 dark:text-zinc-300">Idempotency-Key</code>{" "}
              header guarantees retries never send duplicate reports.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* cURL Trigger */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                Webhook / cURL Trigger
              </span>
              <button
                type="button"
                onClick={() => copySnippet("curl", curlSnippet, "cURL trigger")}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
              >
                {copiedSnippet === "curl" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>Copy</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-[11px] font-mono text-slate-800 dark:text-zinc-200 overflow-x-auto">
              {curlSnippet}
            </pre>
          </div>

          {/* GitHub Actions Cron */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                GitHub Actions Scheduled Workflow
              </span>
              <button
                type="button"
                onClick={() => copySnippet("gha", ghActionsSnippet, "GitHub Actions YAML")}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
              >
                {copiedSnippet === "gha" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>Copy</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] text-[11px] font-mono text-slate-800 dark:text-zinc-200 overflow-x-auto">
              {ghActionsSnippet}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
