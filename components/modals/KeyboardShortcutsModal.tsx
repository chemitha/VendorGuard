"use client";

import React, { useState, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Keyboard,
  X,
  Search,
  FileUp,
  Bell,
  Settings,
  SlidersHorizontal,
  SunMoon,
  Download,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Clock,
  Command,
  Check,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { EmojiInput } from "@/components/ui/EmojiInput";
import { BottomSheet } from "@/components/ui/BottomSheet";

export interface ShortcutItem {
  id: string;
  keys: string[];
  label: string;
  description: string;
  category: "Navigation" | "Actions" | "Text Formatting" | "Filter Presets";
  icon: React.ElementType;
  action?: () => void;
}

export interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode?: boolean;
  onActionTrigger?: (actionId: string) => void;
}

export function KeyboardShortcutsModal({
  isOpen,
  onClose,
  isDarkMode = false,
  onActionTrigger,
}: KeyboardShortcutsModalProps) {
  const [filterQuery, setFilterQuery] = useState("");

  const handleClose = useCallback(() => {
    setFilterQuery("");
    onClose();
  }, [onClose]);

  // Close on Escape key (topmost layer)
  useEscapeLayer(isOpen, handleClose, 75);

  const shortcuts: ShortcutItem[] = [
    // Navigation
    {
      id: "search",
      keys: ["/", "S"],
      label: "Search Ledger",
      description: "Focus search input to filter vendors by name, EIN, or email",
      category: "Navigation",
      icon: Search,
    },
    {
      id: "ingest",
      keys: ["I"],
      label: "Ingest Documents",
      description: "Open the inbound document dropzone and AI parsing modal",
      category: "Navigation",
      icon: FileUp,
    },
    {
      id: "notifications",
      keys: ["N"],
      label: "Activity & Alerts",
      description: "Toggle notifications drawer with compliance audit history",
      category: "Navigation",
      icon: Bell,
    },
    {
      id: "settings",
      keys: [","],
      label: "System Settings",
      description: "Configure underwriting rules, tolerance margins, and webhooks",
      category: "Navigation",
      icon: Settings,
    },
    {
      id: "simulator",
      keys: ["M"],
      label: "Underwriting Simulator",
      description: "Open sandbox drawer to test synthetic policy scenarios",
      category: "Navigation",
      icon: SlidersHorizontal,
    },
    {
      id: "theme",
      keys: ["T"],
      label: "Toggle Theme",
      description: "Switch between Obsidian dark and Slate light visual modes",
      category: "Navigation",
      icon: SunMoon,
    },
    {
      id: "help",
      keys: ["?"],
      label: "Keyboard Shortcuts",
      description: "Open this keyboard shortcuts cheat sheet helper window",
      category: "Navigation",
      icon: Keyboard,
    },

    // Actions
    {
      id: "save-settings",
      keys: ["Ctrl + Enter"],
      label: "Save Configuration",
      description: "Save pending changes while System Settings is open",
      category: "Actions",
      icon: Check,
    },
    {
      id: "export",
      keys: ["E"],
      label: "Export CSV Ledger",
      description: "Download verified audit archive dossier with all vendor records",
      category: "Actions",
      icon: Download,
    },
    {
      id: "clear-selection",
      keys: ["X"],
      label: "Clear Row Selection",
      description: "Deselect all checked vendor rows across the current view",
      category: "Actions",
      icon: X,
    },
    {
      id: "escape",
      keys: ["Esc"],
      label: "Close or Dismiss",
      description: "Close active modal, drawer, or blur the search input",
      category: "Actions",
      icon: Command,
    },

    // Text Formatting (Email Editors)
    {
      id: "format-bold",
      keys: ["Ctrl + B"],
      label: "Bold Text",
      description: "Toggle bold formatting on selected email text",
      category: "Text Formatting",
      icon: Bold,
    },
    {
      id: "format-italic",
      keys: ["Ctrl + I"],
      label: "Italic Text",
      description: "Toggle italic formatting on selected email text",
      category: "Text Formatting",
      icon: Italic,
    },
    {
      id: "format-underline",
      keys: ["Ctrl + U"],
      label: "Underline Text",
      description: "Toggle underline formatting on selected email text",
      category: "Text Formatting",
      icon: Underline,
    },
    {
      id: "format-strike",
      keys: ["Ctrl + Shift + S"],
      label: "Strikethrough Text",
      description: "Toggle strikethrough formatting on selected email text",
      category: "Text Formatting",
      icon: Strikethrough,
    },
    {
      id: "format-code",
      keys: ["Ctrl + E"],
      label: "Monospace / Code",
      description: "Toggle inline monospace formatting on selected email text",
      category: "Text Formatting",
      icon: Code,
    },

    // Filter Presets
    {
      id: "filter-all",
      keys: ["1"],
      label: "All Vendors",
      description: "Switch view to show all registered enterprise accounts",
      category: "Filter Presets",
      icon: Filter,
    },
    {
      id: "filter-attention",
      keys: ["2"],
      label: "Needs Attention",
      description: "Show accounts with pending underwriting exceptions or hold notices",
      category: "Filter Presets",
      icon: AlertTriangle,
    },
    {
      id: "filter-hold",
      keys: ["3"],
      label: "Payment Freeze",
      description: "Show accounts with active AP holds blocking payment disbursement",
      category: "Filter Presets",
      icon: Lock,
    },
    {
      id: "filter-expiring",
      keys: ["4"],
      label: "Expiring Policies",
      description: "Show accounts whose insurance endorsements expire within 30 days",
      category: "Filter Presets",
      icon: Clock,
    },
    {
      id: "filter-compliant",
      keys: ["5"],
      label: "Verified Compliant",
      description: "Show accounts with clean underwriting clearance and approved AP",
      category: "Filter Presets",
      icon: CheckCircle2,
    },
  ];

  const filteredShortcuts = shortcuts.filter(
    (s) =>
      s.label.toLowerCase().includes(filterQuery.toLowerCase()) ||
      s.description.toLowerCase().includes(filterQuery.toLowerCase()) ||
      s.keys.some((k) => k.toLowerCase().includes(filterQuery.toLowerCase())) ||
      s.category.toLowerCase().includes(filterQuery.toLowerCase())
  );

  const categories: Array<ShortcutItem["category"]> = [
    "Navigation",
    "Actions",
    "Text Formatting",
    "Filter Presets",
  ];

  return (
    <BottomSheet
      open={isOpen}
      onClose={handleClose}
      ariaLabel="Keyboard Shortcuts"
      zIndexClass="z-75"
      maxWidthClass="sm:max-w-xl"
      heightClassName="max-h-[88dvh] sm:max-h-[85vh]"
      surfaceClassName={cn(
        "transition-colors duration-200",
        isDarkMode
          ? "bg-[#16171d] border-zinc-800 text-zinc-100 shadow-black/90"
          : "bg-white border-slate-200 text-slate-900 shadow-slate-300/60"
      )}
    >
            {/* Header with Title and Quick Filter */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-zinc-800/80 shrink-0">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 transition-colors",
                      isDarkMode
                        ? "bg-zinc-900 border-zinc-700 text-zinc-200"
                        : "bg-slate-100 border-slate-200 text-slate-800"
                    )}
                  >
                    <Keyboard className="w-4 h-4" />
                  </div>
                  <div>
                    <h2
                      id="shortcuts-modal-title"
                      className="font-semibold text-sm sm:text-base text-slate-900 dark:text-zinc-100 tracking-tight leading-none"
                    >
                      Keyboard Shortcuts
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                      Quickly navigate and execute common compliance actions
                    </p>
                  </div>
                </div>

                {/* Close Button with ESC badge */}
                <div className="flex items-center gap-1.5">
                  <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-mono font-medium rounded border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400">
                    ESC
                  </kbd>
                  <button
                    onClick={handleClose}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-400 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                    title="Close Shortcuts Window"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* In-Modal Filter Input */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                <EmojiInput
                  type="text"
                  placeholder="Filter shortcuts (e.g. search, ingest, export, 1)..."
                  value={filterQuery}
                  onValueChange={setFilterQuery}
                  className={cn(
                    "w-full pl-9 pr-8 py-1.5 text-xs rounded-xl border transition-all focus:outline-none",
                    isDarkMode
                      ? "bg-zinc-900/60 border-zinc-800 text-zinc-100 placeholder-zinc-500 focus:border-zinc-600 focus:bg-zinc-900"
                      : "bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:bg-white"
                  )}
                />
                {filterQuery && (
                  <button
                    onClick={() => setFilterQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Shortcut Groups */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs">
              {filteredShortcuts.length === 0 ? (
                <div className="py-8 text-center text-slate-400 dark:text-zinc-500 font-mono text-xs">
                  No matching shortcuts found for &quot;{filterQuery}&quot;
                </div>
              ) : (
                categories.map((category) => {
                  const items = filteredShortcuts.filter((s) => s.category === category);
                  if (items.length === 0) return null;

                  return (
                    <div key={category} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-slate-400 dark:text-zinc-500">
                          {category}
                        </span>
                        <div className="flex-1 h-px bg-slate-100 dark:bg-zinc-800/80" />
                      </div>

                      <div className="grid grid-cols-1 gap-1.5">
                        {items.map((item, itemIdx) => {
                          const IconComponent = item.icon;
                          return (
                            <div
                              key={`${item.id}-${itemIdx}`}
                              onClick={() => {
                                if (onActionTrigger) {
                                  onActionTrigger(item.id);
                                  handleClose();
                                }
                              }}
                              className={cn(
                                "flex items-center justify-between p-2 sm:p-2.5 rounded-xl border transition-all duration-150 group",
                                onActionTrigger && "cursor-pointer",
                                isDarkMode
                                  ? "bg-zinc-900/40 border-zinc-800/70 hover:bg-zinc-900 hover:border-zinc-700"
                                  : "bg-slate-50/70 border-slate-200/80 hover:bg-slate-100 hover:border-slate-300"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pr-3">
                                <div
                                  className={cn(
                                    "w-6 h-6 rounded-md flex items-center justify-center shrink-0 border transition-colors",
                                    isDarkMode
                                      ? "bg-zinc-800/80 border-zinc-700/80 text-zinc-300 group-hover:text-white"
                                      : "bg-white border-slate-200 text-slate-600 group-hover:text-slate-900 shadow-2xs"
                                  )}
                                >
                                  <IconComponent className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <span className="font-medium text-slate-900 dark:text-zinc-100 block truncate">
                                    {item.label}
                                  </span>
                                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 block truncate">
                                    {item.description}
                                  </span>
                                </div>
                              </div>

                              {/* Keys Badge Group */}
                              <div className="flex items-center gap-1 shrink-0">
                                {item.keys.map((key, idx) => (
                                  <React.Fragment key={`${item.id}-${key}-${idx}`}>
                                    {idx > 0 && (
                                      <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono px-0.5">
                                        or
                                      </span>
                                    )}
                                    <kbd
                                      className={cn(
                                        "inline-flex items-center justify-center min-w-[24px] h-[24px] px-1.5 font-mono text-[11px] font-bold rounded border shadow-2xs transition-colors",
                                        isDarkMode
                                          ? "bg-zinc-800 border-zinc-700 text-zinc-100 group-hover:border-zinc-600"
                                          : "bg-white border-slate-300 text-slate-800 group-hover:border-slate-400"
                                      )}
                                    >
                                      {key}
                                    </kbd>
                                  </React.Fragment>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
    </BottomSheet>
  );
}
