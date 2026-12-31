"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  FileText,
  X,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronRight,
  ArrowLeft,
  FolderOpen,
  FileUp,
  Mail,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Sparkles,
  FileCheck2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { useSwipeRightToClose } from "@/components/ui/useSwipeRightToClose";
import { BatchScannedResult, Vendor } from "@/types/compliance";

export type BatchResultFilter = "all" | "failed" | "passed";

export interface BatchResultsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  results: BatchScannedResult[];
  initialFilter?: BatchResultFilter;
  vendors: Vendor[];
  onDismissAll: () => void;
  onOpenVendor: (vendorId: string) => void;
  onReupload: () => void;
  onOpenNotice?: (vendor: Vendor, docType: string) => void;
  isDarkMode?: boolean;
}

function isPassedResult(res: BatchScannedResult): boolean {
  return res.status === "VERIFIED";
}

function formatCoverageAmount(amount: number): string {
  if (!amount || amount <= 0) return "Not detected";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function findMatchingVendor(res: BatchScannedResult, vendors: Vendor[]): Vendor | undefined {
  const raw = res.vendorName?.trim().toLowerCase();
  if (!raw || raw.includes("unverified")) return undefined;
  return (
    vendors.find((v) => v.name.trim().toLowerCase() === raw) ||
    vendors.find(
      (v) =>
        v.name.trim().toLowerCase().includes(raw) ||
        raw.includes(v.name.trim().toLowerCase())
    )
  );
}

function getRemediationSteps(res: BatchScannedResult): string[] {
  const steps: string[] = [];
  if (res.demandAction?.trim()) {
    steps.push(res.demandAction.trim());
  }

  const combinedText = `${res.refusalCategory || ""} ${res.refusalReason || ""} ${res.details || ""}`.toLowerCase();

  if (res.status === "REJECTED") {
    if (/word|spreadsheet|screenshot|format|corrupt|unrecognized/.test(combinedText)) {
      steps.push("Export or obtain the official document as a clean vector PDF or certified carrier scan (up to 15 MB).");
      steps.push("Avoid screenshots, cropped photos, spreadsheets, or editable Word files.");
    } else {
      steps.push("Verify the uploaded file is an authentic, complete compliance document matching the vendor entity.");
    }
    steps.push("Re-upload the corrected file using the button below to re-run verification.");
  } else if (res.status === "EXPIRED") {
    steps.push("Keep disbursements on hold until a renewed policy with a future expiration date is verified.");
    steps.push("Send a cure notice requesting the updated Certificate of Insurance (ACORD 25).");
  } else if (res.status === "INCOMPLETE") {
    if (/tin|ein|w-9|w9/.test(combinedText)) {
      steps.push("Request a completed IRS Form W-9 showing the legal entity name and valid TIN/EIN.");
    }
    if (/sign/.test(combinedText) || !res.isSigned) {
      steps.push("Confirm all required signature lines and dates are filled in before re-uploading.");
    }
    steps.push("Re-upload all pages together as a single readable PDF.");
  }

  // Deduplicate while preserving order
  return Array.from(new Set(steps));
}

function getStatusVisuals(status: BatchScannedResult["status"]) {
  if (status === "VERIFIED") {
    return {
      label: "Passed",
      Icon: CheckCircle2,
      iconColor: "text-emerald-600 dark:text-emerald-400",
      cardSurface:
        "bg-emerald-50/60 border-emerald-200 dark:bg-emerald-950/25 dark:border-emerald-900/50",
      rowHover:
        "hover:border-emerald-300 dark:hover:border-emerald-800/80 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/15",
      chipClass: "chip-ok",
    };
  }
  if (status === "REJECTED") {
    return {
      label: "Rejected",
      Icon: XCircle,
      iconColor: "text-rose-600 dark:text-rose-400",
      cardSurface:
        "bg-rose-50/70 border-rose-200 dark:bg-rose-950/25 dark:border-rose-900/50",
      rowHover:
        "hover:border-rose-300 dark:hover:border-rose-800/80 hover:bg-rose-50/40 dark:hover:bg-rose-950/15",
      chipClass: "chip-danger",
    };
  }
  return {
    label: status === "EXPIRED" ? "Expired" : "Incomplete",
    Icon: AlertTriangle,
    iconColor: "text-amber-600 dark:text-amber-400",
    cardSurface:
      "bg-amber-50/70 border-amber-200 dark:bg-amber-950/25 dark:border-amber-900/50",
    rowHover:
      "hover:border-amber-300 dark:hover:border-amber-800/80 hover:bg-amber-50/40 dark:hover:bg-amber-950/15",
    chipClass: status === "EXPIRED" ? "chip-warn" : "chip-danger",
  };
}

export function BatchResultsDrawer({
  isOpen,
  onClose,
  results,
  initialFilter = "all",
  vendors,
  onDismissAll,
  onOpenVendor,
  onReupload,
  onOpenNotice,
  isDarkMode = false,
}: BatchResultsDrawerProps) {
  const [filter, setFilter] = useState<BatchResultFilter>(initialFilter);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [prevSyncKey, setPrevSyncKey] = useState<{
    isOpen: boolean;
    initialFilter: BatchResultFilter;
    results: BatchScannedResult[];
  }>({ isOpen, initialFilter, results });

  if (
    prevSyncKey.isOpen !== isOpen ||
    prevSyncKey.initialFilter !== initialFilter ||
    prevSyncKey.results !== results
  ) {
    setPrevSyncKey({ isOpen, initialFilter, results });
    if (isOpen) {
      setFilter(initialFilter);
      setSelectedIndex(null);
    }
  }

  // Escape / Back closes detail view first if open, otherwise closes the drawer
  useEscapeLayer(
    isOpen,
    () => {
      if (selectedIndex !== null) {
        setSelectedIndex(null);
      } else {
        onClose();
      }
    },
    50
  );

  const { x: swipeX, swipeTouchHandlers } = useSwipeRightToClose({
    onClose,
    isOpen,
    maxBreakpointPx: 1024,
    disabled: !isOpen,
  });

  const indexedResults = useMemo(
    () => results.map((res, index) => ({ res, index })),
    [results]
  );

  const failedItems = useMemo(
    () => indexedResults.filter(({ res }) => !isPassedResult(res)),
    [indexedResults]
  );

  const passedItems = useMemo(
    () => indexedResults.filter(({ res }) => isPassedResult(res)),
    [indexedResults]
  );

  const selectedResult =
    selectedIndex !== null && results[selectedIndex] ? results[selectedIndex] : null;
  const selectedVendor = selectedResult
    ? findMatchingVendor(selectedResult, vendors)
    : undefined;

  const showFailedSection =
    (filter === "all" || filter === "failed") && failedItems.length > 0;
  const showPassedSection =
    (filter === "all" || filter === "passed") && passedItems.length > 0;

  const renderResultCard = ({ res, index }: { res: BatchScannedResult; index: number }) => {
    const visuals = getStatusVisuals(res.status);
    const StatusIcon = visuals.Icon;
    const isRejected = res.status === "REJECTED";
    const matchedVendor = findMatchingVendor(res, vendors);

    return (
      <button
        key={`batch-item-${index}-${res.fileName}`}
        type="button"
        onClick={() => setSelectedIndex(index)}
        className={cn(
          "w-full text-left rounded-2xl border p-3.5 transition-colors cursor-pointer group",
          isRejected
            ? "bg-rose-50/40 border-rose-200/80 dark:bg-rose-950/15 dark:border-rose-900/50"
            : isPassedResult(res)
              ? "bg-white border-slate-200 dark:bg-zinc-900/60 dark:border-zinc-800"
              : "bg-amber-50/40 border-amber-200/80 dark:bg-amber-950/15 dark:border-amber-900/50",
          visuals.rowHover
        )}
      >
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5",
              visuals.cardSurface
            )}
          >
            <StatusIcon className={cn("w-4 h-4", visuals.iconColor)} />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                  {res.fileName}
                </p>
                <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 truncate max-w-[190px]">
                    {res.vendorName}
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700">
                    {res.docType}
                  </span>
                  {matchedVendor && (
                    <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                      Matched
                    </span>
                  )}
                </div>
              </div>

              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-200 group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
            </div>

            <p className="text-[11px] text-slate-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
              {res.status === "REJECTED"
                ? res.refusalReason || res.details
                : res.details}
            </p>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className={visuals.chipClass}>{res.status}</span>
                {res.refusalCategory && !isPassedResult(res) && (
                  <span className="font-mono text-[10px] font-semibold uppercase text-rose-600 dark:text-rose-400 truncate">
                    {res.refusalCategory}
                  </span>
                )}
              </div>
              <span
                className={cn(
                  "font-mono text-[11px] font-semibold shrink-0",
                  (res.confidenceScore ?? 0) >= 85
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                )}
              >
                {res.confidenceScore ?? 75}%
              </span>
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end overflow-hidden">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35 dark:bg-black/55 backdrop-blur-[1px] cursor-default"
          />

          {/* Slide-over panel */}
          <motion.div
            style={{ x: swipeX }}
            {...swipeTouchHandlers}
            className="relative z-10 w-full max-w-lg h-full flex justify-end"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Batch ingestion results"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 210, damping: 26, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "relative w-full h-full flex flex-col shadow-2xl overflow-hidden transition-colors duration-200",
                isDarkMode
                  ? "bg-[#16171d] text-zinc-100 border-l border-zinc-800"
                  : "bg-white text-slate-900 border-l border-slate-200"
              )}
            >
              {/* Header */}
              <div className="sticky top-0 z-20 border-b border-slate-200 dark:border-zinc-800/80 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md">
                <div className="p-3.5 sm:px-5 sm:pt-4 sm:pb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {selectedResult ? (
                      <button
                        type="button"
                        onClick={() => setSelectedIndex(null)}
                        className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors shrink-0"
                        aria-label="Back to results list"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-800 dark:text-zinc-200 shrink-0">
                        <FileCheck2 className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-zinc-100 truncate">
                        {selectedResult ? "Scan Verification Details" : "Batch Ingestion Results"}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                        {selectedResult
                          ? selectedResult.fileName
                          : `${results.length} ${results.length === 1 ? "file" : "files"} · ${failedItems.length} failed · ${passedItems.length} passed`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                    title="Close Drawer [Esc]"
                    aria-label="Close batch results drawer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Filter tabs shown in list view */}
                {!selectedResult && (
                  <div className="px-3.5 sm:px-5 pb-3">
                    <div
                      className="pill-segmented grid grid-cols-3 w-full"
                      role="tablist"
                      aria-label="Filter batch ingestion results"
                    >
                      {(
                        [
                          { id: "all", label: "All", count: results.length },
                          { id: "failed", label: "Failed", count: failedItems.length },
                          { id: "passed", label: "Passed", count: passedItems.length },
                        ] as const
                      ).map((tab) => {
                        const active = filter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setFilter(tab.id)}
                            className={cn(
                              "pill-segment-item flex items-center justify-center gap-1.5 text-xs py-1.5 cursor-pointer",
                              active && "active"
                            )}
                          >
                            <span>{tab.label}</span>
                            <span
                              className={cn(
                                "text-[10px] font-mono px-1.5 rounded-full leading-tight",
                                active
                                  ? "bg-white/20 text-white dark:bg-black/15 dark:text-zinc-950"
                                  : tab.id === "failed" && tab.count > 0
                                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                                    : tab.id === "passed" && tab.count > 0
                                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                                      : "bg-slate-200/80 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
                              )}
                            >
                              {tab.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
                <AnimatePresence mode="wait">
                  {selectedResult ? (
                    <motion.div
                      key={`detail-${selectedIndex}`}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="space-y-4"
                    >
                      {(() => {
                        const visuals = getStatusVisuals(selectedResult.status);
                        const StatusIcon = visuals.Icon;
                        const passed = isPassedResult(selectedResult);
                        const remediationSteps = !passed
                          ? getRemediationSteps(selectedResult)
                          : [];

                        return (
                          <>
                            {/* Status Banner */}
                            <div
                              className={cn(
                                "rounded-2xl border p-4 flex items-start gap-3",
                                visuals.cardSurface
                              )}
                            >
                              <StatusIcon
                                className={cn("w-5 h-5 shrink-0 mt-0.5", visuals.iconColor)}
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center flex-wrap gap-2">
                                  <span className={visuals.chipClass}>
                                    {selectedResult.status}
                                  </span>
                                  {selectedResult.refusalCategory && !passed && (
                                    <span className="font-mono text-[10px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                                      [{selectedResult.refusalCategory}]
                                    </span>
                                  )}
                                  <span className="ml-auto font-mono text-xs font-semibold text-slate-700 dark:text-zinc-200">
                                    {selectedResult.confidenceScore ?? 75}% confidence
                                  </span>
                                </div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                                  {passed
                                    ? "Verification passed"
                                    : selectedResult.status === "REJECTED"
                                      ? "Document refused during screening"
                                      : selectedResult.status === "EXPIRED"
                                        ? "Coverage expiration detected"
                                        : "Document requires review"}
                                </p>
                                {selectedResult.statusNote && (
                                  <p className="text-xs text-slate-600 dark:text-zinc-300">
                                    {selectedResult.statusNote}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Failure Reason + Remediation */}
                            {!passed && (
                              <div className="space-y-3">
                                <div className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/15 p-4 space-y-1.5">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                    <span>Why it failed</span>
                                  </div>
                                  <p className="text-xs sm:text-sm text-slate-800 dark:text-zinc-100 leading-relaxed whitespace-pre-wrap">
                                    {selectedResult.refusalReason || selectedResult.details}
                                  </p>
                                  {selectedResult.refusalReason &&
                                    selectedResult.details &&
                                    selectedResult.details !== selectedResult.refusalReason && (
                                      <p className="text-xs text-slate-600 dark:text-zinc-400 pt-1 border-t border-rose-200/70 dark:border-rose-900/40">
                                        {selectedResult.details}
                                      </p>
                                    )}
                                </div>

                                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/60 p-4 space-y-2.5">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                    <span>What you can do</span>
                                  </div>
                                  <ul className="space-y-2">
                                    {remediationSteps.map((step, i) => (
                                      <li
                                        key={`step-${i}`}
                                        className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-zinc-200 leading-relaxed"
                                      >
                                        <span className="w-5 h-5 rounded-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-[10px] font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5 text-slate-700 dark:text-zinc-300">
                                          {i + 1}
                                        </span>
                                        <span>{step}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            )}

                            {/* Passed Extraction Summary */}
                            {passed && (
                              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/60 p-4 space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span>Extraction Summary</span>
                                </div>
                                <p className="text-xs sm:text-sm text-slate-800 dark:text-zinc-100 leading-relaxed">
                                  {selectedResult.details}
                                </p>
                              </div>
                            )}

                            {/* Structured Extracted Fields */}
                            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 overflow-hidden">
                              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/80">
                                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                                  Extracted Document Fields
                                </h4>
                              </div>
                              <dl className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
                                <div className="px-4 py-2.5 flex items-start justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400 shrink-0">
                                    File Name
                                  </dt>
                                  <dd className="font-mono text-right text-slate-900 dark:text-zinc-100 break-all">
                                    {selectedResult.fileName}
                                  </dd>
                                </div>
                                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400">
                                    Detected Entity
                                  </dt>
                                  <dd className="font-semibold text-right text-slate-900 dark:text-zinc-100">
                                    {selectedResult.vendorName}
                                  </dd>
                                </div>
                                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400">
                                    Document Type
                                  </dt>
                                  <dd className="font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700">
                                    {selectedResult.docType}
                                  </dd>
                                </div>
                                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400">
                                    COI Coverage
                                  </dt>
                                  <dd className="text-right text-slate-900 dark:text-zinc-100">
                                    {selectedResult.coiCoverage || "N/A"}
                                  </dd>
                                </div>
                                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400">
                                    Coverage Amount
                                  </dt>
                                  <dd className="font-mono text-right text-slate-900 dark:text-zinc-100">
                                    {formatCoverageAmount(selectedResult.coverageAmount)}
                                  </dd>
                                </div>
                                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400">
                                    Expiration Date
                                  </dt>
                                  <dd className="font-mono text-right text-slate-900 dark:text-zinc-100">
                                    {selectedResult.expirationDate || "N/A"}
                                  </dd>
                                </div>
                                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400">
                                    Tax ID / EIN
                                  </dt>
                                  <dd className="font-mono text-right text-slate-900 dark:text-zinc-100">
                                    {selectedResult.taxIdOrEin || "N/A"}
                                  </dd>
                                </div>
                                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                                  <dt className="text-slate-500 dark:text-zinc-400">
                                    Signature Detected
                                  </dt>
                                  <dd
                                    className={cn(
                                      "font-semibold",
                                      selectedResult.isSigned
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : "text-slate-500 dark:text-zinc-400"
                                    )}
                                  >
                                    {selectedResult.isSigned ? "Yes" : "No"}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            {/* Action Buttons */}
                            <div className="space-y-2 pt-1">
                              {selectedVendor ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenVendor(selectedVendor.id)}
                                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                >
                                  <FolderOpen className="w-4 h-4 shrink-0" />
                                  <span>Open Vendor Dossier ({selectedVendor.name})</span>
                                </button>
                              ) : (
                                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/50 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-2">
                                  <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" />
                                  <span>
                                    Not matched to an existing ledger vendor account yet.
                                  </span>
                                </div>
                              )}

                              {!passed && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={onReupload}
                                    className="w-full py-2.5 px-3.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-100 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <FileUp className="w-3.5 h-3.5 shrink-0" />
                                    <span>Re-upload Document</span>
                                  </button>
                                  {selectedVendor && onOpenNotice && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenNotice(
                                          selectedVendor,
                                          selectedResult.docType === "W9" ? "W-9" : "COI"
                                        )
                                      }
                                      className="w-full py-2.5 px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <Mail className="w-3.5 h-3.5 shrink-0" />
                                      <span>Send Cure Notice</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`list-${filter}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.14 }}
                      className="space-y-5"
                    >
                      {!showFailedSection && !showPassedSection && (
                        <div className="py-14 text-center space-y-2">
                          <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center mx-auto text-slate-400 dark:text-zinc-500">
                            <FileCheck2 className="w-5 h-5" />
                          </div>
                          <p className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
                            No {filter} documents in this batch
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">
                            Switch tabs above to inspect the rest of the scan log.
                          </p>
                        </div>
                      )}

                      {showFailedSection && (
                        <section className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <div className="flex items-center gap-2">
                              <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                              <h4 className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                                Failed &amp; Action Needed
                              </h4>
                            </div>
                            <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                              {failedItems.length}
                            </span>
                          </div>
                          <div className="space-y-2">
                            {failedItems.map(renderResultCard)}
                          </div>
                        </section>
                      )}

                      {showFailedSection && showPassedSection && (
                        <div className="border-t border-slate-200 dark:border-zinc-800" />
                      )}

                      {showPassedSection && (
                        <section className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                Passed Verification
                              </h4>
                            </div>
                            <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                              {passedItems.length}
                            </span>
                          </div>
                          <div className="space-y-2">
                            {passedItems.map(renderResultCard)}
                          </div>
                        </section>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Footer */}
              <div className="sticky bottom-0 z-20 px-4 py-3 border-t border-slate-200 dark:border-zinc-800/80 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onDismissAll}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Clear batch log</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
