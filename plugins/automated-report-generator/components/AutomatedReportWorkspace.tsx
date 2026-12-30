"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, animate, useMotionValue, useReducedMotion } from "motion/react";
import {
  FileBarChart2,
  Clock,
  Activity,
  Plug,
  Play,
  ArrowLeft,
  Sun,
  Moon,
  AlertTriangle,
  RefreshCw,
  MoreHorizontal,
  X,
} from "lucide-react";
import {
  DeadLetterEntry,
  DeliveryChannel,
  PipelineRunRecord,
  ReportBrandConfig,
  ReportDataAdapter,
  ReportExecutionRequest,
  ReportFormat,
  ReportSchedule,
  ReportTemplateId,
  SnapshotWindowPreset,
} from "../types";
import { buildReportSnapshot } from "../core/etl";
import { renderAllFormats } from "../core/renderers";
import { executeReportPipeline } from "../core/pipeline";
import { computeNextCronRuns } from "../core/cron";
import {
  createCustomJsonAdapter,
  saasRevenueSampleAdapter,
} from "../core/sampleAdapters";
import {
  ReportPluginStorageState,
  createInitialStorageState,
  loadClientPluginState,
  saveClientPluginState,
} from "../core/storage";
import { ReportStudioView } from "./ReportStudioView";
import { SchedulesView } from "./SchedulesView";
import { RunLogDlqView } from "./RunLogDlqView";
import { AdapterGuideView } from "./AdapterGuideView";
import {
  PluginActionButton,
  PluginActionStatus,
  PluginToastRecord,
  PluginToastStack,
  PluginTooltip,
  enqueuePluginToast,
} from "./PluginControls";

export type ReportWorkspaceSection = "studio" | "schedules" | "runs" | "adapter";

export interface AutomatedReportWorkspaceProps {
  hostAdapters: ReportDataAdapter<Record<string, unknown>>[];
  brand?: ReportBrandConfig;
  apiEndpoint?: string;
  backHref?: string;
  backLabel?: string;
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
}

const emptySubscribe = () => () => {};
const DEFAULT_ANCHOR_ISO = "2026-11-22T12:00:00.000Z";

