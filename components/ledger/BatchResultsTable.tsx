"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { BatchScannedResult } from "@/types/compliance";

export interface BatchResultsTableProps {
  results: BatchScannedResult[];
  onDismiss: () => void;
  isDarkMode?: boolean;
}

export function BatchResultsTable({
  results,
  onDismiss,
  isDarkMode = true,
}: BatchResultsTableProps) {
  const [cachedResults, setCachedResults] = useState<BatchScannedResult[]>(results);

  if (results && results.length > 0 && cachedResults !== results) {
    setCachedResults(results);
  }

  const isVisible = Boolean(results && results.length > 0);
  const displayResults = isVisible ? results : cachedResults;

  return (
    <AnimatePresence
      initial={false}
      onExitComplete={() => {
        if (!results || results.length === 0) setCachedResults([]);
      }}
    >
      {isVisible && displayResults.length > 0 && (
        <motion.div
          key="batch-results-table"
          initial={{ opacity: 0, height: 0, marginBottom: 0 }}
          animate={{ opacity: 1, height: "auto", marginBottom: 24 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
        >
          <div className="glass-box p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-800/40">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <h3 className="font-semibold text-xs sm:text-sm uppercase tracking-wider text-slate-800 dark:text-zinc-100">
                  Batch Ingestion Audit Log ({displayResults.length} Files Processed)
                </h3>
              </div>
              <button
                onClick={onDismiss}
                className="text-xs font-mono text-zinc-400 hover:text-white cursor-pointer"
              >
                Dismiss ×
              </button>
            </div>

            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="text-zinc-500 font-mono border-b border-zinc-800/30 text-[11px]">
                    <th className="py-2 px-3">File Name</th>
                    <th className="py-2 px-3">Detected Entity</th>
                    <th className="py-2 px-3 text-center">Doc Type</th>
                    <th className="py-2 px-3">Underwriting Extraction Details</th>
                    <th className="py-2 px-3 text-center">Status</th>
                    <th className="py-2 px-3 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/20">
                  {displayResults.map((res, i) => {
                    const isRejected = res.status === "REJECTED";
                    const isVerified = res.status === "VERIFIED";

                    return (
                      <tr
                        key={`res-${i}`}
                        className={cn(
                          "transition-colors",
                          isRejected
                            ? isDarkMode ? "bg-rose-950/15" : "bg-rose-50/40"
                            : isDarkMode ? "hover:bg-white/[0.02]" : "hover:bg-black/[0.015]"
                        )}
                      >
                        <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-300">
                          <div className="flex items-center gap-1.5">
                            <FileText
                              className={cn(
                                "w-3.5 h-3.5 shrink-0",
                                isRejected ? "text-rose-500" : "text-zinc-400"
                              )}
                            />
                            <span className="truncate max-w-[170px]" title={res.fileName}>
                              {res.fileName}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-zinc-100">
                          <div>{res.vendorName}</div>
                          {isRejected && (
                            <span className="block text-[10px] font-mono text-rose-500 font-bold uppercase">
                              [{res.refusalCategory || "UNACCEPTABLE"}]
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                            {res.docType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-300 max-w-[280px]">
                          <div className="truncate" title={res.details}>
                            {res.details}
                          </div>
                          {res.demandAction && (
                            <div className="text-[10px] text-rose-400 truncate mt-0.5" title={res.demandAction}>
                              Required: {res.demandAction}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={cn(
                              isVerified && "chip-ok",
                              res.status === "EXPIRED" && "chip-warn",
                              (isRejected || res.status === "INCOMPLETE") && "chip-danger"
                            )}
                          >
                            {res.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[11px]">
                          <span
                            className={
                              (res.confidenceScore ?? 0) >= 85
                                ? "text-emerald-500 font-semibold"
                                : "text-rose-500 font-bold"
                            }
                          >
                            {res.confidenceScore ?? 75}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
