import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Formats any date string or ISO timestamp into a human-readable relative timestamp (e.g. '2m ago', '1h ago', '3d ago').
 */
export function formatRelativeTimestamp(timestampStr?: string): string {
  if (!timestampStr) return "just now";

  // If already relative, return as is
  if (/\bago\b/i.test(timestampStr) || /just now/i.test(timestampStr)) {
    return timestampStr;
  }

  // Normalize 'YYYY-MM-DD HH:mm:ss' to ISO
  const normalized =
    timestampStr.includes(" ") && !timestampStr.includes("T")
      ? timestampStr.replace(" ", "T")
      : timestampStr;

  const date = new Date(normalized);
  if (isNaN(date.getTime())) {
    return timestampStr;
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  // If timestamp is slightly in future or less than 45 seconds ago
  if (diffMs < 45 * 1000) {
    return "just now";
  }

  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);

  if (diffMin < 60) {
    return `${Math.max(1, diffMin)}m ago`;
  }
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  if (diffWeeks < 4) {
    return `${diffWeeks}w ago`;
  }
  if (diffMonths < 12) {
    return `${diffMonths}mo ago`;
  }
  return `${diffYears}y ago`;
}

/**
 * Formats a timestamp into a full readable date string for tooltips.
 */
export function formatFullDateTime(timestampStr?: string): string {
  if (!timestampStr) return "";
  const normalized =
    timestampStr.includes(" ") && !timestampStr.includes("T")
      ? timestampStr.replace(" ", "T")
      : timestampStr;
  const date = new Date(normalized);
  if (isNaN(date.getTime())) return timestampStr;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
