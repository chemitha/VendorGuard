"use client";

import { useEffect, useRef } from "react";

interface EscapeLayerEntry {
  id: number;
  priority: number;
  seq: number;
  onClose: () => void;
}

// Layers with priority <= 85 (modals, drawers, sheets, sidebars) receive unified Back-button history protection.
// Inline popovers/dropdowns/autocompletes (priority >= 90) skip pushing history entries.
const BACK_GUARD_MAX_PRIORITY = 85;
const HISTORY_GUARD_FLAG = "__taldraOverlayGuard";

const stack: EscapeLayerEntry[] = [];
let nextId = 1;
let nextSeq = 1;
let keyListenerAttached = false;
let popstateListenerAttached = false;
let hasHistoryGuard = false;
let guardHref: string | null = null;
let pendingProgrammaticBacks = 0;
let backCleanupQueued = false;

function sortStack() {
  stack.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
}

function getOverlayGuardEntries(): EscapeLayerEntry[] {
  return stack.filter((entry) => entry.priority <= BACK_GUARD_MAX_PRIORITY);
}

function pushOverlayGuard() {
  if (typeof window === "undefined") return;
  window.history.pushState(
    { ...(window.history.state ?? {}), [HISTORY_GUARD_FLAG]: true },
    ""
  );
  hasHistoryGuard = true;
  guardHref = window.location.href;
}

function handleGlobalEscape(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented || stack.length === 0) return;
  const top = stack[stack.length - 1];
  e.preventDefault();
  e.stopPropagation();
  top.onClose();
}

function handleGlobalPopstate() {
  if (pendingProgrammaticBacks > 0) {
    pendingProgrammaticBacks -= 1;
    return;
  }

  const guardEntries = getOverlayGuardEntries();
  if (guardEntries.length === 0) {
    hasHistoryGuard = false;
    guardHref = null;
    return;
  }

  const prevHref = guardHref;
  hasHistoryGuard = false;
  guardHref = null;

  const top = guardEntries[guardEntries.length - 1];
  // Re-push immediately when lower guarded layers remain open so a second Back press closes them next.
  if (guardEntries.length > 1 && prevHref && window.location.href === prevHref) {
    pushOverlayGuard();
  }

  top.onClose();

  // If the top layer stayed open (e.g., blocked by an unsaved-changes confirm) on the same URL, restore guard.
  if (prevHref) {
    queueMicrotask(() => {
      if (
        typeof window !== "undefined" &&
        !hasHistoryGuard &&
        getOverlayGuardEntries().length > 0 &&
        window.location.href === prevHref
      ) {
        pushOverlayGuard();
      }
    });
  }
}

function syncListeners() {
  if (typeof window === "undefined") return;
  if (stack.length > 0 && !keyListenerAttached) {
    window.addEventListener("keydown", handleGlobalEscape);
    keyListenerAttached = true;
  } else if (stack.length === 0 && keyListenerAttached) {
    window.removeEventListener("keydown", handleGlobalEscape);
    keyListenerAttached = false;
  }

  if (!popstateListenerAttached) {
    window.addEventListener("popstate", handleGlobalPopstate);
    popstateListenerAttached = true;
  }
}

function syncHistoryGuardAfterUnmount() {
  if (typeof window === "undefined" || backCleanupQueued) return;
  if (getOverlayGuardEntries().length === 0 && hasHistoryGuard) {
    backCleanupQueued = true;
    queueMicrotask(() => {
      backCleanupQueued = false;
      if (
        typeof window !== "undefined" &&
        getOverlayGuardEntries().length === 0 &&
        hasHistoryGuard
      ) {
        const sameUrl = guardHref !== null && window.location.href === guardHref;
        hasHistoryGuard = false;
        guardHref = null;
        const currentState = window.history.state as Record<string, unknown> | null;
        // Only pop the synthetic guard entry if we are still on the exact URL where it was pushed
        // and it is still the active history entry, so real route navigation is never cancelled.
        if (sameUrl && currentState?.[HISTORY_GUARD_FLAG] === true) {
          pendingProgrammaticBacks += 1;
          window.history.back();
        }
      }
    });
  }
}

/**
 * Call immediately before navigating to another route from inside an overlay/drawer/sheet
 * so unmounting the overlay never triggers a synthetic `history.back()` that cancels navigation.
 */
export function consumeOverlayHistoryOnNavigation(): void {
  hasHistoryGuard = false;
  guardHref = null;
}

export function hasActiveEscapeLayer(): boolean {
  return stack.length > 0;
}

export function getTopEscapePriority(): number {
  return stack.length > 0 ? stack[stack.length - 1].priority : 0;
}

/**
 * Registers an active UI layer (modal, drawer, sheet, popover, dropdown) onto the global
 * top-to-bottom Escape & browser Back-button stack. Pressing Escape closes ONLY the topmost layer
 * (highest `priority`, breaking ties by most recently activated). Layers with `priority <= 85`
 * also push a single shared history guard so pressing Back closes only the topmost overlay
 * instead of exiting the app.
 */
export function useEscapeLayer(
  active: boolean,
  onClose: () => void,
  priority = 50
) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!active) return;

    const id = nextId++;
    const seq = nextSeq++;
    const isGuarded = priority <= BACK_GUARD_MAX_PRIORITY;
    stack.push({
      id,
      priority,
      seq,
      onClose: () => onCloseRef.current(),
    });
    sortStack();
    syncListeners();

    if (isGuarded && !hasHistoryGuard) {
      pushOverlayGuard();
    }

    return () => {
      const idx = stack.findIndex((entry) => entry.id === id);
      if (idx !== -1) {
        stack.splice(idx, 1);
      }
      syncListeners();
      if (isGuarded) {
        syncHistoryGuardAfterUnmount();
      }
    };
  }, [active, priority]);
}