function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AutomatedReportWorkspace({
  hostAdapters,
  brand = { organizationName: "Internal Operations" },
  apiEndpoint = "/api/reports/run",
  backHref,
  backLabel = "Dashboard",
  isDarkMode = false,
  onToggleTheme,
}: AutomatedReportWorkspaceProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const swipeX = useMotionValue(0);
  const swipeDismissingRef = useRef(false);
  const swipeSessionRef = useRef<{
    x: number;
    y: number;
    lockedAxis: "x" | "y" | null;
    blocked: boolean;
  } | null>(null);

  const handleReportTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!backHref || swipeDismissingRef.current) return;
      if (typeof window === "undefined" || window.innerWidth >= 1024) return;
      const touch = e.touches[0];
      if (!touch) return;
      const target = e.target as HTMLElement | null;
      const startedInLeftEdge = touch.clientX <= 44;
      const isBlocked = Boolean(
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [data-no-swipe-close="true"], .overflow-x-auto'
        )
      );
      swipeSessionRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        lockedAxis: null,
        blocked: isBlocked && !startedInLeftEdge,
      };
    },
    [backHref]
  );

  const handleReportTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const session = swipeSessionRef.current;
      if (!session || session.blocked || swipeDismissingRef.current || !backHref) return;
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - session.x;
      const dy = touch.clientY - session.y;
      if (!session.lockedAxis) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          session.lockedAxis = "x";
        } else {
          session.lockedAxis = "y";
          session.blocked = true;
          return;
        }
      }
      if (session.lockedAxis === "x") {
        swipeX.set(Math.max(0, dx));
      }
    },
    [backHref, swipeX]
  );

  const handleReportTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const session = swipeSessionRef.current;
      swipeSessionRef.current = null;
      if (!session || session.lockedAxis !== "x" || swipeDismissingRef.current || !backHref) return;
      const endTouch = e.changedTouches[0];
      const finalDx = endTouch ? Math.max(0, endTouch.clientX - session.x) : swipeX.get();
      if (finalDx >= 96 || swipeX.get() >= 96) {
        swipeDismissingRef.current = true;
        if (shouldReduceMotion) {
          router.push(backHref);
          return;
        }
        const exitW = typeof window !== "undefined" ? window.innerWidth : 420;
        void animate(swipeX, exitW, {
          duration: 0.2,
          ease: [0.32, 0.72, 0, 1],
        }).then(() => {
          router.push(backHref);
        });
      } else {
        void animate(swipeX, 0, {
          type: "spring",
          stiffness: 420,
          damping: 36,
        });
      }
    },
    [backHref, router, shouldReduceMotion, swipeX]
  );

  const handleReportTouchCancel = useCallback(() => {
    swipeSessionRef.current = null;
    if (!swipeDismissingRef.current) {
      void animate(swipeX, 0, { type: "spring", stiffness: 420, damping: 36 });
    }
  }, [swipeX]);

  const primaryAdapterId = hostAdapters[0]?.id || saasRevenueSampleAdapter.id;

  const [activeSection, setActiveSection] = useState<ReportWorkspaceSection>("studio");
  const [customDataset, setCustomDataset] = useState<{
    name: string;
    rows: Record<string, unknown>[];
  } | null>(null);

  const allAdapters = useMemo(() => {
    const list: ReportDataAdapter<Record<string, unknown>>[] = [
      ...hostAdapters,
      saasRevenueSampleAdapter as unknown as ReportDataAdapter<Record<string, unknown>>,
    ];
    if (customDataset) {
      list.push(createCustomJsonAdapter(customDataset.name, customDataset.rows));
    }
    return list;
  }, [hostAdapters, customDataset]);

  const [activeAdapterId, setActiveAdapterId] = useState<string>(primaryAdapterId);
  const [templateId, setTemplateId] = useState<ReportTemplateId>("executive_summary");
  const [windowPreset, setWindowPreset] = useState<SnapshotWindowPreset>("all_active");
  const [snapshotAnchorIso, setSnapshotAnchorIso] = useState<string>(DEFAULT_ANCHOR_ISO);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runActionStatus, setRunActionStatus] = useState<PluginActionStatus>("idle");
  const [isExportingXlsx, setIsExportingXlsx] = useState(false);
  const [xlsxActionStatus, setXlsxActionStatus] = useState<PluginActionStatus>("idle");
  const [toasts, setToasts] = useState<PluginToastRecord[]>([]);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  // Hydration-safe persisted plugin state (reads localStorage lazily; renders SSR-matching fallback until mounted)
  const [persistedState, setPersistedState] = useState<ReportPluginStorageState>(() =>
    loadClientPluginState(primaryAdapterId)
  );
  const ssrFallbackState = useMemo(
    () => createInitialStorageState(primaryAdapterId),
    [primaryAdapterId]
  );
  const activeState = isClient ? persistedState : ssrFallbackState;

  useEffect(() => {
    if (!isClient) return;
    saveClientPluginState(persistedState);
  }, [isClient, persistedState]);

  useEffect(() => {
    if (!isClient) return;
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [isClient, activeSection]);

  const notify = useCallback(
    (
      title: string,
      message: string,
      tone: "success" | "warning" | "error" | "info" = "info"
    ) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => enqueuePluginToast(prev, { id, title, message, tone }, 3));
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const activeAdapter = useMemo(
    () => allAdapters.find((a) => a.id === activeAdapterId) || allAdapters[0],
    [allAdapters, activeAdapterId]
  );

  // Live frozen snapshot + multi-format bundle for Studio preview
  const { snapshot, bundle } = useMemo(() => {
    const { snapshot: snap } = buildReportSnapshot(activeAdapter, {
      templateId,
      windowPreset,
      brand,
      anchorDate: new Date(snapshotAnchorIso),
    });
    const { bundle: rendered } = renderAllFormats(snap, "#operations-reports");
    return { snapshot: snap, bundle: rendered };
  }, [activeAdapter, templateId, windowPreset, brand, snapshotAnchorIso]);

  const pendingDlqCount = useMemo(
    () => activeState.dlq.filter((d) => d.status === "PENDING_RETRY").length,
    [activeState.dlq]
  );

  // Core full-stack pipeline execution with automatic client-side local fallback
  const executeJob = useCallback(
    async (
      reqParams: {
        scheduleId: string;
        scheduleName: string;
        adapterId: string;
        templateId: ReportTemplateId;
        windowPreset: SnapshotWindowPreset;
        formats: ReportFormat[];
        deliveryChannel: DeliveryChannel;
        targetEndpoint?: string;
        recipients?: string;
        triggerSource: ReportExecutionRequest["triggerSource"];
        idempotencyKey?: string;
        forceBypassIdempotency?: boolean;
        overrideSimulateFailure?: boolean;
      },
      onAfterRun?: (run: PipelineRunRecord) => void
    ) => {
      setIsRunning(true);
      const runSimFail =
        reqParams.overrideSimulateFailure !== undefined
          ? reqParams.overrideSimulateFailure
          : simulateFailure;

      const targetAdapter =
        allAdapters.find((a) => a.id === reqParams.adapterId) || activeAdapter;

      const payload: ReportExecutionRequest = {
        scheduleId: reqParams.scheduleId,
        scheduleName: reqParams.scheduleName,
        adapterId: targetAdapter.id,
        templateId: reqParams.templateId,
        windowPreset: reqParams.windowPreset,
        formats: reqParams.formats,
        deliveryChannel: reqParams.deliveryChannel,
        targetEndpoint: reqParams.targetEndpoint,
        recipients: reqParams.recipients,
        triggerSource: reqParams.triggerSource,
        idempotencyKey: reqParams.idempotencyKey,
        forceBypassIdempotency: reqParams.forceBypassIdempotency,
        simulateFailure: runSimFail,
        organizationName: brand.organizationName,
        ...(targetAdapter.id === "custom-json-dataset" && customDataset
          ? {
              customRows: customDataset.rows,
              customAdapterName: customDataset.name,
            }
          : {}),
      };

      let runRecord: PipelineRunRecord | null = null;
      let dlqEntry: DeadLetterEntry | null = null;
      let usedFallback = false;

      // Also check client-side idempotency store before calling API when key is explicitly supplied and not bypassed
      const existingClientRunId =
        !payload.forceBypassIdempotency && payload.idempotencyKey
          ? persistedState.idempotencyIndex[payload.idempotencyKey]
          : undefined;

      try {
        if (existingClientRunId) {
          // Run deterministic local deduplication so even across server cold restarts duplicate keys stay guarded
          const localRes = await executeReportPipeline(targetAdapter, payload, {
            brand,
            existingIdempotencyLookup: (k) => persistedState.idempotencyIndex[k],
            allowLiveHttpFetch: false,
            executionMode: "server_api",
          });
          runRecord = localRes.run;
          dlqEntry = localRes.dlqEntry || null;
        } else {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
          };
          if (payload.idempotencyKey) {
            headers["Idempotency-Key"] = payload.idempotencyKey;
          }

          const res = await fetch(apiEndpoint, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
          });

          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data = (await res.json()) as {
            run?: PipelineRunRecord;
            dlqEntry?: DeadLetterEntry | null;
          };
          if (!data.run) {
            throw new Error("Missing run payload from API");
          }
          runRecord = data.run;
          dlqEntry = data.dlqEntry || null;
        }
      } catch {
        // Automatic offline/local fallback so the plugin remains operational without a server
        usedFallback = true;
        const localRes = await executeReportPipeline(targetAdapter, payload, {
          brand,
          existingIdempotencyLookup: (k) => persistedState.idempotencyIndex[k],
          allowLiveHttpFetch: false,
          executionMode: "local_fallback",
        });
        runRecord = localRes.run;
        dlqEntry = localRes.dlqEntry || null;
      }

      if (runRecord) {
        const finalRun = runRecord;
        const finalDlq = dlqEntry;
        setSnapshotAnchorIso(finalRun.executedAt);

        setPersistedState((prev) => {
          const nextIndex = { ...prev.idempotencyIndex };
          if (finalRun.status === "DELIVERED") {
            nextIndex[finalRun.idempotencyKey] = finalRun.runId;
          }
          const nextSchedules = prev.schedules.map((s) =>
            s.id === finalRun.scheduleId
              ? {
                  ...s,
                  lastRunAt: finalRun.executedAt,
                  nextRunAt:
                    computeNextCronRuns(s.cronExpression, 1, new Date(finalRun.executedAt))[0] ||
                    s.nextRunAt,
                }
              : s
          );
          return {
            schedules: nextSchedules,
            runs: [finalRun, ...prev.runs.slice(0, 49)],
            dlq: finalDlq ? [finalDlq, ...prev.dlq.slice(0, 29)] : prev.dlq,
            idempotencyIndex: nextIndex,
          };
        });

        onAfterRun?.(finalRun);

        if (finalRun.status === "DELIVERED") {
          notify(
            usedFallback ? "Report Delivered (Local Fallback)" : "Report Pipeline Executed",
            `Snapshot ${finalRun.snapshotHash} rendered & dispatched in ${finalRun.timings.totalMs}ms.`,
            "success"
          );
        } else if (finalRun.status === "DEDUPLICATED") {
          notify(
            "Duplicate Dispatch Prevented",
            `Idempotency key ${finalRun.idempotencyKey} matched ${finalRun.deduplicatedFromRunId}.`,
            "warning"
          );
        } else {
          notify(
            "Delivery Failed — Routed to DLQ",
            finalRun.errorDetail || "Payload preserved in Dead-Letter Queue for safe replay.",
            "error"
          );
        }
      }

      setIsRunning(false);
    },
    [
      simulateFailure,
      allAdapters,
      activeAdapter,
      brand,
      customDataset,
      persistedState.idempotencyIndex,
      apiEndpoint,
      notify,
    ]
  );

  const handleRunManualStudio = useCallback(async () => {
    setRunActionStatus("loading");
    let finalStatus: PluginActionStatus = "success";
    await executeJob(
      {
        scheduleId: "manual-studio",
        scheduleName: `${activeAdapter.name} (${templateId.replace("_", " ")})`,
        adapterId: activeAdapter.id,
        templateId,
        windowPreset,
        formats: ["pdf_html", "xlsx", "csv", "email_html", "slack", "teams"],
        deliveryChannel: "email_html",
        targetEndpoint: "stakeholders@company.com",
        triggerSource: "manual",
        forceBypassIdempotency: false,
      },
      (run) => {
        if (run.status === "FAILED") {
          finalStatus = "error";
        }
      }
    );
    setRunActionStatus(finalStatus);
    window.setTimeout(() => {
      setRunActionStatus((curr) => (curr === "loading" ? curr : "idle"));
    }, 1500);
  }, [executeJob, activeAdapter, templateId, windowPreset]);

  const handleRunScheduleNow = useCallback(
    (sched: ReportSchedule) => {
      void executeJob({
        scheduleId: sched.id,
        scheduleName: sched.name,
        adapterId: sched.adapterId,
        templateId: sched.templateId,
        windowPreset: sched.windowPreset,
        formats: sched.formats,
        deliveryChannel: sched.deliveryChannel,
        targetEndpoint: sched.targetEndpoint,
        recipients: sched.recipients,
        triggerSource: "manual",
        forceBypassIdempotency: false,
      });
    },
    [executeJob]
  );

  const handleTestDuplicateRetry = useCallback(
    (run: PipelineRunRecord) => {
      void executeJob({
        scheduleId: run.scheduleId,
        scheduleName: `${run.scheduleName} (Retry Check)`,
        adapterId: run.adapterId,
        templateId: run.templateId,
        windowPreset: run.windowPreset,
        formats: run.formats,
        deliveryChannel: run.deliveryChannel,
        targetEndpoint: run.targetEndpoint,
        triggerSource: "webhook_event",
        idempotencyKey: run.idempotencyKey,
        forceBypassIdempotency: false,
        overrideSimulateFailure: false,
      });
    },
    [executeJob]
  );

  const handleReplayDlq = useCallback(
    (entry: DeadLetterEntry) => {
      void executeJob(
        {
          scheduleId: entry.scheduleId,
          scheduleName: `${entry.scheduleName} (DLQ Replay)`,
          adapterId: entry.adapterId,
          templateId: entry.templateId,
          windowPreset: entry.windowPreset,
          formats: entry.formats,
          deliveryChannel: entry.deliveryChannel,
          targetEndpoint: entry.targetEndpoint,
          recipients: entry.recipients,
          triggerSource: "dlq_replay",
          idempotencyKey: entry.idempotencyKey,
          forceBypassIdempotency: true,
          overrideSimulateFailure: false,
        },
        (replayRun) => {
          if (replayRun.status === "DELIVERED") {
            setPersistedState((prev) => ({
              ...prev,
              dlq: prev.dlq.map((item) =>
                item.dlqId === entry.dlqId
                  ? { ...item, status: "REPLAYED", attemptCount: item.attemptCount + 1 }
                  : item
              ),
            }));
          }
        }
      );
    },
    [executeJob]
  );

  const handleDismissDlq = useCallback((dlqId: string) => {
    setPersistedState((prev) => ({
      ...prev,
      dlq: prev.dlq.filter((item) => item.dlqId !== dlqId),
    }));
  }, []);

  const handleClearHistory = useCallback(() => {
    setPersistedState((prev) => ({
      ...prev,
      runs: [],
      idempotencyIndex: {},
    }));
    notify("Run Log Cleared", "Execution log and local idempotency cache reset.", "info");
  }, [notify]);

  const handleCreateSchedule = useCallback((sched: ReportSchedule) => {
    setPersistedState((prev) => ({
      ...prev,
      schedules: [sched, ...prev.schedules],
    }));
  }, []);

  const handleToggleSchedule = useCallback((id: string) => {
    setPersistedState((prev) => ({
      ...prev,
      schedules: prev.schedules.map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s
      ),
    }));
  }, []);

  const handleDeleteSchedule = useCallback(
    (id: string) => {
      setPersistedState((prev) => ({
        ...prev,
        schedules: prev.schedules.filter((s) => s.id !== id),
      }));
      notify("Schedule Removed", "Recurring report job deleted.", "info");
    },
    [notify]
  );

  // Artifact Downloads
  const fileSlug = `${snapshot.adapterId}_${snapshot.templateId}_${snapshot.capturedAt.slice(0, 10)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    "_"
  );

  const handleDownloadCsv = useCallback(() => {
    const blob = new Blob([bundle.csvContent], { type: "text/csv;charset=utf-8" });
    triggerBrowserBlobDownload(blob, `${fileSlug}.csv`);
    notify("CSV Exported", `Downloaded ${fileSlug}.csv (${snapshot.rowCount} rows).`, "success");
  }, [bundle.csvContent, fileSlug, snapshot.rowCount, notify]);

  const handleDownloadHtml = useCallback(() => {
    const blob = new Blob([bundle.executiveHtml], { type: "text/html;charset=utf-8" });
    triggerBrowserBlobDownload(blob, `${fileSlug}.html`);
    notify("HTML Report Exported", `Downloaded standalone ${fileSlug}.html.`, "success");
  }, [bundle.executiveHtml, fileSlug, notify]);

  const handleDownloadXlsx = useCallback(async () => {
    setIsExportingXlsx(true);
    setXlsxActionStatus("loading");
    let finalStatus: PluginActionStatus = "success";
    try {
      const res = await fetch(apiEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "download_xlsx",
          adapterId: activeAdapter.id,
          templateId,
          windowPreset,
          organizationName: brand.organizationName,
          ...(activeAdapter.id === "custom-json-dataset" && customDataset
            ? {
                customRows: customDataset.rows,
                customAdapterName: customDataset.name,
              }
            : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      triggerBrowserBlobDownload(blob, `${fileSlug}.xlsx`);
      notify(
        "Styled Excel Workbook Ready",
        `Downloaded 3-sheet ${fileSlug}.xlsx with live SUM formulas.`,
        "success"
      );
    } catch {
      finalStatus = "error";
      handleDownloadCsv();
      notify(
        "Fallback CSV Exported",
        "Server XLSX builder was unreachable; downloaded CSV instead.",
        "warning"
      );
    } finally {
      setIsExportingXlsx(false);
      setXlsxActionStatus(finalStatus);
      window.setTimeout(() => {
        setXlsxActionStatus((curr) => (curr === "loading" ? curr : "idle"));
      }, 1600);
    }
  }, [
    apiEndpoint,
    activeAdapter.id,
    templateId,
    windowPreset,
    brand.organizationName,
    customDataset,
    fileSlug,
    notify,
    handleDownloadCsv,
  ]);

  const handleLoadCustomDataset = useCallback(
    (name: string, rows: Record<string, unknown>[]) => {
      setCustomDataset({ name, rows });
      setActiveAdapterId("custom-json-dataset");
      setSnapshotAnchorIso(new Date().toISOString());
      setActiveSection("studio");
      notify(
        "Custom Adapter Mounted",
        `Inferred schema for "${name}" (${rows.length} rows) and opened Report Studio.`,
        "success"
      );
    },
    [notify]
  );

  const navItems: {
    id: ReportWorkspaceSection;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    meta?: string;
    hasAlert?: boolean;
  }[] = [
    { id: "studio", label: "Report Studio", shortLabel: "Studio", icon: FileBarChart2 },
    {
      id: "schedules",
      label: "Schedules & Triggers",
      shortLabel: "Schedules",
      icon: Clock,
      meta: String(activeState.schedules.filter((s) => s.enabled).length),
    },
    {
      id: "runs",
      label: "Run Log & DLQ",
      shortLabel: "Runs",
      icon: Activity,
      meta: pendingDlqCount > 0 ? `${pendingDlqCount} DLQ` : String(activeState.runs.length),
      hasAlert: pendingDlqCount > 0,
    },
    { id: "adapter", label: "Adapter & Template", shortLabel: "Adapter", icon: Plug },
  ];

  return (
    <motion.div
      style={{ x: swipeX }}
      onTouchStart={handleReportTouchStart}
      onTouchMove={handleReportTouchMove}
      onTouchEnd={handleReportTouchEnd}
      onTouchCancel={handleReportTouchCancel}
      className="min-h-screen bg-[#F8FAFC] dark:bg-[#111216] text-slate-900 dark:text-zinc-100 flex flex-col transition-colors"
    >
      {/* Contextual Top Navigation Bar (aligned with Taldra Dashboard Header) */}
      <header className="sticky top-0 z-40 h-14 sm:h-16 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111216] sm:bg-white/90 sm:dark:bg-[#111216]/90 backdrop-blur-md transition-colors">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Back Pill + Brand Title */}
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            {backHref && (
              <PluginTooltip content={`Back to ${backLabel}`} side="bottom" align="start">
                <Link
                  href={backHref}
                  aria-label={`Back to ${backLabel}`}
                  className="inline-flex items-center justify-center gap-1.5 h-9 w-9 sm:w-auto sm:px-3 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 shadow-2xs"
                >
                  <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{backLabel}</span>
                </Link>
              </PluginTooltip>
            )}
            {brand?.logoLightSrc && brand?.logoDarkSrc ? (
              <div className="hidden sm:flex items-center shrink-0">
                <img
                  src={brand.logoLightSrc}
                  alt={brand.organizationName || "Logo"}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain shrink-0 dark:hidden select-none"
                />
                <img
                  src={brand.logoDarkSrc}
                  alt={brand.organizationName || "Logo"}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain shrink-0 hidden dark:block select-none"
                />
              </div>
            ) : (
              <div className="hidden sm:flex w-9 h-9 rounded-full bg-slate-900 text-white dark:bg-white dark:text-black items-center justify-center shrink-0 shadow-sm transition-colors">
                <FileBarChart2 className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-semibold text-sm text-slate-900 dark:text-zinc-100 tracking-tight leading-none truncate">
                <span className="sm:hidden">Reports</span>
                <span className="hidden sm:inline">Automated Reports</span>
              </h1>
              <p className="hidden sm:block text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-1 truncate">
                {brand?.organizationName ? `${brand.organizationName} · ` : ""}Scheduled Exports &amp; Pipeline Studio
              </p>
            </div>
          </div>

          {/* Right: Desktop Full Toolbar | Mobile Compact Run + Overflow Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PluginTooltip
              content="Simulate HTTP 503 failure to test DLQ capture and replay"
              side="bottom"
              className="hidden sm:inline-flex"
            >
              <button
                type="button"
                onClick={() => setSimulateFailure((v) => !v)}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer shadow-2xs ${
                  simulateFailure
                    ? "border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                    : "border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">
                  {simulateFailure ? "Failure Mode: On" : "Simulate Failure"}
                </span>
              </button>
            </PluginTooltip>

            <PluginTooltip
              content="Freeze a fresh point-in-time snapshot"
              side="bottom"
              className="hidden sm:inline-flex"
            >
              <button
                type="button"
                onClick={() => {
                  setSnapshotAnchorIso(new Date().toISOString());
                  notify("Snapshot Refreshed", "Captured fresh point-in-time dataset snapshot.", "info");
                }}
                aria-label="Refresh Snapshot"
                className="flex h-9 w-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white items-center justify-center transition-colors cursor-pointer shadow-2xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </PluginTooltip>

            {onToggleTheme && (
              <PluginTooltip
                content={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
                side="bottom"
                className="hidden sm:inline-flex"
              >
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle theme"
                  className="flex h-9 w-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white items-center justify-center transition-colors cursor-pointer shadow-2xs"
                >
                  {isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                </button>
              </PluginTooltip>
            )}

            {/* Mobile compact Run button (wrapped to avoid PluginActionButton inline-flex override) */}
            <div className="sm:hidden shrink-0">
              <PluginActionButton
                onClick={handleRunManualStudio}
                status={isRunning ? "loading" : runActionStatus}
                disabled={isRunning}
                icon={<Play className="w-3.5 h-3.5 shrink-0" />}
                label="Run"
                loadingLabel="Running"
                successLabel="Ready"
                errorLabel="Failed"
                className="h-9 px-3.5 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-semibold text-white dark:text-zinc-950 transition-all shadow-sm"
              />
            </div>

            {/* Desktop full Run button (wrapped to avoid PluginActionButton inline-flex override) */}
            <div className="hidden sm:block shrink-0">
              <PluginActionButton
                onClick={handleRunManualStudio}
                status={isRunning ? "loading" : runActionStatus}
                disabled={isRunning}
                icon={<Play className="w-3.5 h-3.5 shrink-0" />}
                label="Run Report Now"
                loadingLabel="Running Pipeline..."
                successLabel="Report Ready"
                errorLabel="Delivery Failed"
                className="h-9 px-4 rounded-full bg-slate-900 hover:bg-black dark:bg-zinc-100 dark:hover:bg-white text-xs font-semibold text-white dark:text-zinc-950 transition-all shadow-sm"
              />
            </div>

            {/* Mobile Overflow Actions Trigger */}
            <PluginTooltip
              content="More report controls"
              side="bottom"
              align="end"
              className="inline-flex sm:hidden"
            >
              <button
                type="button"
                onClick={() => setShowMobileMenu(true)}
                aria-label="More report actions"
                className="flex h-9 w-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 items-center justify-center transition-colors cursor-pointer shadow-2xs relative shrink-0"
              >
                <MoreHorizontal className="w-4 h-4" />
                {simulateFailure && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500" />
                )}
              </button>
            </PluginTooltip>
          </div>
        </div>
      </header>

      {/* Main Split Shell: Flush Sticky Left Navigation Rail (Desktop) + Content Viewport */}
      <div className="max-w-7xl w-full mx-auto flex-1 flex flex-col lg:flex-row">
        {/* Desktop-only Sticky Left Navigation Rail (flush with page canvas & header) */}
        <aside className="hidden lg:block lg:sticky lg:top-16 lg:self-start lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:w-60 shrink-0 pl-6 pr-2 pt-7 pb-8">
          <div className="px-3 mb-2 text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            Workspace
          </div>
          <nav
            className="flex flex-col gap-1.5"
            aria-label="Report generator sections"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                      : "text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-zinc-100"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.meta !== undefined && (
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        active
                          ? "text-slate-300 dark:text-zinc-600"
                          : item.hasAlert
                          ? "text-rose-600 dark:text-rose-400 font-semibold"
                          : "text-slate-400 dark:text-zinc-500"
                      }`}
                    >
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Decoupled Engine Summary (Desktop Only) */}
          <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-zinc-800/80 px-3 space-y-2.5 text-xs text-slate-500 dark:text-zinc-400">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Pipeline Overview
            </div>
            <div className="space-y-2 font-mono tabular-nums text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="font-sans">Active Adapter</span>
                <span className="text-slate-800 dark:text-zinc-200 truncate max-w-[100px]" title={activeAdapter.id}>
                  {activeAdapter.id}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans">Snapshot Rows</span>
                <span className="text-slate-800 dark:text-zinc-200">{snapshot.rowCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans">Runs Logged</span>
                <span className="text-slate-800 dark:text-zinc-200">
                  {activeState.runs.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans">Pending DLQ</span>
                <span
                  className={
                    pendingDlqCount > 0
                      ? "text-rose-600 dark:text-rose-400 font-semibold"
                      : "text-emerald-600 dark:text-emerald-400"
                  }
                >
                  {pendingDlqCount}
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Active Section Viewport (extra bottom clearance for fixed mobile bottom nav) */}
        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-7 pb-24 lg:pb-8">
          {activeSection === "studio" && (
            <ReportStudioView
              adapters={allAdapters}
              activeAdapterId={activeAdapter.id}
              onAdapterChange={(id) => {
                setActiveAdapterId(id);
                setSnapshotAnchorIso(new Date().toISOString());
              }}
              templateId={templateId}
              onTemplateChange={(tpl) => {
                setTemplateId(tpl);
                setSnapshotAnchorIso(new Date().toISOString());
              }}
              windowPreset={windowPreset}
              onWindowChange={(win) => {
                setWindowPreset(win);
                setSnapshotAnchorIso(new Date().toISOString());
              }}
              snapshot={snapshot}
              bundle={bundle}
              isExportingXlsx={isExportingXlsx}
              xlsxActionStatus={xlsxActionStatus}
              onDownloadXlsx={handleDownloadXlsx}
              onDownloadCsv={handleDownloadCsv}
              onDownloadHtml={handleDownloadHtml}
              onNotify={notify}
            />
          )}

          {activeSection === "schedules" && (
            <SchedulesView
              schedules={activeState.schedules}
              adapters={allAdapters}
              isRunning={isRunning}
              onCreateSchedule={handleCreateSchedule}
              onToggleSchedule={handleToggleSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onRunScheduleNow={handleRunScheduleNow}
              onNotify={notify}
            />
          )}

          {activeSection === "runs" && (
            <RunLogDlqView
              runs={activeState.runs}
              dlq={activeState.dlq}
              isRunning={isRunning}
              onTestDuplicateRetry={handleTestDuplicateRetry}
              onReplayDlq={handleReplayDlq}
              onDismissDlq={handleDismissDlq}
              onClearHistory={handleClearHistory}
              onRunFirstReport={handleRunManualStudio}
              isDarkMode={isDarkMode}
            />
          )}

          {activeSection === "adapter" && (
            <AdapterGuideView
              activeAdapter={activeAdapter}
              adapters={allAdapters}
              onSelectAdapter={(id) => {
                setActiveAdapterId(id);
                setSnapshotAnchorIso(new Date().toISOString());
              }}
              onLoadCustomDataset={handleLoadCustomDataset}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Fixed Bottom Navigation Bar (Mobile & Tablet) */}
      <nav
        aria-label="Report generator sections"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#131419]/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.12)] dark:shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.65)]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-lg mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                    : "text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-zinc-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="leading-none">{item.shortLabel}</span>
                {item.meta !== undefined && (
                  <span
                    className={`absolute top-1 right-2 font-mono tabular-nums text-[9px] font-bold leading-none ${
                      active
                        ? "text-slate-300 dark:text-zinc-600"
                        : item.hasAlert
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-slate-400 dark:text-zinc-500"
                    }`}
                  >
                    {item.hasAlert ? pendingDlqCount : item.meta}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Self-Contained Mobile Overflow Drawer (Zero Host Component Imports) */}
      {showMobileMenu && (
        <div className="sm:hidden fixed inset-0 z-50 flex flex-col justify-end" data-no-swipe-close="true">
          <button
            type="button"
            aria-label="Close actions menu"
            onClick={() => setShowMobileMenu(false)}
            className="fixed inset-0 bg-slate-950/40 dark:bg-black/60 backdrop-blur-[1px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Report actions"
            className="relative z-10 rounded-t-3xl border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#17181f] p-4 pb-6 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between px-1">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Report Controls
                </h2>
                <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                  {activeAdapter.id} · {snapshot.rowCount} rows
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileMenu(false)}
                aria-label="Close menu"
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-500 dark:text-zinc-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setSimulateFailure((v) => !v);
                  setShowMobileMenu(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-xs font-medium transition-colors ${
                  simulateFailure
                    ? "border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"
                    : "border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 text-slate-700 dark:text-zinc-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Simulate Failure (HTTP 503)</span>
                </span>
                <span className="font-mono text-[10px] uppercase">
                  {simulateFailure ? "On" : "Off"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSnapshotAnchorIso(new Date().toISOString());
                  notify("Snapshot Refreshed", "Captured fresh point-in-time dataset snapshot.", "info");
                  setShowMobileMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 text-xs font-medium text-slate-700 dark:text-zinc-200"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Refresh Dataset Snapshot</span>
              </button>

              {onToggleTheme && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleTheme();
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 text-xs font-medium text-slate-700 dark:text-zinc-200"
                >
                  <span className="flex items-center gap-2.5">
                    {isDarkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
                    <span>Appearance</span>
                  </span>
                  <span className="font-mono text-[10px] uppercase text-slate-500 dark:text-zinc-400">
                    {isDarkMode ? "Dark" : "Light"}
                  </span>
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200/80 dark:border-zinc-800/80 grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
              <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/70 dark:border-zinc-800/70">
                <div className="text-[10px] font-sans text-slate-500 dark:text-zinc-400">Runs Logged</div>
                <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">{activeState.runs.length}</div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/70 dark:border-zinc-800/70">
                <div className="text-[10px] font-sans text-slate-500 dark:text-zinc-400">Pending DLQ</div>
                <div className={`font-semibold mt-0.5 ${pendingDlqCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                  {pendingDlqCount}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Internal Self-Contained Toast Notifications */}
      <PluginToastStack toasts={toasts} onDismiss={dismissToast} />
    </motion.div>
  );
}
