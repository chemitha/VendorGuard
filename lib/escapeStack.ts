"use client";

import { useEffect, useRef } from "react";

interface EscapeLayerEntry {
  id: number;
  priority: number;
  seq: number;
  onClose: () => void;
}

const stack: EscapeLayerEntry[] = [];
let nextId = 1;
let nextSeq = 1;
let listenerAttached = false;

function sortStack() {
  stack.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
}

function handleGlobalEscape(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented || stack.length === 0) return;
  const top = stack[stack.length - 1];
  e.preventDefault();
  e.stopPropagation();
  top.onClose();
}

function syncListener() {
  if (typeof window === "undefined") return;
  if (stack.length > 0 && !listenerAttached) {
    window.addEventListener("keydown", handleGlobalEscape);
    listenerAttached = true;
  } else if (stack.length === 0 && listenerAttached) {
    window.removeEventListener("keydown", handleGlobalEscape);
    listenerAttached = false;
  }
}

export function hasActiveEscapeLayer(): boolean {
  return stack.length > 0;
}

export function getTopEscapePriority(): number {
  return stack.length > 0 ? stack[stack.length - 1].priority : 0;
}

/**
 * Registers an active UI layer (modal, drawer, popover, dropdown) onto the global
 * top-to-bottom Escape key stack. Pressing Escape closes ONLY the topmost layer
 * (highest `priority`, breaking ties by most recently activated).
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
    stack.push({
      id,
      priority,
      seq,
      onClose: () => onCloseRef.current(),
    });
    sortStack();
    syncListener();

    return () => {
      const idx = stack.findIndex((entry) => entry.id === id);
      if (idx !== -1) {
        stack.splice(idx, 1);
      }
      syncListener();
    };
  }, [active, priority]);
}
