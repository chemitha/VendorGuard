import {
  DeadLetterEntry,
  DeliveryChannel,
  DeliveryReceipt,
  PipelineRunRecord,
  RenderedReportBundle,
  ReportBrandConfig,
  ReportDataAdapter,
  ReportExecutionRequest,
  ReportSnapshot,
} from "../types";
import { buildReportSnapshot, computeIdempotencyKey } from "./etl";
import { renderAllFormats } from "./renderers";

export interface PipelineExecutionResult<TRow extends Record<string, unknown> = Record<string, unknown>> {
  run: PipelineRunRecord;
  snapshot: ReportSnapshot<TRow>;
  bundle: RenderedReportBundle;
  dlqEntry?: DeadLetterEntry;
}

function isRealHttpUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes("example.com") ||
    lower.includes("placeholder") ||
    lower.includes("xxxx") ||
    lower.includes("your-webhook")
  ) {
    return false;
  }
  return true;
}

function isLikelyPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata" ||
    host === "metadata.google.internal" ||
    host === "::1" ||
    host === "::"
  ) {
    return true;
  }
  if (/^(0\.|10\.|127\.|169\.254\.|192\.168\.)/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)) return true;
  if (/^(fc|fd|fe[89ab]|ff)/i.test(host) && host.includes(":")) return true;
  return false;
}

function buildOutboundPayload<TRow extends Record<string, unknown>>(
  channel: DeliveryChannel,
  bundle: RenderedReportBundle,
  snapshot: ReportSnapshot<TRow>,
  recipients: string
): { body: string; preview: string } {
  if (channel === "slack") {
    const serialized = JSON.stringify(bundle.slackPayload, null, 2);
    return { body: serialized, preview: serialized.slice(0, 1400) };
  }
  if (channel === "teams") {
    const serialized = JSON.stringify(bundle.teamsPayload, null, 2);
    return { body: serialized, preview: serialized.slice(0, 1400) };
  }
  if (channel === "email_html") {
    const envelope = {
      to: recipients || "stakeholders@company.com",
      subject: `[Automated Report] ${snapshot.templateLabel} — ${snapshot.adapterName} (${snapshot.window.label})`,
      snapshotId: snapshot.snapshotId,
      contentHash: snapshot.contentHash,
      htmlBytes: bundle.emailHtml.length,
    };
    return {
      body: JSON.stringify({ ...envelope, html: bundle.emailHtml }),
      preview: JSON.stringify(envelope, null, 2),
    };
  }
  const genericWebhook = {
    event: "report.generated",
    snapshotId: snapshot.snapshotId,
    contentHash: snapshot.contentHash,
    adapterId: snapshot.adapterId,
    templateId: snapshot.templateId,
    capturedAt: snapshot.capturedAt,
    rowCount: snapshot.rowCount,
    kpis: snapshot.kpis,
    groupedBreakdown: snapshot.groupedBreakdown,
  };
  const serialized = JSON.stringify(genericWebhook, null, 2);
  return { body: serialized, preview: serialized.slice(0, 1400) };
}

/**
 * Full 5-stage runtime-agnostic ETL + Render + Idempotency + Delivery orchestrator.
 * Runs identically inside Next.js API routes (real HTTP delivery) or in-browser (local fallback).
 */
