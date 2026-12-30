import { NextRequest, NextResponse } from "next/server";
import { createVendorComplianceAdapter, HOST_REPORT_BRAND } from "@/lib/vendorReportAdapter";
import {
  createCustomJsonAdapter,
  saasRevenueSampleAdapter,
} from "@/plugins/automated-report-generator/core/sampleAdapters";
import { buildReportSnapshot } from "@/plugins/automated-report-generator/core/etl";
import { executeReportPipeline } from "@/plugins/automated-report-generator/core/pipeline";
import { getServerPipelineStore } from "@/plugins/automated-report-generator/core/storage";
import { buildStyledXlsxWorkbook } from "@/plugins/automated-report-generator/core/xlsxBuilder";
import {
  DeliveryChannel,
  ReportDataAdapter,
  ReportExecutionRequest,
  ReportFormat,
  ReportTemplateId,
  SnapshotWindowPreset,
  RunTriggerSource,
} from "@/plugins/automated-report-generator/types";
import {
  safeFetchPublicWebhook,
  validatePublicWebhookUrl,
  verifyBearerSecret,
} from "@/lib/serverSecurity";

function resolveServerAdapter(
  adapterId: string,
  customRows?: Record<string, unknown>[],
  customAdapterName?: string
): ReportDataAdapter<Record<string, unknown>> {
  if (
    adapterId === "custom-json-dataset" &&
    Array.isArray(customRows) &&
    customRows.length > 0
  ) {
    return createCustomJsonAdapter(customAdapterName || "Custom JSON Dataset", customRows);
  }
  if (adapterId === saasRevenueSampleAdapter.id) {
    return saasRevenueSampleAdapter as unknown as ReportDataAdapter<Record<string, unknown>>;
  }
  return createVendorComplianceAdapter() as unknown as ReportDataAdapter<Record<string, unknown>>;
}

