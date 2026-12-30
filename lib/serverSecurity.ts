import crypto from "crypto";
import dns from "dns/promises";
import net from "net";

export interface SecretAuthResult {
  ok: boolean;
  status?: number;
  error?: string;
}

/**
 * Verifies a request Bearer token (or optional fallback header) against a
 * server-side environment secret using constant-time digest comparison.
 * Fails closed if the environment variable is unset or empty.
 */
export function verifyBearerSecret(
  headers: Headers,
  envVarName: string,
  options?: { allowHeaderName?: string; allowEmptyInDev?: boolean }
): SecretAuthResult {
  const configured = process.env[envVarName]?.trim();
  if (!configured) {
    if (options?.allowEmptyInDev) {
      return { ok: true };
    }
    return {
      ok: false,
      status: 503,
      error: `Endpoint access is disabled until ${envVarName} is configured on the server.`,
    };
  }

  const authHeader = headers.get("authorization") || "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const candidate =
    bearerMatch?.[1]?.trim() ||
    (options?.allowHeaderName ? headers.get(options.allowHeaderName)?.trim() : "") ||
    "";

  if (!candidate) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required. Provide a valid Bearer token.",
    };
  }

  const expectedDigest = crypto.createHash("sha256").update(configured).digest();
  const actualDigest = crypto.createHash("sha256").update(candidate).digest();

  if (!crypto.timingSafeEqual(expectedDigest, actualDigest)) {
    return {
      ok: false,
      status: 401,
      error: "Invalid authentication token.",
    };
  }

  return { ok: true };
}

function parseIpv4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function isPrivateIpv4(octets: number[]): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

/**
 * Returns true if an IPv4 or IPv6 literal points to a loopback, link-local,
 * metadata, unique-local, multicast, or private RFC-1918 address range.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const cleaned = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!cleaned) return true;

  const v4 = parseIpv4Octets(cleaned);
  if (v4) return isPrivateIpv4(v4);

  if (net.isIPv6(cleaned)) {
    if (cleaned === "::" || cleaned === "::1") return true;
    // IPv4-mapped IPv6 (dotted decimal form: ::ffff:127.0.0.1)
    if (cleaned.startsWith("::ffff:")) {
      const tail = cleaned.slice(7);
      const mappedV4 = parseIpv4Octets(tail);
      if (mappedV4) return isPrivateIpv4(mappedV4);
      // Hex form: ::ffff:7f00:1 or ::ffff:7f00:0001
      const hexParts = tail.split(":");
      if (hexParts.length === 2 && hexParts.every((p) => /^[0-9a-f]{1,4}$/.test(p))) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        return isPrivateIpv4([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
      }
      return true;
    }
    // Unique local (fc00::/7)
    if (/^f[cd][0-9a-f]{2}:/.test(cleaned)) return true;
    // Link-local (fe80::/10)
    if (/^fe[89ab][0-9a-f]:/.test(cleaned)) return true;
    // Multicast (ff00::/8)
    if (/^ff[0-9a-f]{2}:/.test(cleaned)) return true;
    // Documentation prefix 2001:db8::/32
    if (cleaned.startsWith("2001:db8:")) return true;
    return false;
  }

  return true;
}

export interface WebhookValidationResult {
  ok: boolean;
  normalizedUrl?: string;
  reason?: string;
}

/**
 * Validates that a user-supplied webhook URL uses HTTP/HTTPS and resolves
 * exclusively to public routable IP addresses (blocking localhost, private
 * networks, link-local ranges, and cloud metadata endpoints).
 */
