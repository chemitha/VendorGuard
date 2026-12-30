"use client";

export interface ActionTrailEntry {
  label: string;
  at: string;
}

const STORAGE_KEY = "taldra_action_trail";
const MAX_ENTRIES = 5;
const TRAIL_EVENT = "taldra-action-trail-change";

let memoryTrail: ActionTrailEntry[] | null = null;
let cachedSnapshot: string[] = [];

function sanitizeLabel(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 64);
}

function readTrail(): ActionTrailEntry[] {
  if (memoryTrail) return memoryTrail;
  if (typeof window === "undefined") return [];

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memoryTrail = [];
      return memoryTrail;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      memoryTrail = [];
      return memoryTrail;
    }
    memoryTrail = parsed
      .filter(
        (item): item is ActionTrailEntry =>
          Boolean(item) &&
          typeof item.label === "string" &&
          typeof item.at === "string"
      )
      .map((item) => ({ label: sanitizeLabel(item.label), at: item.at }))
      .filter((item) => item.label.length > 0)
      .slice(-MAX_ENTRIES);
    cachedSnapshot = memoryTrail.map((item) => item.label);
    return memoryTrail;
  } catch {
    memoryTrail = [];
    return memoryTrail;
  }
}

export function recordAction(label: string): void {
  if (typeof window === "undefined") return;
  const cleaned = sanitizeLabel(label);
  if (!cleaned) return;

  const current = readTrail();
  const last = current[current.length - 1];
  if (last && last.label === cleaned) {
    return;
  }

  const next = [...current, { label: cleaned, at: new Date().toISOString() }].slice(
    -MAX_ENTRIES
  );
  memoryTrail = next;
  cachedSnapshot = next.map((item) => item.label);

  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }

  window.dispatchEvent(new Event(TRAIL_EVENT));
}

export function subscribeActionTrail(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(TRAIL_EVENT, callback);
  return () => window.removeEventListener(TRAIL_EVENT, callback);
}

const EMPTY_SNAPSHOT: string[] = [];

export function getRecentActionsSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  if (memoryTrail === null) {
    readTrail();
  }
  return cachedSnapshot;
}

export function getRecentActionsServerSnapshot(): string[] {
  return EMPTY_SNAPSHOT;
}
