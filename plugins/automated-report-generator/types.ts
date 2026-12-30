export type ReportFormat =
  | "pdf_html"
  | "xlsx"
  | "csv"
  | "email_html"
  | "slack"
  | "teams";

export type ReportTemplateId = "executive_summary" | "exceptions_risk" | "full_register";

export type SnapshotWindowPreset =
  | "all_active"
  | "last_7_days"
  | "last_30_days"
  | "current_quarter";

export type DeliveryChannel =
  | "download_only"
  | "email_html"
  | "slack"
  | "teams"
  | "webhook";

export type RunTriggerSource = "manual" | "cron_api" | "webhook_event" | "dlq_replay";

export type PipelineRunStatus = "DELIVERED" | "DEDUPLICATED" | "FAILED";

export type ColumnDataType = "string" | "number" | "currency" | "percent" | "date" | "status";

export type KpiTone = "neutral" | "positive" | "warning" | "danger";

export interface ReportColumnDefinition<TRow extends Record<string, unknown> = Record<string, unknown>> {
  key: keyof TRow & string;
  label: string;
  type: ColumnDataType;
  align?: "left" | "right" | "center";
  width?: number;
  format?: (value: unknown, row: TRow) => string;
}

export interface ReportKpiDefinition<TRow extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  label: string;
  format: "number" | "currency" | "percent" | "text";
  targetLabel?: string;
  compute: (rows: TRow[]) => {
    rawValue: number;
    formattedValue: string;
    deltaLabel?: string;
    tone?: KpiTone;
  };
}

export interface ReportWindowBounds {
  preset: SnapshotWindowPreset;
  label: string;
  startIso: string | null;
  endIso: string;
}

export interface ReportBrandConfig {
  organizationName: string;
  reportSystemName?: string;
  contactEmail?: string;
  portalUrl?: string;
  logoLightSrc?: string;
  logoDarkSrc?: string;
}

export interface ReportDataAdapter<TRow extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  name: string;
  domainLabel: string;
  description: string;
  recordLabelPlural: string;
  dateField?: keyof TRow & string;
  groupByField: keyof TRow & string;
  groupByLabel: string;
  numericSummaryField?: keyof TRow & string;
  numericSummaryLabel?: string;
  exceptionPredicate?: (row: TRow) => boolean;
  columns: ReportColumnDefinition<TRow>[];
  kpis: ReportKpiDefinition<TRow>[];
  extract: (window: ReportWindowBounds) => TRow[];
}

export interface ComputedKpiMetric {
  id: string;
  label: string;
  format: "number" | "currency" | "percent" | "text";
  rawValue: number;
  formattedValue: string;
  deltaLabel?: string;
  targetLabel?: string;
  tone: KpiTone;
}

export interface GroupedBreakdownRow {
  groupKey: string;
  count: number;
  sharePercent: number;
  numericTotal: number;
  exceptionCount: number;
}

export interface ReportSnapshot<TRow extends Record<string, unknown> = Record<string, unknown>> {
  snapshotId: string;
  adapterId: string;
  adapterName: string;
  domainLabel: string;
  templateId: ReportTemplateId;
  templateLabel: string;
  organizationName: string;
  capturedAt: string;
  window: ReportWindowBounds;
  totalSourceRows: number;
  rowCount: number;
  exceptionCount: number;
  contentHash: string;
  columns: ReportColumnDefinition<TRow>[];
  kpis: ComputedKpiMetric[];
  groupByLabel: string;
  numericSummaryLabel?: string;
  groupedBreakdown: GroupedBreakdownRow[];
  rows: TRow[];
}

export interface ReportSchedule {
  id: string;
  name: string;
  adapterId: string;
  templateId: ReportTemplateId;
  windowPreset: SnapshotWindowPreset;
  cronExpression: string;
  timezone: string;
  formats: ReportFormat[];
  deliveryChannel: DeliveryChannel;
  targetEndpoint: string;
  recipients: string;
  enabled: boolean;
  createdAt: string;
  lastRunAt?: string;
  nextRunAt: string;
}

export interface PipelineStageTimings {
  extractMs: number;
  transformMs: number;
  renderMs: number;
  deliverMs: number;
  totalMs: number;
}

export interface DeliveryReceipt {
  channel: DeliveryChannel;
  target: string;
  mode: "live_http" | "sandbox_simulated" | "local_fallback" | "local_download";
  httpStatus: number;
  statusText: string;
  messageId?: string;
  payloadPreview: string;
  responseSummary: string;
}

export interface PipelineRunRecord {
  runId: string;
  idempotencyKey: string;
  scheduleId: string;
  scheduleName: string;
  adapterId: string;
  adapterName: string;
  templateId: ReportTemplateId;
  windowPreset: SnapshotWindowPreset;
  triggerSource: RunTriggerSource;
  status: PipelineRunStatus;
  executedAt: string;
  snapshotId: string;
  snapshotHash: string;
  rowCount: number;
  formats: ReportFormat[];
  deliveryChannel: DeliveryChannel;
  targetEndpoint: string;
  timings: PipelineStageTimings;
  receipt?: DeliveryReceipt;
  errorDetail?: string;
  deduplicatedFromRunId?: string;
}

export interface DeadLetterEntry {
  dlqId: string;
  runId: string;
  idempotencyKey: string;
  scheduleId: string;
  scheduleName: string;
  adapterId: string;
  adapterName: string;
  templateId: ReportTemplateId;
  windowPreset: SnapshotWindowPreset;
  formats: ReportFormat[];
  deliveryChannel: DeliveryChannel;
  targetEndpoint: string;
  recipients: string;
  snapshotId: string;
  snapshotHash: string;
  rowCount: number;
  failedAt: string;
  attemptCount: number;
  errorDetail: string;
  payloadSummary: string;
  status: "PENDING_RETRY" | "REPLAYED" | "DISMISSED";
  replayedAt?: string;
}

export interface ReportExecutionRequest {
  scheduleId: string;
  scheduleName: string;
  adapterId: string;
  templateId: ReportTemplateId;
  windowPreset: SnapshotWindowPreset;
  formats: ReportFormat[];
  deliveryChannel: DeliveryChannel;
  targetEndpoint?: string;
  recipients?: string;
  triggerSource: RunTriggerSource;
  idempotencyKey?: string;
  forceBypassIdempotency?: boolean;
  simulateFailure?: boolean;
  customRows?: Record<string, unknown>[];
  customAdapterName?: string;
  organizationName?: string;
}

export interface RenderedReportBundle {
  executiveHtml: string;
  csvContent: string;
  emailHtml: string;
  slackPayload: Record<string, unknown>;
  teamsPayload: Record<string, unknown>;
}
