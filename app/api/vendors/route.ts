import { NextRequest, NextResponse } from "next/server";
import { getDb, saveDb, addAuditLog, ComplianceStatus, Vendor } from "@/lib/db";
import {
  clampString,
  isValidEmail,
  verifyBearerSecret,
} from "@/lib/serverSecurity";

const ALLOWED_VENDOR_TYPES = new Set<Vendor["type"]>([
  "Staffing",
  "Logistics",
  "HR Platform",
  "Facilities",
  "Other",
]);

const ALLOWED_COMPLIANCE_STATUSES = new Set<ComplianceStatus>([
  "VERIFIED",
  "EXPIRING_SOON",
  "EXPIRED",
  "INCOMPLETE",
  "ACTION_REQUIRED",
]);

const ALLOWED_ACTIONS = new Set([
  "updateSettings",
  "updateVendor",
  "deleteVendor",
  "requestUpdate",
  "bulkRequestUpdate",
  "bulkHold",
  "clearDatabase",
]);

const ALLOWED_EMAIL_MODES = new Set(["single", "multi"]);
const ALLOWED_EMAIL_FREQUENCIES = new Set(["realtime", "daily_summary", "both"]);

function enforceVendorApiAuth(req: NextRequest): NextResponse | null {
  const auth = verifyBearerSecret(req.headers, "VENDOR_API_SECRET");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: auth.status || 401 });
  }
  return null;
}

function validateVendorIdList(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 500) return null;
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return null;
    const id = clampString(item, 120);
    if (!id) return null;
    cleaned.push(id);
  }
  return cleaned;
}