export async function validatePublicWebhookUrl(
  rawUrl: string
): Promise<WebhookValidationResult> {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { ok: false, reason: "Webhook URL is empty." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "Webhook URL is not a valid absolute URL." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "Only http:// and https:// webhook URLs are allowed." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: "Webhook URLs must not include embedded credentials." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) {
    return { ok: false, reason: "Webhook URL is missing a valid hostname." };
  }

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata" ||
    host === "metadata.google.internal"
  ) {
    return {
      ok: false,
      reason: "Webhook URLs targeting local or internal hostnames are blocked.",
    };
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return {
        ok: false,
        reason: "Webhook URLs targeting private, loopback, or metadata IP addresses are blocked.",
      };
    }
    return { ok: true, normalizedUrl: parsed.toString() };
  }

  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records || records.length === 0) {
      return { ok: false, reason: "Webhook hostname could not be resolved." };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          reason: "Webhook hostname resolves to a private or restricted IP address.",
        };
      }
    }
  } catch {
    return {
      ok: false,
      reason: "Webhook hostname could not be resolved to a public address.",
    };
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

/**
 * Performs an outbound HTTP request only to validated public URLs, disabling
 * automatic redirects and re-validating redirect hops up to maxRedirects.
 */
export async function safeFetchPublicWebhook(
  rawUrl: string,
  init: Omit<RequestInit, "redirect" | "signal">,
  timeoutMs = 4500,
  maxRedirects = 2
): Promise<Response> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const check = await validatePublicWebhookUrl(currentUrl);
    if (!check.ok || !check.normalizedUrl) {
      const err = new Error(check.reason || "Blocked webhook destination.");
      err.name = "BlockedWebhookUrlError";
      throw err;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(check.normalizedUrl, {
        ...init,
        redirect: "manual",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return response;
      if (hop === maxRedirects) {
        const err = new Error("Webhook endpoint exceeded maximum allowed redirects.");
        err.name = "BlockedWebhookUrlError";
        throw err;
      }
      currentUrl = new URL(location, check.normalizedUrl).toString();
      continue;
    }

    return response;
  }

  const err = new Error("Webhook redirect validation failed.");
  err.name = "BlockedWebhookUrlError";
  throw err;
}

const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

export interface FileSignatureResult {
  valid: boolean;
  detectedMime: string | null;
  reason?: string;
}

/**
 * Verifies real binary magic bytes for PDF, PNG, JPEG, WebP, TIFF, and HEIC/HEIF
 * files so spoofed or corrupted payloads are rejected before parsing or fallback.
 */
export function verifyUploadedFileSignature(
  buffer: Buffer,
  fileName: string,
  declaredMime?: string
): FileSignatureResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, detectedMime: null, reason: "File payload is empty." };
  }

  const lowerName = (fileName || "").toLowerCase();
  const mime = (declaredMime || "").toLowerCase().trim();

  let detectedMime: string | null = null;

  // PDF: %PDF
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "%PDF") {
    detectedMime = "application/pdf";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detectedMime = "image/png";
  }
  // JPEG: FF D8 FF
  else if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    detectedMime = "image/jpeg";
  }
  // WebP: RIFF....WEBP
  else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    detectedMime = "image/webp";
  }
  // TIFF: little-endian II*\0 or big-endian MM\0*
  else if (
    buffer.length >= 4 &&
    ((buffer[0] === 0x49 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x2a &&
      buffer[3] === 0x00) ||
      (buffer[0] === 0x4d &&
        buffer[1] === 0x4d &&
        buffer[2] === 0x00 &&
        buffer[3] === 0x2a))
  ) {
    detectedMime = "image/tiff";
  }
  // HEIC / HEIF: ISO BMFF box with ftyp at offset 4..8 and recognized brand at 8..12
  else if (
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString("ascii") === "ftyp"
  ) {
    const majorBrand = buffer.subarray(8, 12).toString("ascii").toLowerCase();
    if (HEIC_BRANDS.has(majorBrand)) {
      detectedMime = majorBrand.startsWith("mif") || majorBrand.startsWith("msf")
        ? "image/heif"
        : "image/heic";
    }
  }

  if (!detectedMime) {
    return {
      valid: false,
      detectedMime: null,
      reason:
        "File header does not match a supported PDF, PNG, JPEG, WebP, TIFF, or HEIC/HEIF signature.",
    };
  }

  // Ensure obvious format mismatches (e.g., JPEG renamed to .pdf) are rejected
  const expectsPdf = lowerName.endsWith(".pdf") || mime === "application/pdf";
  const expectsImage =
    /\.(png|jpg|jpeg|webp|tif|tiff|heic|heif)$/.test(lowerName) || mime.startsWith("image/");

  if (expectsPdf && detectedMime !== "application/pdf") {
    return {
      valid: false,
      detectedMime,
      reason: "File extension/type claims PDF, but binary contents do not match a PDF header.",
    };
  }
  if (expectsImage && !detectedMime.startsWith("image/")) {
    return {
      valid: false,
      detectedMime,
      reason: "File extension/type claims an image, but binary contents do not match an image header.",
    };
  }

  return { valid: true, detectedMime };
}

/**
 * Strips control characters and caps length for untrusted strings interpolated
 * into delimited AI prompt data sections.
 */
export function wrapUntrustedPromptField(
  label: string,
  rawValue: unknown,
  maxLength = 240
): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, "");
  const cleaned = String(rawValue ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/<\/?untrusted_field[^>]*>/gi, "")
    .trim()
    .slice(0, maxLength);
  return `<untrusted_field name="${safeLabel}">${cleaned}</untrusted_field>`;
}

/**
 * Escapes Slack mrkdwn special characters (<, >, &) so untrusted vendor names
 * or sender fields cannot inject spoofed links or channel mentions.
 */
export function escapeSlackMrkdwn(rawValue: unknown, maxLength = 240): string {
  return String(rawValue ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .trim()
    .slice(0, maxLength);
}

export function clampString(rawValue: unknown, maxLength: number, fallback = ""): string {
  if (typeof rawValue !== "string") return fallback;
  return rawValue.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, maxLength);
}

export function isValidEmail(rawValue: unknown): boolean {
  if (typeof rawValue !== "string") return false;
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed);
}

export function isSafeIsoDate(rawValue: unknown): boolean {
  if (typeof rawValue !== "string") return false;
  const trimmed = rawValue.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(trimmed);
}

/**
 * Returns a validated APP_URL base (HTTP/HTTPS only) or an empty string if unset.
 */
export function getSafeConfiguredAppUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
    return "";
  } catch {
    return "";
  }
}
