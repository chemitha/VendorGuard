"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  X,
  Layers,
  RotateCcw,
  Download,
  Package,
  Send,
  Lock,
  Unlock,
  History,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { EmojiInput } from "@/components/ui/EmojiInput";
import { ActionButton } from "@/components/ui/ActionButton";
import { Tooltip } from "@/components/ui/Tooltip";
import { HoldConfirmButton } from "@/components/ui/HoldConfirmButton";
import { useEscapeLayer } from "@/lib/escapeStack";
import { RecentSearchItem } from "@/types/compliance";

export interface LedgerToolbarProps {
  search: string;
  onSearchChange: (search: string) => void;
  matchingResultCount?: number;
  recentSearches?: RecentSearchItem[];
  onCommitSearch?: (query: string) => void;
  onSelectRecentSearch?: (query: string) => void;
  onRemoveRecentSearch?: (query: string) => void;
  onClearRecentSearches?: () => void;
  selectedVendorIds: Set<string>;
  onBulkNotice: () => void;
  onBulkHold: () => void;
  onBulkRelease: () => void;
  onClearSelection: () => void;
  onOpenSimulator: () => void;
  onResetBenchmark: () => void;
  onExportCsv: () => void;
  onExportAuditPackage: () => void;
  isDarkMode?: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function LedgerToolbar({
  search,
  onSearchChange,
  matchingResultCount = 0,
  recentSearches = [],
  onCommitSearch,
  onSelectRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  selectedVendorIds,
  onBulkNotice,
  onBulkHold,
  onBulkRelease,
  onClearSelection,
  onOpenSimulator,
  onResetBenchmark,
  onExportCsv,
  onExportAuditPackage,
  isDarkMode = false,
  searchInputRef,
}: LedgerToolbarProps) {
  const selectionCount = selectedVendorIds.size;
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const searchWrapperRef = useRef<HTMLDivElement>(null);

  const visibleRecentSearches = useMemo(() => {
    const trimmed = search.trim().toLowerCase();
    if (!trimmed) return recentSearches;
    return recentSearches.filter((item) => {
      const q = item.query.toLowerCase();
      return q.includes(trimmed) && q !== trimmed;
    });
  }, [recentSearches, search]);

  const isDropdownOpen = isSearchFocused && visibleRecentSearches.length > 0;

  useEscapeLayer(isDropdownOpen, () => {
    setIsSearchFocused(false);
    setHighlightedIndex(-1);
  }, 85);

  useEffect(() => {
    if (!isSearchFocused) return;
    const handlePointerDownOutside = (e: MouseEvent | TouchEvent) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(e.target as Node)
      ) {
        setIsSearchFocused(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener("mousedown", handlePointerDownOutside);
    document.addEventListener("touchstart", handlePointerDownOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handlePointerDownOutside);
      document.removeEventListener("touchstart", handlePointerDownOutside);
    };
  }, [isSearchFocused]);

  const handleSelectSuggestion = (query: string) => {
    if (onSelectRecentSearch) {
      onSelectRecentSearch(query);
    } else {
      onSearchChange(query);
    }
    setIsSearchFocused(false);
    setHighlightedIndex(-1);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && visibleRecentSearches.length > 0) {
      e.preventDefault();
      setIsSearchFocused(true);
      setHighlightedIndex((prev) =>
        prev < visibleRecentSearches.length - 1 ? prev + 1 : 0
      );
      return;
    }
    if (e.key === "ArrowUp" && isDropdownOpen && visibleRecentSearches.length > 0) {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : visibleRecentSearches.length - 1
      );
      return;
    }
    if (e.key === "Enter") {
      if (
        isDropdownOpen &&
        highlightedIndex >= 0 &&
        highlightedIndex < visibleRecentSearches.length
      ) {
        e.preventDefault();
        handleSelectSuggestion(visibleRecentSearches[highlightedIndex].query);
        return;
      }
      const trimmed = search.trim();
      if (trimmed.length > 0 && matchingResultCount > 0) {
        onCommitSearch?.(trimmed);
        setIsSearchFocused(false);
        setHighlightedIndex(-1);
      }
      return;
    }
    if (e.key === "Tab") {
      setIsSearchFocused(false);
      setHighlightedIndex(-1);
    }
  };

  return (
    <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
      {/* Search Input with specular glass styling & Recent Searches dropdown */}
      <div ref={searchWrapperRef} className="relative flex-1 max-w-md">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
        <EmojiInput
          inputRef={searchInputRef}
          type="search"
          name="vendor-ledger-search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          data-form-type="other"
          data-lpignore="true"
          data-1p-ignore="true"
          role="combobox"
          aria-controls="recent-searches-listbox"
          placeholder="Search vendors by name, EIN, or email..."
          value={search}
          onValueChange={(val) => {
            onSearchChange(val);
            setIsSearchFocused(true);
            setHighlightedIndex(-1);
          }}
          onFocus={() => {
            setIsSearchFocused(true);
            setHighlightedIndex(-1);
          }}
          onClick={() => {
            if (!isSearchFocused) {
              setIsSearchFocused(true);
              setHighlightedIndex(-1);
            }
          }}
          onBlur={() => {
            const trimmed = search.trim();
            if (trimmed.length >= 2 && matchingResultCount > 0) {
              onCommitSearch?.(trimmed);
            }
          }}
          onKeyDown={handleSearchKeyDown}
          aria-expanded={isDropdownOpen}
          aria-autocomplete="list"
          className={cn(
            "w-full pl-9 pr-14 py-2 text-xs rounded-full border transition-all focus:outline-none [&::-webkit-search-decoration]:appearance-none [&::-webkit-search-cancel-button]:appearance-none",
            "bg-white/80 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:bg-white dark:bg-zinc-900/60 dark:border-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-zinc-600 dark:focus:bg-zinc-900"
          )}
        />
        {search ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onSearchChange("");
              setHighlightedIndex(-1);
              setIsSearchFocused(true);
              searchInputRef?.current?.focus();
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
            title="Clear search"
          >
            <X className="w-3 h-3" />
          </button>
        ) : (
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 dark:text-zinc-500 rounded border border-slate-200/90 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/80 pointer-events-none shadow-2xs">
            /
          </kbd>
        )}

        {/* Recent Searches Dropdown (Last 5 successful queries) */}
        <AnimatePresence>
          {isDropdownOpen && (
            <motion.div
              key="recent-searches-dropdown"
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              id="recent-searches-listbox"
              role="listbox"
              aria-label="Recent vendor searches"
              className={cn(
                "absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-xl border p-1.5 backdrop-blur-xl shadow-2xl",
                "bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/60 dark:bg-[#121318]/95 dark:border-zinc-800 dark:text-zinc-200 dark:shadow-black/80"
              )}
            >
              <div className="flex items-center justify-between px-2 py-1 mb-0.5 border-b border-slate-100 dark:border-zinc-800/80">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  <History className="w-3 h-3 shrink-0" />
                  <span>Recent Searches</span>
                </div>
                {onClearRecentSearches && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onClearRecentSearches();
                      setHighlightedIndex(-1);
                    }}
                    className="text-[10px] font-mono text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-0.5 pt-0.5">
                {visibleRecentSearches.map((item, idx) => {
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <div
                      key={item.query.toLowerCase()}
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelectSuggestion(item.query)}
                      className={cn(
                        "group flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors",
                        isHighlighted
                          ? "bg-slate-100 text-slate-900 dark:bg-zinc-800/80 dark:text-white"
                          : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-white"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" />
                        <span className="truncate font-medium">{item.query}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 tabular-nums">
                          {item.count} {item.count === 1 ? "match" : "matches"}
                        </span>
                        {onRemoveRecentSearch && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveRecentSearch(item.query);
                            }}
                            title={`Remove "${item.query}" from recent searches`}
                            aria-label={`Remove ${item.query} from recent searches`}
                            className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Action Buttons Toolbar (Black & White mainly, no blue) */}
      <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
        {/* Bulk Selection Bar when rows are checked - Sticky Floating Bottom Bar */}
        <AnimatePresence>
          {selectionCount > 0 && (
            <motion.div
              initial={{ y: 60, opacity: 0, scale: 0.95 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 60, opacity: 0, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              className={cn(
                "fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-40",
                "inline-flex items-center gap-1.5 sm:gap-2 p-1.5 px-2.5 sm:px-3 rounded-full max-w-[calc(100vw-1rem)] overflow-x-auto no-scrollbar",
                "bg-[#16171d]/95 text-[11px] sm:text-xs text-zinc-200 shadow-2xl backdrop-blur-xl border border-zinc-700/80",
                "shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.18)]"
              )}
            >
              <div className="flex items-center gap-1.5 sm:gap-2 pr-0.5 sm:pr-1 font-mono font-semibold text-emerald-400 whitespace-nowrap shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span>{selectionCount} selected</span>
              </div>
              <div className="h-4 w-px bg-zinc-700/80 shrink-0" aria-hidden="true" />
              <button
                onClick={onBulkNotice}
                title="Dispatch renewal notice to selected vendors"
                className="px-2.5 sm:px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-medium flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors border border-white/10 active:scale-95 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>Notice</span>
              </button>
              <HoldConfirmButton
                onConfirm={onBulkHold}
                holdDurationMs={1500}
                tone="rose"
                icon={<Lock className="w-3.5 h-3.5 shrink-0" />}
                label="Hold"
                holdingLabel="Hold..."
                confirmedLabel="Held"
                title="Apply payment hold to selected vendors"
                className="px-2.5 sm:px-3 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-medium flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors border border-rose-500/30 whitespace-nowrap shrink-0"
                fillClassName="bg-rose-500/45"
              />
              <button
                onClick={onBulkRelease}
                title="Release payment hold for selected vendors"
                className="px-2.5 sm:px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-medium flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors border border-emerald-500/30 active:scale-95 whitespace-nowrap shrink-0"
              >
                <Unlock className="w-3.5 h-3.5 shrink-0" />
                <span>Release</span>
              </button>
              <div className="h-4 w-px bg-zinc-700/80 shrink-0" aria-hidden="true" />
              <button
                onClick={onClearSelection}
                title="Clear selection"
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sandbox Simulator Trigger (Rich interactive Tooltip with quick-launch action) */}
        <Tooltip
          title="Compliance Simulator"
          description="Safely test policy renewals, lapses, W-9 verifications, and automatic payment holds on any vendor."
          actions={[{ label: "Open Simulator", onClick: onOpenSimulator, variant: "primary" }]}
        >
          <button
            type="button"
            onClick={onOpenSimulator}
            aria-label="Open Sandbox Compliance Simulator"
            className="pill-btn pill-btn-glass text-xs group shrink-0 w-9 h-9 p-0! gap-0! justify-center sm:w-auto sm:h-auto sm:px-4! sm:py-2.25! sm:gap-2!"
          >
            <Layers className="w-3.5 h-3.5 shrink-0 text-slate-800 dark:text-zinc-100 group-hover:text-black dark:group-hover:text-white transition-colors" />
            <span className="hidden sm:inline font-medium text-slate-800 dark:text-zinc-100 group-hover:text-black dark:group-hover:text-white">Simulator</span>
          </button>
        </Tooltip>

        {/* Reset Benchmark (Single click - harmless filter/view reset) */}
        <Tooltip content="Reset ledger to benchmark 148 dataset">
          <button
            type="button"
            onClick={onResetBenchmark}
            aria-label="Reset vendor ledger"
            className="pill-btn pill-btn-glass text-xs group shrink-0 w-9 h-9 p-0! gap-0! justify-center sm:w-auto sm:h-auto sm:px-4! sm:py-2.25! sm:gap-2!"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0 text-slate-800 dark:text-zinc-100 group-hover:text-black dark:group-hover:text-white transition-colors" />
            <span className="hidden md:inline font-medium text-slate-800 dark:text-zinc-100 group-hover:text-black dark:group-hover:text-white">Reset</span>
          </button>
        </Tooltip>

        {/* CSV Export */}
        <Tooltip content="Export vendor ledger to CSV" shortcut="E">
          <ActionButton
            onClick={onExportCsv}
            icon={<Download className="w-3.5 h-3.5 shrink-0 text-slate-800 dark:text-zinc-100 group-hover:text-black dark:group-hover:text-white transition-colors" />}
            label="CSV"
            loadingLabel="CSV..."
            successLabel="Done"
            labelClassName="font-medium text-slate-800 dark:text-zinc-100 group-hover:text-black dark:group-hover:text-white"
            className="pill-btn pill-btn-glass text-xs! group shrink-0 h-9 px-3! py-0! gap-1.5! sm:h-auto sm:px-4! sm:py-2.25! sm:gap-2! whitespace-nowrap"
          />
        </Tooltip>

        {/* Audit Package (Solid black/white capsule CTA; expands smoothly on mobile with zero wrap/jump) */}
        <Tooltip content="Export full compliance audit package" align="end" className="flex-1 sm:flex-initial min-w-0">
          <ActionButton
            onClick={onExportAuditPackage}
            icon={<Package className="w-3.5 h-3.5 shrink-0" />}
            label="Audit Package"
            loadingLabel="Exporting..."
            successLabel="Exported"
            labelClassName="font-semibold truncate"
            className="pill-btn pill-btn-solid text-xs! font-semibold group w-full sm:w-auto justify-center h-9 px-3! py-0! gap-1.5! sm:h-auto sm:px-4! sm:py-2.25! sm:gap-2! min-w-0 whitespace-nowrap"
          />
        </Tooltip>
      </div>
    </section>
  );
}
