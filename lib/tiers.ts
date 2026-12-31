/**
 * Taldra tier & deployment mode configuration (mock display schema).
 * Prepared for future license gating without enforcing any runtime locks yet.
 */

export type AppMode =
  | "demo" // Loom / internal walkthrough
  | "trial" // 14-day chemitha/app/[uid] sandbox
  | "base-lite" // $1.5k off-menu exception ("base · lite")
  | "base" // $4.5k core deployment
  | "pro" // $8.5k custom integration
  | "enterprise"; // $10k full deployment

export type PlanTierId = "base-lite" | "base" | "pro" | "enterprise";

export type FeatureReadiness = "live" | "partial" | "planned";

export type CellAccessState = "included" | "limited" | "locked" | "demo";

export interface CellAccess {
  state: CellAccessState;
  note?: string;
}

export interface TierPlanMeta {
  id: PlanTierId;
  name: string;
  priceLabel: string;
  subtitle: string;
  badge?: string;
  description: string;
  recommended?: boolean;
}

export interface AppModeMeta {
  id: AppMode;
  label: string;
  mapsToTier: PlanTierId;
  description: string;
}

export interface TierFeatureRow {
  id: string;
  group: string;
  feature: string;
  surface: string;
  readiness: FeatureReadiness;
  readinessNote: string;
  access: Record<PlanTierId, CellAccess>;
}

export const APP_MODES: AppModeMeta[] = [
  {
    id: "demo",
    label: "demo",
    mapsToTier: "enterprise",
    description: "Internal walkthrough and sales demo sandbox (full surface visible).",
  },
  {
    id: "trial",
    label: "trial",
    mapsToTier: "pro",
    description: "14-day guided evaluation sandbox before client deployment.",
  },
  {
    id: "base-lite",
    label: "base · lite",
    mapsToTier: "base-lite",
    description: "Off-menu pilot variant for streamlined evaluations.",
  },
  {
    id: "base",
    label: "base",
    mapsToTier: "base",
    description: "Core standalone compliance ledger deployment.",
  },
  {
    id: "pro",
    label: "pro",
    mapsToTier: "pro",
    description: "Custom integrations with configured alert and intake channels.",
  },
  {
    id: "enterprise",
    label: "enterprise",
    mapsToTier: "enterprise",
    description: "Full deployment with automated reporting, rules, and governance.",
  },
];

export const PLAN_TIERS: TierPlanMeta[] = [
  {
    id: "base-lite",
    name: "base · lite",
    priceLabel: "$1,500",
    subtitle: "Off-menu pilot",
    description: "Focused starter variant of base for quick team adoption.",
  },
  {
    id: "base",
    name: "base",
    priceLabel: "$4,500",
    subtitle: "Core deployment",
    description: "Full day-to-day vendor ledger, OCR ingestion, and notice drafting.",
  },
  {
    id: "pro",
    name: "pro",
    priceLabel: "$8,500",
    subtitle: "Custom integration",
    badge: "Integrations",
    description: "Adds webhook alerts, inbound mail routing, and ERP migration hooks.",
  },
  {
    id: "enterprise",
    name: "enterprise",
    priceLabel: "$10,000",
    subtitle: "Full deployment",
    badge: "Complete",
    description: "Unlocks automated reports, scheduling, custom rule engine, and SSO.",
    recommended: true,
  },
];

export const FEATURE_GROUPS = [
  "Core Workspace & Experience",
  "Ingestion & Notices",
  "Integrations & Rules",
  "Reporting & Verification",
  "Security & Governance",
] as const;

