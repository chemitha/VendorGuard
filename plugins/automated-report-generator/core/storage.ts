import {
  DeadLetterEntry,
  PipelineRunRecord,
  ReportSchedule,
} from "../types";
import { computeNextCronRuns } from "./cron";

export interface ReportPluginStorageState {
  schedules: ReportSchedule[];
  runs: PipelineRunRecord[];
  dlq: DeadLetterEntry[];
  idempotencyIndex: Record<string, string>; // idempotencyKey -> runId
}

const STORAGE_KEY = "automated_report_generator_state_v1";

export function createDefaultSchedules(primaryAdapterId: string): ReportSchedule[] {
  const now = new Date();
  return [
    {
      id: "sched-weekly-exec",
      name: "Weekly Executive Compliance Digest",
      adapterId: primaryAdapterId,
      templateId: "executive_summary",
      windowPreset: "all_active",
      cronExpression: "0 9 * * 1",
      timezone: "UTC",
      formats: ["pdf_html", "xlsx", "email_html"],
      deliveryChannel: "email_html",
      targetEndpoint: "finance-leadership@company.com",
      recipients: "finance-leadership@company.com, controller@company.com",
      enabled: true,
      createdAt: new Date(now.getTime() - 14 * 86400 * 1000).toISOString(),
      lastRunAt: new Date(now.getTime() - 3 * 86400 * 1000).toISOString(),
      nextRunAt: computeNextCronRuns("0 9 * * 1", 1, now)[0] || now.toISOString(),
    },
    {
      id: "sched-daily-exceptions",
      name: "Daily Risk & Payment Hold Alert",
      adapterId: primaryAdapterId,
      templateId: "exceptions_risk",
      windowPreset: "last_30_days",
      cronExpression: "0 8 * * *",
      timezone: "UTC",
      formats: ["slack", "csv"],
      deliveryChannel: "slack",
      targetEndpoint: "#ap-compliance-ops",
      recipients: "#ap-compliance-ops",
      enabled: true,
      createdAt: new Date(now.getTime() - 21 * 86400 * 1000).toISOString(),
      lastRunAt: new Date(now.getTime() - 12 * 3600 * 1000).toISOString(),
      nextRunAt: computeNextCronRuns("0 8 * * *", 1, now)[0] || now.toISOString(),
    },
    {
      id: "sched-month-end-archive",
      name: "Month-End Audit Register Export",
      adapterId: primaryAdapterId,
      templateId: "full_register",
      windowPreset: "current_quarter",
      cronExpression: "0 7 1 * *",
      timezone: "UTC",
      formats: ["xlsx", "pdf_html", "teams"],
      deliveryChannel: "teams",
      targetEndpoint: "Finance & Audit Teams Channel",
      recipients: "audit-committee@company.com",
      enabled: false,
      createdAt: new Date(now.getTime() - 30 * 86400 * 1000).toISOString(),
      nextRunAt: computeNextCronRuns("0 7 1 * *", 1, now)[0] || now.toISOString(),
    },
  ];
}

export function createInitialStorageState(primaryAdapterId: string): ReportPluginStorageState {
  return {
    schedules: createDefaultSchedules(primaryAdapterId),
    runs: [],
    dlq: [],
    idempotencyIndex: {},
  };
}

export function loadClientPluginState(primaryAdapterId: string): ReportPluginStorageState {
  if (typeof window === "undefined") {
    return createInitialStorageState(primaryAdapterId);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStorageState(primaryAdapterId);
    const parsed = JSON.parse(raw) as Partial<ReportPluginStorageState>;
    return {
      schedules:
        Array.isArray(parsed.schedules) && parsed.schedules.length > 0
          ? parsed.schedules
          : createDefaultSchedules(primaryAdapterId),
      runs: Array.isArray(parsed.runs) ? parsed.runs.slice(0, 50) : [],
      dlq: Array.isArray(parsed.dlq) ? parsed.dlq.slice(0, 30) : [],
      idempotencyIndex:
        parsed.idempotencyIndex && typeof parsed.idempotencyIndex === "object"
          ? parsed.idempotencyIndex
          : {},
    };
  } catch {
    return createInitialStorageState(primaryAdapterId);
  }
}

export function saveClientPluginState(state: ReportPluginStorageState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schedules: state.schedules,
        runs: state.runs.slice(0, 50),
        dlq: state.dlq.slice(0, 30),
        idempotencyIndex: state.idempotencyIndex,
      })
    );
  } catch {
    // Ignore storage quota errors cleanly
  }
}

// Server-side in-memory store for API cron & idempotency coordination (reset on cold restart; swap for Redis/Postgres in production)
const serverState: {
  runs: PipelineRunRecord[];
  dlq: DeadLetterEntry[];
  idempotencyIndex: Map<string, string>;
} = {
  runs: [],
  dlq: [],
  idempotencyIndex: new Map(),
};

export function getServerPipelineStore() {
  return serverState;
}
