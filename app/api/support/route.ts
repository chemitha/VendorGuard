import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { clampString } from "@/lib/serverSecurity";

export type SupportCategory = "bug" | "ui_friction" | "feature";

const ALLOWED_CATEGORIES = new Set<SupportCategory>(["bug", "ui_friction", "feature"]);
const SUPPORT_LOG_FILE = path.join(process.cwd(), "lib", "support-reports.json");
const MAX_STORED_REPORTS = 200;

interface StoredSupportReport {
  ticketId: string;
  category: SupportCategory;
  message: string;
  metadata: {
    appVersion: string;
    currentView: string;
    viewport: string;
    theme: string;
  };
  createdAt: string;
}

function readExistingReports(): StoredSupportReport[] {
  try {
    if (!fs.existsSync(SUPPORT_LOG_FILE)) return [];
    const raw = fs.readFileSync(SUPPORT_LOG_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const rawCategory = typeof body.category === "string" ? body.category.trim() : "bug";
    const category: SupportCategory = ALLOWED_CATEGORIES.has(rawCategory as SupportCategory)
      ? (rawCategory as SupportCategory)
      : "bug";

    const message = clampString(body.message, 4000);
    if (message.length < 3) {
      return NextResponse.json(
        { error: "Please share a short note about what went wrong or felt clunky." },
        { status: 400 }
      );
    }

    const rawMeta =
      body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
        ? (body.metadata as Record<string, unknown>)
        : {};

    const ticketSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    const ticketId = `SUP-${ticketSuffix}`;
    const createdAt = new Date().toISOString();

    const record: StoredSupportReport = {
      ticketId,
      category,
      message,
      metadata: {
        appVersion: clampString(rawMeta.appVersion, 32, "unknown"),
        currentView: clampString(rawMeta.currentView, 120, "Vendor Ledger"),
        viewport: clampString(rawMeta.viewport, 60, "unknown"),
        theme: clampString(rawMeta.theme, 20, "unknown"),
      },
      createdAt,
    };

    try {
      const dir = path.dirname(SUPPORT_LOG_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const existing = readExistingReports();
      const updated = [record, ...existing].slice(0, MAX_STORED_REPORTS);
      fs.writeFileSync(SUPPORT_LOG_FILE, JSON.stringify(updated, null, 2), "utf-8");
    } catch (writeErr) {
      console.warn("Could not persist support report to disk:", writeErr);
    }

    return NextResponse.json({
      ok: true,
      ticketId,
      createdAt,
    });
  } catch (err) {
    console.error("Support report submission failed:", err);
    return NextResponse.json({ error: "Failed to submit report. Please try again." }, { status: 500 });
  }
}