function verifyCronSecretIfConfigured(req: NextRequest): boolean {
  return verifyBearerSecret(req.headers, "REPORT_CRON_SECRET", {
    allowEmptyInDev: true,
  }).ok;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const trigger = searchParams.get("trigger");
  const store = getServerPipelineStore();

  // Optional GET cron trigger for simple schedulers (e.g. Vercel Cron)
  if (trigger === "cron") {
    if (!verifyCronSecretIfConfigured(req)) {
      return NextResponse.json(
        { error: "Unauthorized cron trigger token" },
        { status: 401 }
      );
    }

    const scheduleId = searchParams.get("scheduleId") || "cron-default";
    const adapterId = searchParams.get("adapterId") || "host-vendor-compliance";
    const templateId = (searchParams.get("templateId") || "executive_summary") as ReportTemplateId;
    const windowPreset = (searchParams.get("windowPreset") || "all_active") as SnapshotWindowPreset;
    const deliveryChannel = (searchParams.get("channel") || "email_html") as DeliveryChannel;
    const headerIdemKey = req.headers.get("idempotency-key") || undefined;

    const adapter = resolveServerAdapter(adapterId);
    const result = await executeReportPipeline(
      adapter,
      {
        scheduleId,
        scheduleName: `Scheduled Cron (${scheduleId})`,
        adapterId: adapter.id,
        templateId,
        windowPreset,
        formats: ["pdf_html", "xlsx", "email_html"],
        deliveryChannel,
        triggerSource: "cron_api",
        idempotencyKey: headerIdemKey,
      },
      {
        brand: HOST_REPORT_BRAND,
        existingIdempotencyLookup: (key) => store.idempotencyIndex.get(key),
        allowLiveHttpFetch: true,
        executionMode: "server_api",
        validateWebhookUrl: validatePublicWebhookUrl,
        httpFetch: safeFetchPublicWebhook,
      }
    );

    if (result.run.status === "DELIVERED") {
      store.idempotencyIndex.set(result.run.idempotencyKey, result.run.runId);
    }
    store.runs = [result.run, ...store.runs.slice(0, 49)];
    if (result.dlqEntry) {
      store.dlq = [result.dlqEntry, ...store.dlq.slice(0, 29)];
    }

    return NextResponse.json({
      ok: result.run.status !== "FAILED",
      run: result.run,
      dlqEntry: result.dlqEntry || null,
    });
  }

  return NextResponse.json({
    ok: true,
    service: "automated-report-generator",
    adapters: ["host-vendor-compliance", saasRevenueSampleAdapter.id, "custom-json-dataset"],
    recentRunsCount: store.runs.length,
    pendingDlqCount: store.dlq.filter((d) => d.status === "PENDING_RETRY").length,
    recentRuns: store.runs.slice(0, 10),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ReportExecutionRequest> & {
      action?: "run" | "download_xlsx";
    };

    // Real styled multi-sheet Excel (.xlsx) binary export
    if (body.action === "download_xlsx") {
      const adapterId = body.adapterId || "host-vendor-compliance";
      const templateId = (body.templateId || "executive_summary") as ReportTemplateId;
      const windowPreset = (body.windowPreset || "all_active") as SnapshotWindowPreset;

      const adapter = resolveServerAdapter(
        adapterId,
        body.customRows,
        body.customAdapterName
      );
      const { snapshot } = buildReportSnapshot(adapter, {
        templateId,
        windowPreset,
        brand: {
          ...HOST_REPORT_BRAND,
          organizationName:
            body.organizationName || HOST_REPORT_BRAND.organizationName,
        },
      });

      const xlsxBytes = await buildStyledXlsxWorkbook(snapshot);
      const safeFileSlug = `${snapshot.adapterId}_${snapshot.templateId}_${snapshot.capturedAt.slice(
        0,
        10
      )}`.replace(/[^a-zA-Z0-9_-]/g, "_");

      return new NextResponse(Buffer.from(xlsxBytes), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${safeFileSlug}.xlsx"`,
          "X-Report-Snapshot-Hash": snapshot.contentHash,
          "Cache-Control": "no-store",
        },
      });
    }

    // Verify optional cron secret only for external cron/webhook triggers
    const triggerSource: RunTriggerSource = body.triggerSource || "manual";
    if (
      (triggerSource === "cron_api" || triggerSource === "webhook_event") &&
      !verifyCronSecretIfConfigured(req)
    ) {
      return NextResponse.json(
        { error: "Unauthorized trigger request" },
        { status: 401 }
      );
    }

    const store = getServerPipelineStore();
    const adapter = resolveServerAdapter(
      body.adapterId || "host-vendor-compliance",
      body.customRows,
      body.customAdapterName
    );

    const headerIdemKey = req.headers.get("idempotency-key")?.trim();
    const requestPayload: ReportExecutionRequest = {
      scheduleId: body.scheduleId || "manual-studio",
      scheduleName: body.scheduleName || "On-Demand Studio Execution",
      adapterId: adapter.id,
      templateId: (body.templateId || "executive_summary") as ReportTemplateId,
      windowPreset: (body.windowPreset || "all_active") as SnapshotWindowPreset,
      formats:
        Array.isArray(body.formats) && body.formats.length > 0
          ? (body.formats as ReportFormat[])
          : ["pdf_html", "xlsx", "csv", "email_html", "slack", "teams"],
      deliveryChannel: (body.deliveryChannel || "download_only") as DeliveryChannel,
      targetEndpoint: body.targetEndpoint,
      recipients: body.recipients,
      triggerSource,
      idempotencyKey: body.idempotencyKey || headerIdemKey,
      forceBypassIdempotency: Boolean(body.forceBypassIdempotency),
      simulateFailure: Boolean(body.simulateFailure),
      organizationName: body.organizationName || HOST_REPORT_BRAND.organizationName,
    };

    const result = await executeReportPipeline(adapter, requestPayload, {
      brand: {
        ...HOST_REPORT_BRAND,
        organizationName:
          requestPayload.organizationName || HOST_REPORT_BRAND.organizationName,
      },
      existingIdempotencyLookup: (key) => store.idempotencyIndex.get(key),
      allowLiveHttpFetch: true,
      executionMode: "server_api",
      validateWebhookUrl: validatePublicWebhookUrl,
      httpFetch: safeFetchPublicWebhook,
    });

    if (result.run.status === "DELIVERED") {
      store.idempotencyIndex.set(result.run.idempotencyKey, result.run.runId);
    }
    store.runs = [result.run, ...store.runs.slice(0, 49)];
    if (result.dlqEntry) {
      store.dlq = [result.dlqEntry, ...store.dlq.slice(0, 29)];
    }

    return NextResponse.json({
      ok: result.run.status !== "FAILED",
      run: result.run,
      snapshotMeta: {
        snapshotId: result.snapshot.snapshotId,
        contentHash: result.snapshot.contentHash,
        capturedAt: result.snapshot.capturedAt,
        rowCount: result.snapshot.rowCount,
      },
      dlqEntry: result.dlqEntry || null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to execute report pipeline";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
