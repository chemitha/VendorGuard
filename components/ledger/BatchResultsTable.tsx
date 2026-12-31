"use client";

import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { CheckCircle2, AlertTriangle, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { BatchScannedResult } from "@/types/compliance";
import type { BatchResultFilter } from "@/components/drawers/BatchResultsDrawer";

export interface BatchResultsTableProps {
  results: BatchScannedResult[];
  onDismiss: () => void;
  onOpenDrawer?: (filter: BatchResultFilter) => void;
  isDarkMode?: boolean;
}

export function BatchResultsTable({
  results,
  onDismiss,
  onOpenDrawer,
}: BatchResultsTableProps) {
  const isVisible = Boolean(results && results.length > 0);
  const failedCount = results.filter((r) => r.status !== "VERIFIED").length;
  const passedCount = results.length - failedCount;
  const hasFailures = failedCount > 0;

  return (
    <AnimatePresence initial={false}>
      {isVisible && (
        <motion.div
          key="batch-results-strip"
          initial={{ opacity: 0, height: 0, marginBottom: 0 }}
          animate={{ opacity: 1, height: "auto", marginBottom: 16 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
        >
          <div
            className={cn(
              "glass-box px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5",
              hasFailures
                ? "border-rose-200 dark:border-rose-900/60"
                : "border-emerald-200 dark:border-emerald-900/60"
            )}
          >
            <div className="flex items-center flex-wrap gap-2 min-w-0">
              {hasFailures ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )}

              <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Batch Scan Complete
              </span>

              <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                {results.length} {results.length === 1 ? "file" : "files"}
              </span>

              {failedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenDrawer?.("failed")}
                  className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 hover:bg-rose-200/80 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-900/70 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                >
                  {failedCount} failed
                </button>
              )}

              {passedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenDrawer?.("passed")}
                  className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 hover:bg-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-900/70 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                >
                  {passedCount} passed
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              {onOpenDrawer && (
                <button
                  type="button"
                  onClick={() => onOpenDrawer(hasFailures ? "failed" : "all")}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer",
                    hasFailures
                      ? "bg-rose-600 hover:bg-rose-700 text-white dark:bg-rose-500 dark:hover:bg-rose-400 dark:text-zinc-950"
                      : "bg-slate-900 hover:bg-slate-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950"
                  )}
                >
                  <span>{hasFailures ? "Inspect failures" : "Inspect results"}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
              <button
                type="button"
                onClick={onDismiss}
                className="p-1.5 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                aria-label="Dismiss batch scan summary"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
