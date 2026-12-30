import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { clampString } from "@/lib/serverSecurity";

export type SupportCategory = "bug" | "ui_friction" | "feature";

const ALLOWED_CATEGORIES = new Set<SupportCategory>(["bug", "ui_friction", "feature"]);
const SUPPORT_LOG_FILE = path.join(process.cwd(), "lib", "support-reports.json");
const ATTACHMENTS_DIR = path.join(process.cwd(), "lib", "support-attachments");
const MAX_STORED_REPORTS = 200;
const MAX_RECENT_ACTIONS = 5;
const MAX_SCREENSHOTS = 2;
const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/;

interface StoredScreenshotMeta {
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

interface StoredSupportReport {
  ticketId: string;
  category: SupportCategory;
  message: string;
  metadata: {
    appVersion: string;
    viewport: string;
    theme: string;
  };
  recentActions: string[];
  screenshots: StoredScreenshotMeta[];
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

function sanitizeRecentActions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => clampString(item, 64))
    .filter((item) => item.length > 0)
    .slice(-MAX_RECENT_ACTIONS);
}

function hasValidImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

function validateAndDecodeScreenshots(
  raw: unknown
): { items: Array<{ originalName: string; mimeType: string; ext: string; buffer: Buffer }>; error?: string } {
  if (raw === undefined || raw === null) return { items: [] };
  if (!Array.isArray(raw)) {
    return { items: [], error: "Invalid screenshots format." };
  }
  if (raw.length > MAX_SCREENSHOTS) {
    return { items: [], error: `Maximum ${MAX_SCREENSHOTS} screenshots allowed.` };
  }

  const items: Array<{ originalName: string; mimeType: string; ext: string; buffer: Buffer }> = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return { items: [], error: "Invalid screenshot entry." };
    }
    const obj = entry as Record<string, unknown>;
    const declaredMime = typeof obj.mimeType === "string" ? obj.mimeType.trim().toLowerCase() : "";
    const ext = ALLOWED_MIME_TO_EXT[declaredMime];
    if (!ext) {
      return { items: [], error: "Only PNG, JPEG, and WebP screenshots are allowed." };
    }

    const dataUrl = typeof obj.dataUrl === "string" ? obj.dataUrl : "";
    const match = DATA_URL_RE.exec(dataUrl);
    if (!match || match[1] !== declaredMime) {
      return { items: [], error: "Screenshot data does not match allowed image format." };
    }

    const base64Payload = match[2].replace(/\s+/g, "");
    const buffer = Buffer.from(base64Payload, "base64");
    if (buffer.length === 0 || buffer.length > MAX_SCREENSHOT_BYTES) {
      return { items: [], error: "Each screenshot must be under 3 MB." };
    }
    if (!hasValidImageMagicBytes(buffer, declaredMime)) {
      return { items: [], error: "Screenshot file contents do not match a valid image." };
    }

    const originalName =
      clampString(obj.name, 80, `screenshot.${ext}`).replace(/[^\w.\- ]+/g, "_") ||
      `screenshot.${ext}`;

    items.push({ originalName, mimeType: declaredMime, ext, buffer });
  }

  return { items };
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

    const screenshotCheck = validateAndDecodeScreenshots(body.screenshots);
    if (screenshotCheck.error) {
      return NextResponse.json({ error: screenshotCheck.error }, { status: 400 });
    }

    const rawMeta =
      body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
        ? (body.metadata as Record<string, unknown>)
        : {};

    const recentActions = sanitizeRecentActions(body.recentActions);
    const ticketSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    const ticketId = `SUP-${ticketSuffix}`;
    const createdAt = new Date().toISOString();

    const savedScreenshots: StoredScreenshotMeta[] = [];
    if (screenshotCheck.items.length > 0) {
      try {
        const resolvedBase = path.resolve(ATTACHMENTS_DIR);
        if (!fs.existsSync(resolvedBase)) {
          fs.mkdirSync(resolvedBase, { recursive: true });
        }

        for (let i = 0; i < screenshotCheck.items.length; i++) {
          const item = screenshotCheck.items[i];
          const filename = `${ticketId}-${i + 1}.${item.ext}`;
          const targetPath = path.resolve(resolvedBase, path.basename(filename));
          if (!targetPath.startsWith(resolvedBase + path.sep)) {
            continue;
          }
          fs.writeFileSync(targetPath, item.buffer);
          savedScreenshots.push({
            filename,
            originalName: item.originalName,
            mimeType: item.mimeType,
            sizeBytes: item.buffer.length,
          });
        }
      } catch (attachErr) {
        console.warn("Could not persist support screenshot attachment:", attachErr);
      }
    }

    const record: StoredSupportReport = {
      ticketId,
      category,
      message,
      metadata: {
        appVersion: clampString(rawMeta.appVersion, 32, "unknown"),
        viewport: clampString(rawMeta.viewport, 60, "unknown"),
        theme: clampString(rawMeta.theme, 20, "unknown"),
      },
      recentActions,
      screenshots: savedScreenshots,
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
      screenshotCount: savedScreenshots.length,
      createdAt,
    });
  } catch (err) {
    console.error("Support report submission failed:", err);
    return NextResponse.json({ error: "Failed to submit report. Please try again." }, { status: 500 });
  }
}