export const TIER_FEATURE_MATRIX: TierFeatureRow[] = [
  // Core Workspace & Experience
  {
    id: "core-ledger",
    group: "Core Workspace & Experience",
    feature: "Vendor Ledger, KPIs & Trend Chart",
    surface: "app/page.tsx, KpiMetricsBar, ComplianceTrendChart",
    readiness: "live",
    readinessNote: "Live UI on seed dataset; wire to live DB per deployment.",
    access: {
      "base-lite": { state: "included" },
      base: { state: "included" },
      pro: { state: "included" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "vendor-inspection",
    group: "Core Workspace & Experience",
    feature: "Vendor Inspection & Bulk Actions",
    surface: "VendorDetailDrawer, PdfPreviewViewer, LedgerToolbar",
    readiness: "live",
    readinessNote: "In-memory client state; DB persistence planned for prod.",
    access: {
      "base-lite": { state: "included" },
      base: { state: "included" },
      pro: { state: "included" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "csv-reset",
    group: "Core Workspace & Experience",
    feature: "CSV Export & Benchmark Reset",
    surface: "LedgerToolbar (shortcut: E)",
    readiness: "live",
    readinessNote: "Real client-side CSV download and dataset reset.",
    access: {
      "base-lite": { state: "included" },
      base: { state: "included" },
      pro: { state: "included" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "pwa-offline",
    group: "Core Workspace & Experience",
    feature: "Installable PWA & Offline Support",
    surface: "app/manifest.ts, public/sw.js, PWAInstallButton",
    readiness: "live",
    readinessNote: "Always available across all tiers; hides once installed.",
    access: {
      "base-lite": { state: "included" },
      base: { state: "included" },
      pro: { state: "included" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "bug-reporting",
    group: "Core Workspace & Experience",
    feature: "Bug Reporting & Action Trail",
    surface: "SupportBugModal, POST /api/support, lib/actionTrail.ts",
    readiness: "live",
    readinessNote: "Compressed screenshot attachments + last-4 action trail.",
    access: {
      "base-lite": { state: "included" },
      base: { state: "included" },
      pro: { state: "included" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "notifications-ux",
    group: "Core Workspace & Experience",
    feature: "Notification Drawer & Mobile Gesture Stack",
    surface: "NotificationDrawer, ToastContainer, SmartDropdown",
    readiness: "live",
    readinessNote: "Continuous drag queue, frosted dim overlay, portaled menus.",
    access: {
      "base-lite": { state: "included" },
      base: { state: "included" },
      pro: { state: "included" },
      enterprise: { state: "included" },
    },
  },

  // Ingestion & Notices
  {
    id: "doc-ingestion",
    group: "Ingestion & Notices",
    feature: "Document Ingestion & OCR Extraction",
    surface: "IngestDocumentModal, POST /api/extract-doc",
    readiness: "live",
    readinessNote: "Live Gemini Vision OCR; falls back to heuristics without key.",
    access: {
      "base-lite": { state: "included" },
      base: { state: "included" },
      pro: { state: "included" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "notice-editor",
    group: "Ingestion & Notices",
    feature: "Single & Bulk Notices + Rich-Text Editor",
    surface: "NoticeEmailModal, BulkNoticeModal, EmailBodyEditor",
    readiness: "live",
    readinessNote: "Underline, overflow toolbar, emoji picker, safe HTML previews.",
    access: {
      "base-lite": { state: "limited", note: "mailto: / copy" },
      base: { state: "limited", note: "mailto: / copy" },
      pro: { state: "included", note: "Ready for mailer" },
      enterprise: { state: "included", note: "Wired mailer" },
    },
  },
  {
    id: "outbound-mailer",
    group: "Ingestion & Notices",
    feature: "Automated Outbound Email Dispatch",
    surface: "NoticeEmailModal, BulkNoticeModal",
    readiness: "partial",
    readinessNote: "Dispatch currently logs locally; connect SMTP/API mailer.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "limited", note: "Setup required" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "sandbox-simulator",
    group: "Ingestion & Notices",
    feature: "Compliance Sandbox Simulator",
    surface: "SimulatorDrawer",
    readiness: "partial",
    readinessNote: "Demo tool mutating local React state; hide in production.",
    access: {
      "base-lite": { state: "demo", note: "Demo only" },
      base: { state: "demo", note: "Demo only" },
      pro: { state: "demo", note: "Demo only" },
      enterprise: { state: "locked", note: "Hidden in prod" },
    },
  },

  // Integrations & Rules
  {
    id: "alert-channels",
    group: "Integrations & Rules",
    feature: "Alert Channels (Slack, Teams, Email)",
    surface: "Settings -> Alerts, POST /api/webhooks/test",
    readiness: "partial",
    readinessNote: "SSRF-safe POST for valid URLs; simulates placeholders.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "limited", note: "1–2 channels" },
      enterprise: { state: "included", note: "All channels" },
    },
  },
  {
    id: "inbound-mail",
    group: "Integrations & Rules",
    feature: "Inbound Mail Routing",
    surface: "Settings -> Inbound, POST /api/inbound-email",
    readiness: "partial",
    readinessNote: "Bearer-protected route; needs Postmark/SendGrid forwarding.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "limited", note: "Optional slot" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "custom-rules",
    group: "Integrations & Rules",
    feature: "Custom Compliance Rule Engine",
    surface: "Settings -> Rules",
    readiness: "partial",
    readinessNote: "UI works in React state; DB persistence not wired yet.",
    access: {
      "base-lite": { state: "locked", note: "Fixed defaults" },
      base: { state: "locked", note: "Fixed defaults" },
      pro: { state: "locked", note: "Tier spec only" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "vendor-api",
    group: "Integrations & Rules",
    feature: "Vendor REST API (ERP Sync)",
    surface: "GET/POST /api/vendors, lib/db.ts",
    readiness: "partial",
    readinessNote: "Writes local lib/db.json; upgrade to Postgres/Firestore.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "limited", note: "ERP migration" },
      enterprise: { state: "included", note: "Live DB" },
    },
  },

  // Reporting & Verification
  {
    id: "audit-package",
    group: "Reporting & Verification",
    feature: "Audit Package (Certified PDF / ZIP)",
    surface: "LedgerToolbar -> Audit Package CTA",
    readiness: "planned",
    readinessNote: "Currently aliases CSV export; build real packager for prod.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "locked" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "automated-reports",
    group: "Reporting & Verification",
    feature: "Automated Reports Studio (PDF, CSV, XLSX)",
    surface: "/reports, POST /api/reports/run",
    readiness: "live",
    readinessNote: "Isolated plugin; bind adapter to live DB for production.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "limited", note: "Studio preview" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "report-schedules",
    group: "Reporting & Verification",
    feature: "Report Schedules, Retries & DLQ",
    surface: "/reports -> Schedules & Run Log",
    readiness: "partial",
    readinessNote: "Uses localStorage + memory store; needs external cron.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "locked" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "report-adapter",
    group: "Reporting & Verification",
    feature: "Custom JSON Schema Adapter",
    surface: "/reports -> Adapter & Template",
    readiness: "live",
    readinessNote: "Client-side schema inference tool.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "locked" },
      enterprise: { state: "included" },
    },
  },
  {
    id: "qr-verification",
    group: "Reporting & Verification",
    feature: "QR Verification Portal & Certificates",
    surface: "DocumentQrModal, /verify/[docId]",
    readiness: "partial",
    readinessNote: "Simulated checkpoints on seed data until DB-backed.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "locked" },
      enterprise: { state: "included" },
    },
  },

  // Security & Governance
  {
    id: "sso-rbac",
    group: "Security & Governance",
    feature: "SSO, Multi-User RBAC & Tamper-Proof Logs",
    surface: "Settings sidebar Admin badge",
    readiness: "planned",
    readinessNote: "Badge is display-only; requires auth provider and DB.",
    access: {
      "base-lite": { state: "locked" },
      base: { state: "locked" },
      pro: { state: "locked" },
      enterprise: { state: "included" },
    },
  },
];

export function getAppModeMeta(mode: AppMode): AppModeMeta {
  return APP_MODES.find((m) => m.id === mode) ?? APP_MODES[0];
}