export async function executeReportPipeline<TRow extends Record<string, unknown>>(
  adapter: ReportDataAdapter<TRow>,
  request: ReportExecutionRequest,
  options: {
    brand?: ReportBrandConfig;
    existingIdempotencyLookup?: (key: string) => string | undefined;
    allowLiveHttpFetch?: boolean;
    executionMode?: "server_api" | "local_fallback";
    /** Optional server-injected outbound URL guard (e.g. DNS + IP range check) */
    validateWebhookUrl?: (url: string) => Promise<{ ok: boolean; normalizedUrl?: string; reason?: string }>;
    /** Optional server-injected safe fetch wrapper (e.g. redirect re-validation) */
    httpFetch?: (url: string, init: Omit<RequestInit, "redirect" | "signal">, timeoutMs?: number) => Promise<Response>;
  } = {}
): Promise<PipelineExecutionResult<TRow>> {
  const executedAt = new Date().toISOString();
  const runId = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  // Stage 2 & 3: Snapshot Extraction & Transformation
  const { snapshot, extractMs, transformMs } = buildReportSnapshot(adapter, {
    templateId: request.templateId,
    windowPreset: request.windowPreset,
    brand: options.brand || {
      organizationName: request.organizationName || "Internal Operations",
    },
  });

  // Deterministic Idempotency Key
  const idempotencyKey =
    request.idempotencyKey?.trim() ||
    computeIdempotencyKey({
      scheduleId: request.scheduleId,
      adapterId: adapter.id,
      templateId: request.templateId,
      windowPreset: request.windowPreset,
      formats: request.formats,
      snapshotHash: snapshot.contentHash,
      bucketDateIso: executedAt,
    });

  // Stage 4: Multi-Format Rendering
  const { bundle, renderMs } = renderAllFormats(
    snapshot,
    request.targetEndpoint || "#operations-reports"
  );

  // Idempotency Deduplication Guard
  const priorRunId = !request.forceBypassIdempotency
    ? options.existingIdempotencyLookup?.(idempotencyKey)
    : undefined;

  if (priorRunId) {
    const run: PipelineRunRecord = {
      runId,
      idempotencyKey,
      scheduleId: request.scheduleId,
      scheduleName: request.scheduleName,
      adapterId: adapter.id,
      adapterName: adapter.name,
      templateId: request.templateId,
      windowPreset: request.windowPreset,
      triggerSource: request.triggerSource,
      status: "DEDUPLICATED",
      executedAt,
      snapshotId: snapshot.snapshotId,
      snapshotHash: snapshot.contentHash,
      rowCount: snapshot.rowCount,
      formats: request.formats,
      deliveryChannel: request.deliveryChannel,
      targetEndpoint: request.targetEndpoint || request.recipients || "Local Archive",
      timings: {
        extractMs,
        transformMs,
        renderMs,
        deliverMs: 0,
        totalMs: extractMs + transformMs + renderMs,
      },
      deduplicatedFromRunId: priorRunId,
      receipt: {
        channel: request.deliveryChannel,
        target: request.targetEndpoint || request.recipients || "Local Archive",
        mode:
          options.executionMode === "local_fallback"
            ? "local_fallback"
            : "sandbox_simulated",
        httpStatus: 200,
        statusText: "Deduplicated (Skipped Duplicate Dispatch)",
        payloadPreview: `Matched existing idempotency key ${idempotencyKey} from ${priorRunId}.`,
        responseSummary: `Skipped outbound delivery to prevent duplicate stakeholder notification (original run: ${priorRunId}).`,
      },
    };
    return { run, snapshot, bundle };
  }

  // Stage 5: Delivery & Observability
  const tDeliverStart = performance.now();
  const target =
    request.targetEndpoint?.trim() ||
    request.recipients?.trim() ||
    (request.deliveryChannel === "download_only"
      ? "Browser Download Archive"
      : request.deliveryChannel === "slack"
      ? "#operations-reports"
      : request.deliveryChannel === "teams"
      ? "Operations Teams Channel"
      : "stakeholders@company.com");

  const outbound = buildOutboundPayload(
    request.deliveryChannel,
    bundle,
    snapshot,
    request.recipients || target
  );

  // Explicit simulated transient failure mode for testing DLQ & replay workflow
  if (request.simulateFailure) {
    const deliverMs = Math.max(12, Math.round(performance.now() - tDeliverStart));
    const errorDetail =
      "HTTP 503 Service Unavailable — Upstream delivery broker timed out after 4000ms (routed to Dead-Letter Queue).";

    const dlqEntry: DeadLetterEntry = {
      dlqId: `dlq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      runId,
      idempotencyKey,
      scheduleId: request.scheduleId,
      scheduleName: request.scheduleName,
      adapterId: adapter.id,
      adapterName: adapter.name,
      templateId: request.templateId,
      windowPreset: request.windowPreset,
      formats: request.formats,
      deliveryChannel: request.deliveryChannel,
      targetEndpoint: target,
      recipients: request.recipients || target,
      snapshotId: snapshot.snapshotId,
      snapshotHash: snapshot.contentHash,
      rowCount: snapshot.rowCount,
      failedAt: executedAt,
      attemptCount: 1,
      errorDetail,
      payloadSummary: outbound.preview,
      status: "PENDING_RETRY",
    };

    const run: PipelineRunRecord = {
      runId,
      idempotencyKey,
      scheduleId: request.scheduleId,
      scheduleName: request.scheduleName,
      adapterId: adapter.id,
      adapterName: adapter.name,
      templateId: request.templateId,
      windowPreset: request.windowPreset,
      triggerSource: request.triggerSource,
      status: "FAILED",
      executedAt,
      snapshotId: snapshot.snapshotId,
      snapshotHash: snapshot.contentHash,
      rowCount: snapshot.rowCount,
      formats: request.formats,
      deliveryChannel: request.deliveryChannel,
      targetEndpoint: target,
      timings: {
        extractMs,
        transformMs,
        renderMs,
        deliverMs,
        totalMs: extractMs + transformMs + renderMs + deliverMs,
      },
      errorDetail,
      receipt: {
        channel: request.deliveryChannel,
        target,
        mode:
          options.executionMode === "local_fallback"
            ? "local_fallback"
            : "sandbox_simulated",
        httpStatus: 503,
        statusText: "Service Unavailable",
        payloadPreview: outbound.preview,
        responseSummary: errorDetail,
      },
    };

    return { run, snapshot, bundle, dlqEntry };
  }

  let receipt: DeliveryReceipt;
  let failedError: string | undefined;

  if (
    options.allowLiveHttpFetch &&
    (request.deliveryChannel === "slack" ||
      request.deliveryChannel === "teams" ||
      request.deliveryChannel === "webhook") &&
    isRealHttpUrl(request.targetEndpoint)
  ) {
    try {
      const targetUrl = request.targetEndpoint!.trim();
      let validatedUrl = targetUrl;

      if (options.validateWebhookUrl) {
        const check = await options.validateWebhookUrl(targetUrl);
        if (!check.ok || !check.normalizedUrl) {
          throw new Error(check.reason || "Webhook URL targets a restricted or private address.");
        }
        validatedUrl = check.normalizedUrl;
      } else {
        const parsed = new URL(targetUrl);
        if (isLikelyPrivateHost(parsed.hostname)) {
          throw new Error("Webhook URLs targeting private, loopback, or local addresses are blocked.");
        }
        validatedUrl = parsed.toString();
      }

      const fetchHeaders = {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
        "X-Report-Snapshot-Hash": snapshot.contentHash,
      };

      let res: Response;
      if (options.httpFetch) {
        res = await options.httpFetch(
          validatedUrl,
          {
            method: "POST",
            headers: fetchHeaders,
            body: outbound.body,
          },
          4500
        );
      } else {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4500);
        try {
          res = await fetch(validatedUrl, {
            method: "POST",
            headers: fetchHeaders,
            body: outbound.body,
            redirect: "manual",
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeout);
        }
      }

      const resText = await res.text();
      receipt = {
        channel: request.deliveryChannel,
        target,
        mode: "live_http",
        httpStatus: res.status,
        statusText: res.statusText || (res.ok ? "OK" : "Error"),
        messageId: `http_${Date.now().toString(36)}`,
        payloadPreview: outbound.preview,
        responseSummary: resText.slice(0, 400) || (res.ok ? "Accepted by remote webhook" : "Remote endpoint error"),
      };
      if (!res.ok) {
        failedError = `Remote webhook returned HTTP ${res.status} ${res.statusText || "Error"}`;
      }
    } catch (err) {
      const isBlocked =
        err instanceof Error &&
        (err.name === "BlockedWebhookUrlError" || /blocked|restricted|private/i.test(err.message));
      failedError =
        err instanceof Error
          ? isBlocked
            ? `Webhook destination blocked: ${err.message}`
            : `Webhook dispatch error: ${err.message}`
          : "Webhook dispatch network timeout";
      receipt = {
        channel: request.deliveryChannel,
        target,
        mode: "live_http",
        httpStatus: isBlocked ? 400 : 504,
        statusText: isBlocked ? "Blocked Destination" : "Gateway Timeout",
        payloadPreview: outbound.preview,
        responseSummary: failedError,
      };
    }
  } else {
    const mode =
      request.deliveryChannel === "download_only"
        ? "local_download"
        : options.executionMode === "local_fallback"
        ? "local_fallback"
        : "sandbox_simulated";

    receipt = {
      channel: request.deliveryChannel,
      target,
      mode,
      httpStatus: 200,
      statusText:
        mode === "local_download"
          ? "Artifacts Ready"
          : mode === "local_fallback"
          ? "Delivered (Local Fallback)"
          : "Accepted (Dry-Run Broker)",
      messageId: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      payloadPreview: outbound.preview,
      responseSummary:
        mode === "local_download"
          ? `Generated ${request.formats.length} report format(s) ready for export.`
          : `Dispatched ${request.deliveryChannel} report payload to ${target} with idempotency key ${idempotencyKey}.`,
    };
  }

  const deliverMs = Math.max(1, Math.round(performance.now() - tDeliverStart));

  let dlqEntry: DeadLetterEntry | undefined;
  if (failedError) {
    dlqEntry = {
      dlqId: `dlq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      runId,
      idempotencyKey,
      scheduleId: request.scheduleId,
      scheduleName: request.scheduleName,
      adapterId: adapter.id,
      adapterName: adapter.name,
      templateId: request.templateId,
      windowPreset: request.windowPreset,
      formats: request.formats,
      deliveryChannel: request.deliveryChannel,
      targetEndpoint: target,
      recipients: request.recipients || target,
      snapshotId: snapshot.snapshotId,
      snapshotHash: snapshot.contentHash,
      rowCount: snapshot.rowCount,
      failedAt: executedAt,
      attemptCount: 1,
      errorDetail: failedError,
      payloadSummary: outbound.preview,
      status: "PENDING_RETRY",
    };
  }

  const run: PipelineRunRecord = {
    runId,
    idempotencyKey,
    scheduleId: request.scheduleId,
    scheduleName: request.scheduleName,
    adapterId: adapter.id,
    adapterName: adapter.name,
    templateId: request.templateId,
    windowPreset: request.windowPreset,
    triggerSource: request.triggerSource,
    status: failedError ? "FAILED" : "DELIVERED",
    executedAt,
    snapshotId: snapshot.snapshotId,
    snapshotHash: snapshot.contentHash,
    rowCount: snapshot.rowCount,
    formats: request.formats,
    deliveryChannel: request.deliveryChannel,
    targetEndpoint: target,
    timings: {
      extractMs,
      transformMs,
      renderMs,
      deliverMs,
      totalMs: extractMs + transformMs + renderMs + deliverMs,
    },
    receipt,
    errorDetail: failedError,
  };

  return { run, snapshot, bundle, dlqEntry };
}
