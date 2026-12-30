"use client";

import { useEffect, useCallback } from "react";
import { FilterType } from "@/types/compliance";
import { hasActiveEscapeLayer } from "@/lib/escapeStack";

export interface KeyboardShortcutHandlers {
  onFocusSearch?: () => void;
  onOpenIngest?: () => void;
  onToggleNotifications?: () => void;
  onToggleSettings?: () => void;
  onToggleSimulator?: () => void;
  onToggleTheme?: (e?: React.MouseEvent | KeyboardEvent) => void;
  onToggleShortcutsModal?: () => void;
  onFilterChange?: (filter: FilterType) => void;
  onClearSelection?: () => void;
  onExportCsv?: () => void;
  onEscape?: () => boolean | void; // returns true if an open modal/drawer handled the escape
  enabled?: boolean;
}

function isInputElement(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable || target.closest('[contenteditable="true"]')) return true;
  return false;
}

/**
 * Global Keyboard Shortcut Manager
 * Maps standard platform actions:
 * - 'S' or '/' -> Focus search input
 * - 'I' -> Open document ingest modal
 * - 'N' -> Toggle notifications drawer
 * - '?' or 'Shift + /' -> Display keyboard shortcuts helper modal
 * - ',' -> Open system settings modal
 * - 'M' -> Open underwriting simulator drawer
 * - 'T' -> Toggle dark / light theme
 * - 'E' -> Export CSV audit package
 * - 'X' -> Clear row selection
 * - '1' - '5' -> Cycle KPI filter presets
 * - 'Escape' -> Close open modal/drawer or blur input
 */
export function useKeyboardShortcuts({
  onFocusSearch,
  onOpenIngest,
  onToggleNotifications,
  onToggleSettings,
  onToggleSimulator,
  onToggleTheme,
  onToggleShortcutsModal,
  onFilterChange,
  onClearSelection,
  onExportCsv,
  onEscape,
  enabled = true,
}: KeyboardShortcutHandlers) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!enabled) return;

      const isTyping = isInputElement(e.target);

      // 1. ESCAPE: If any overlay/modal/drawer layer is open, let the global top-to-bottom Escape stack handle it
      if (e.key === "Escape") {
        if (hasActiveEscapeLayer()) return;
        if (isTyping && e.target instanceof HTMLElement) {
          e.target.blur();
        }
        const handled = onEscape?.();
        if (handled) {
          e.preventDefault();
        }
        return;
      }

      // 2. Ignore all single-key shortcuts when typing in inputs, textareas, selects, or while any modal/drawer/dropdown is open
      if (isTyping || hasActiveEscapeLayer()) {
        return;
      }

      // 3. Ignore if user is holding Meta (Cmd) or Ctrl or Alt
      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      // 4. Question mark (?) or Shift + / -> Show Hotkey Helper Window
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        onToggleShortcutsModal?.();
        return;
      }

      // 5. Search: '/' or 's' / 'S'
      if (e.key === "/" || e.key.toLowerCase() === "s") {
        e.preventDefault();
        onFocusSearch?.();
        return;
      }

      // 6. Ingest: 'i' / 'I'
      if (e.key.toLowerCase() === "i") {
        e.preventDefault();
        onOpenIngest?.();
        return;
      }

      // 7. Notifications: 'n' / 'N'
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        onToggleNotifications?.();
        return;
      }

      // 8. Settings: ',' (comma)
      if (e.key === ",") {
        e.preventDefault();
        onToggleSettings?.();
        return;
      }

      // 9. Simulator / Model: 'm' / 'M'
      if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        onToggleSimulator?.();
        return;
      }

      // 10. Theme toggle: 't' / 'T'
      if (e.key.toLowerCase() === "t") {
        e.preventDefault();
        onToggleTheme?.(e);
        return;
      }

      // 11. Clear selection: 'x' / 'X'
      if (e.key.toLowerCase() === "x") {
        e.preventDefault();
        onClearSelection?.();
        return;
      }

      // 12. Export CSV: 'e' / 'E'
      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        onExportCsv?.();
        return;
      }

      // 13. Numeric filter presets: '1' - '5'
      if (onFilterChange) {
        switch (e.key) {
          case "1":
            e.preventDefault();
            onFilterChange("ALL");
            break;
          case "2":
            e.preventDefault();
            onFilterChange("ACTION");
            break;
          case "3":
            e.preventDefault();
            onFilterChange("HOLD");
            break;
          case "4":
            e.preventDefault();
            onFilterChange("EXPIRING");
            break;
          case "5":
            e.preventDefault();
            onFilterChange("COMPLIANT");
            break;
          default:
            break;
        }
      }
    },
    [
      enabled,
      onEscape,
      onToggleShortcutsModal,
      onFocusSearch,
      onOpenIngest,
      onToggleNotifications,
      onToggleSettings,
      onToggleSimulator,
      onToggleTheme,
      onClearSelection,
      onExportCsv,
      onFilterChange,
    ]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);
}