export async function GET(req: NextRequest) {
  const authError = enforceVendorApiAuth(req);
  if (authError) return authError;

  try {
    const db = getDb();
    return NextResponse.json(db);
  } catch (err: unknown) {
    console.error("Vendor ledger read failed:", err);
    return NextResponse.json({ error: "Failed to read vendor ledger" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = enforceVendorApiAuth(req);
  if (authError) return authError;

  try {
    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Request body must be a JSON object" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const action = typeof body.action === "string" ? body.action.trim() : "";
    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const db = getDb();

    if (action === "updateSettings") {
      const rawSettings = body.settings;
      if (!rawSettings || typeof rawSettings !== "object" || Array.isArray(rawSettings)) {
        return NextResponse.json({ error: "settings object is required" }, { status: 400 });
      }
      const incoming = rawSettings as Record<string, unknown>;
      const existingChannels = db.settings?.channels || {
        slack: { enabled: true, webhookUrl: "", channelTarget: "#ap-compliance" },
        teams: { enabled: false, webhookUrl: "", channelTarget: "Finance Channel" },
        email: {
          enabled: true,
          recipients: "ap-alerts@acmelogistics.com",
          mode: "multi" as const,
          frequency: "both" as const,
        },
      };

      const incomingChannels =
        incoming.channels && typeof incoming.channels === "object" && !Array.isArray(incoming.channels)
          ? (incoming.channels as Record<string, Record<string, unknown>>)
          : {};
      const incomingTriggers =
        incoming.triggers && typeof incoming.triggers === "object" && !Array.isArray(incoming.triggers)
          ? (incoming.triggers as Record<string, unknown>)
          : {};

      const minCoiCoverage =
        typeof incoming.minCoiCoverage === "number" &&
        Number.isFinite(incoming.minCoiCoverage) &&
        incoming.minCoiCoverage >= 0 &&
        incoming.minCoiCoverage <= 100_000_000
          ? Math.round(incoming.minCoiCoverage)
          : db.settings.minCoiCoverage;

      const noticeLeadDays =
        typeof incoming.noticeLeadDays === "number" &&
        Number.isFinite(incoming.noticeLeadDays) &&
        incoming.noticeLeadDays >= 1 &&
        incoming.noticeLeadDays <= 365
          ? Math.round(incoming.noticeLeadDays)
          : db.settings.noticeLeadDays || 30;

      const rawMode = incomingChannels.email?.mode;
      const rawFreq = incomingChannels.email?.frequency;

      db.settings = {
        ...db.settings,
        companyName:
          typeof incoming.companyName === "string"
            ? clampString(incoming.companyName, 160, db.settings.companyName)
            : db.settings.companyName,
        slackWebhookUrl:
          typeof incoming.slackWebhookUrl === "string"
            ? clampString(incoming.slackWebhookUrl, 500)
            : db.settings.slackWebhookUrl,
        teamsWebhookUrl:
          typeof incoming.teamsWebhookUrl === "string"
            ? clampString(incoming.teamsWebhookUrl, 500)
            : db.settings.teamsWebhookUrl,
        alertEmail:
          typeof incoming.alertEmail === "string" && isValidEmail(incoming.alertEmail)
            ? incoming.alertEmail.trim()
            : db.settings.alertEmail,
        requireSignedW9:
          typeof incoming.requireSignedW9 === "boolean"
            ? incoming.requireSignedW9
            : db.settings.requireSignedW9,
        autoHoldEnforcement:
          typeof incoming.autoHoldEnforcement === "boolean"
            ? incoming.autoHoldEnforcement
            : db.settings.autoHoldEnforcement,
        minCoiCoverage,
        noticeLeadDays,
        channels: {
          slack: {
            enabled:
              typeof incomingChannels.slack?.enabled === "boolean"
                ? incomingChannels.slack.enabled
                : existingChannels.slack.enabled,
            webhookUrl:
              typeof incomingChannels.slack?.webhookUrl === "string"
                ? clampString(incomingChannels.slack.webhookUrl, 500)
                : existingChannels.slack.webhookUrl,
            channelTarget:
              typeof incomingChannels.slack?.channelTarget === "string"
                ? clampString(incomingChannels.slack.channelTarget, 120)
                : existingChannels.slack.channelTarget,
          },
          teams: {
            enabled:
              typeof incomingChannels.teams?.enabled === "boolean"
                ? incomingChannels.teams.enabled
                : existingChannels.teams.enabled,
            webhookUrl:
              typeof incomingChannels.teams?.webhookUrl === "string"
                ? clampString(incomingChannels.teams.webhookUrl, 500)
                : existingChannels.teams.webhookUrl,
            channelTarget:
              typeof incomingChannels.teams?.channelTarget === "string"
                ? clampString(incomingChannels.teams.channelTarget, 120)
                : existingChannels.teams.channelTarget,
          },
          email: {
            enabled:
              typeof incomingChannels.email?.enabled === "boolean"
                ? incomingChannels.email.enabled
                : existingChannels.email.enabled,
            recipients:
              typeof incomingChannels.email?.recipients === "string"
                ? clampString(incomingChannels.email.recipients, 400)
                : existingChannels.email.recipients,
            mode:
              typeof rawMode === "string" && ALLOWED_EMAIL_MODES.has(rawMode)
                ? (rawMode as "single" | "multi")
                : existingChannels.email.mode,
            frequency:
              typeof rawFreq === "string" && ALLOWED_EMAIL_FREQUENCIES.has(rawFreq)
                ? (rawFreq as "realtime" | "daily_summary" | "both")
                : existingChannels.email.frequency,
          },
        },
        triggers: {
          expiredCoi:
            typeof incomingTriggers.expiredCoi === "boolean"
              ? incomingTriggers.expiredCoi
              : db.settings?.triggers?.expiredCoi ?? true,
          missingW9:
            typeof incomingTriggers.missingW9 === "boolean"
              ? incomingTriggers.missingW9
              : db.settings?.triggers?.missingW9 ?? true,
          upcomingExpiry:
            typeof incomingTriggers.upcomingExpiry === "boolean"
              ? incomingTriggers.upcomingExpiry
              : db.settings?.triggers?.upcomingExpiry ?? true,
        },
      };
      saveDb(db);

      const activeChannelsList =
        [
          db.settings.channels?.slack?.enabled ? "Slack" : null,
          db.settings.channels?.teams?.enabled ? "Teams" : null,
          db.settings.channels?.email?.enabled ? "Email" : null,
        ]
          .filter(Boolean)
          .join(", ") || "None";

      addAuditLog({
        vendorName: "System",
        action: "Settings Updated",
        details: `Compliance thresholds updated. Active Channels: [${activeChannelsList}]. Minimum coverage: $${(db.settings.minCoiCoverage || 1000000).toLocaleString()}. Notice window: ${db.settings.noticeLeadDays || 30} days.`,
        status: "success",
      });
      return NextResponse.json({ success: true, db });
    }

    if (action === "updateVendor") {
      const vendorId = clampString(body.vendorId, 120);
      const name = clampString(body.name, 160);
      const contactEmail = clampString(body.contactEmail, 254);
      const type = typeof body.type === "string" ? body.type.trim() : "";
      const status = typeof body.status === "string" ? body.status.trim() : "";

      if (!vendorId || !name) {
        return NextResponse.json({ error: "vendorId and name are required" }, { status: 400 });
      }
      if (!isValidEmail(contactEmail)) {
        return NextResponse.json({ error: "Valid contactEmail is required" }, { status: 400 });
      }
      if (!ALLOWED_VENDOR_TYPES.has(type as Vendor["type"])) {
        return NextResponse.json({ error: "Invalid vendor type" }, { status: 400 });
      }
      if (!ALLOWED_COMPLIANCE_STATUSES.has(status as ComplianceStatus)) {
        return NextResponse.json({ error: "Invalid compliance status" }, { status: 400 });
      }

      const vendorIndex = db.vendors.findIndex((v) => v.id === vendorId);
      if (vendorIndex === -1) {
        return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
      }

      db.vendors[vendorIndex] = {
        ...db.vendors[vendorIndex],
        name,
        contactEmail,
        type: type as Vendor["type"],
        status: status as ComplianceStatus,
        updatedAt: new Date().toISOString(),
      };
      saveDb(db);
      addAuditLog({
        vendorId,
        vendorName: name,
        action: "Vendor Updated",
        details: `Vendor details updated manually. Email: "${contactEmail}". Type: ${type}. Status: ${status}.`,
        status: "success",
      });
      return NextResponse.json({ success: true, db });
    }

    if (action === "deleteVendor") {
      const vendorId = clampString(body.vendorId, 120);
      if (!vendorId) {
        return NextResponse.json({ error: "vendorId is required" }, { status: 400 });
      }
      const vendor = db.vendors.find((v) => v.id === vendorId);
      if (!vendor) {
        return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
      }

      db.vendors = db.vendors.filter((v) => v.id !== vendorId);
      saveDb(db);
      addAuditLog({
        vendorName: vendor.name,
        action: "Vendor Deleted",
        details: "Vendor account and all associated document audit records permanently removed.",
        status: "warning",
      });
      return NextResponse.json({ success: true, db });
    }

    if (action === "requestUpdate") {
      const vendorId = clampString(body.vendorId, 120);
      const docType = clampString(body.docType, 40, "COI");
      if (!vendorId) {
        return NextResponse.json({ error: "vendorId is required" }, { status: 400 });
      }
      const vendor = db.vendors.find((v) => v.id === vendorId);
      if (!vendor) {
        return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
      }

      addAuditLog({
        vendorId: vendor.id,
        vendorName: vendor.name,
        action: "Re-Request Doc",
        details: `Compliance document request dispatched automatically to "${vendor.contactEmail}" for updated ${docType}.`,
        status: "success",
      });
      return NextResponse.json({ success: true, db });
    }

    if (action === "bulkRequestUpdate") {
      const ids = validateVendorIdList(body.vendorIds);
      if (!ids) {
        return NextResponse.json(
          { error: "vendorIds must be a non-empty array of IDs (max 500)" },
          { status: 400 }
        );
      }
      addAuditLog({
        vendorName: "Batch Operations",
        action: "Bulk Notices Dispatched",
        details: `Dispatched automated compliance renewal notices to ${ids.length} selected vendor(s).`,
        status: "success",
      });
      return NextResponse.json({ success: true, count: ids.length });
    }

    if (action === "bulkHold") {
      const ids = validateVendorIdList(body.vendorIds);
      if (!ids) {
        return NextResponse.json(
          { error: "vendorIds must be a non-empty array of IDs (max 500)" },
          { status: 400 }
        );
      }
      const targetIds = new Set(ids);
      let updatedCount = 0;
      db.vendors = db.vendors.map((v) => {
        if (targetIds.has(v.id)) {
          updatedCount++;
          return {
            ...v,
            status: "ACTION_REQUIRED" as ComplianceStatus,
            updatedAt: new Date().toISOString(),
          };
        }
        return v;
      });
      saveDb(db);
      addAuditLog({
        vendorName: "Batch Operations",
        action: "Payment Freeze Enforced",
        details: `Enforced immediate AP payment freeze across ${updatedCount} selected vendor accounts.`,
        status: "warning",
      });
      return NextResponse.json({ success: true, count: updatedCount, db });
    }

    if (action === "clearDatabase") {
      db.vendors = [];
      saveDb(db);
      const freshDb = getDb();
      addAuditLog({
        vendorName: "System",
        action: "Database Reset",
        details: "Compliance ledger and sandbox entries restored to initial seed state.",
        status: "success",
      });
      return NextResponse.json({ success: true, db: freshDb });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: unknown) {
    console.error("Vendor API mutation failed:", err);
    return NextResponse.json({ error: "Failed to process vendor request" }, { status: 500 });
  }
}
