"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { UploadCloud, FileText, X, Loader2, CheckCircle2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/BottomSheet";
import {
  SUPPORTED_DOC_ACCEPT_ATTR,
  formatUploadFileSize,
  hasPotentiallySupportedDraggedFiles,
  partitionSupportedDocumentFiles,
} from "@/lib/supportedUploadFiles";

export interface SampleDoc {
  id: string;
  fileName: string;
  docType: "ACORD 25" | "IRS W-9" | "DOCX";
  vendorName: string;
  policySummary: string;
  expectedStatus: "COMPLIANT" | "PAYMENT_HOLD" | "REFUSED";
  scenarioKey: "compliant_coi" | "expired_coi" | "invalid_ein" | "unverified_doc";
}

export const SAMPLE_DOCS: SampleDoc[] = [
  {
    id: "compliant-coi",
    fileName: "Summit_Facility_Care_COI_2026.pdf",
    docType: "ACORD 25",
    vendorName: "Summit Facility Care",
    policySummary: "$2,000,000 General Liability · Valid thru Aug 2027",
    expectedStatus: "COMPLIANT",
    scenarioKey: "compliant_coi",
  },
  {
    id: "lapsed-coi",
    fileName: "Apex_Freight_Lapsed_COI_2026.pdf",
    docType: "ACORD 25",
    vendorName: "Apex Freight Systems",
    policySummary: "Expired Sep 30, 2026 · Auto-Payment Freeze Required",
    expectedStatus: "PAYMENT_HOLD",
    scenarioKey: "expired_coi",
  },
  {
    id: "invalid-tin",
    fileName: "Beacon_Janitorial_W9_Signed.pdf",
    docType: "IRS W-9",
    vendorName: "Beacon Janitorial Services",
    policySummary: "EIN Missing / Incomplete Part I · Form Needs Re-Request",
    expectedStatus: "PAYMENT_HOLD",
    scenarioKey: "invalid_ein",
  },
  {
    id: "unverified-word",
    fileName: "Subcontractor_Service_Agreement.docx",
    docType: "DOCX",
    vendorName: "Unregistered Entity",
    policySummary: "Uncertified Agreement · Immediate Policy Refusal",
    expectedStatus: "REFUSED",
    scenarioKey: "unverified_doc",
  },
];

export interface StagedDocument {
  id: string;
  name: string;
  sizeFormatted: string;
  type: "file" | "scenario";
  file?: File;
  scenarioKey?: "compliant_coi" | "expired_coi" | "invalid_ein" | "unverified_doc";
  progress: number;
  isReady: boolean;
}

export interface IngestDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  stagedDocs?: StagedDocument[];
  onStagedDocsChange?: React.Dispatch<React.SetStateAction<StagedDocument[]>>;
  onUploadFiles?: (files: File[] | FileList, signal?: AbortSignal) => Promise<void>;
  onTriggerPreset?: (scenario: "compliant_coi" | "expired_coi" | "invalid_ein" | "unverified_doc") => void;
  onApplyPreset?: (doc: SampleDoc) => void;
  onRunInBackground?: (doc: SampleDoc) => void;
  onRealFileIngested?: (file: File) => void;
  onInspectDoc?: (vendorName: string) => void;
  onNotify?: (
    title: string,
    message: string,
    type?: "info" | "success" | "warning" | "error"
  ) => void;
  isDarkMode?: boolean;
}

export function IngestDocumentModal({
  isOpen,
  onClose,
  stagedDocs: controlledStagedDocs,
  onStagedDocsChange,
  onUploadFiles,
  onTriggerPreset,
  onApplyPreset,
  onNotify,
  isDarkMode = false,
}: IngestDocumentModalProps) {
  const [internalStagedDocs, setInternalStagedDocs] = useState<StagedDocument[]>([]);
  const stagedDocs = controlledStagedDocs ?? internalStagedDocs;
  const setStagedDocs = onStagedDocsChange ?? setInternalStagedDocs;

  const [selectedScenario, setSelectedScenario] = useState<
    "compliant_coi" | "expired_coi" | "invalid_ein" | "unverified_doc" | null
  >(null);
  const [isIngesting, setIsIngesting] = useState(false);
  const [dragState, setDragState] = useState<"idle" | "valid" | "invalid">("idle");
  const dragCounterRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const ingestTimeoutRef = useRef<number | null>(null);
  const ingestRunIdRef = useRef(0);

  // Prevent background scrolling while modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (ingestTimeoutRef.current !== null) {
        window.clearTimeout(ingestTimeoutRef.current);
        ingestTimeoutRef.current = null;
      }
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const handleCloseModal = useCallback(() => {
    dragCounterRef.current = 0;
    setDragState("idle");
    onClose();
  }, [onClose]);

  // Cancel an active ingestion run and return the modal to an interactive state
  const handleCancelIngest = useCallback(() => {
    ingestRunIdRef.current += 1;
    if (ingestTimeoutRef.current !== null) {
      window.clearTimeout(ingestTimeoutRef.current);
      ingestTimeoutRef.current = null;
    }
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsIngesting(false);
    dragCounterRef.current = 0;
    setDragState("idle");
  }, []);

  // Handle stage real uploaded files (ignores irrelevant / oversized files, deduplicates existing)
  const stageFiles = useCallback(
    (files: File[] | FileList) => {
      const { supported, unsupportedCount, oversizedCount } =
        partitionSupportedDocumentFiles(files);

      if (supported.length > 0) {
        setStagedDocs((prev) => {
          const existingIds = new Set(prev.map((d) => d.id));
          const newEntries: StagedDocument[] = [];
          for (const file of supported) {
            const entryId = `file-${file.name}-${file.size}-${file.lastModified}`;
            if (existingIds.has(entryId)) continue;
            existingIds.add(entryId);
            newEntries.push({
              id: entryId,
              name: file.name,
              sizeFormatted: formatUploadFileSize(file.size),
              type: "file",
              file,
              progress: 100,
              isReady: true,
            });
          }
          return newEntries.length > 0 ? [...prev, ...newEntries] : prev;
        });
      }

      const skippedTotal = unsupportedCount + oversizedCount;
      if (skippedTotal > 0 && onNotify) {
        if (supported.length === 0) {
          onNotify(
            oversizedCount > 0 ? "File Too Large" : "Unsupported File Ignored",
            oversizedCount > 0
              ? "Skipped files exceeding the 15 MB ingestion limit."
              : "Only PDF and certified image scans (.pdf, .png, .jpg, .webp, .tiff) are accepted.",
            oversizedCount > 0 ? "warning" : "info"
          );
        } else {
          onNotify(
            "Filtered Unsupported Files",
            `Loaded ${supported.length} supported file${supported.length === 1 ? "" : "s"} (${skippedTotal} irrelevant or oversized file${skippedTotal === 1 ? "" : "s"} ignored).`,
            "info"
          );
        }
      }
    },
    [setStagedDocs, onNotify]
  );

  const handleNativeSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      stageFiles(files);
    }
    // Reset file input so selecting the same file again triggers change
    if (e.target) e.target.value = "";
  };

  const handleCardDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    if (isIngesting) return;
    dragCounterRef.current += 1;
    setDragState(
      hasPotentiallySupportedDraggedFiles(e.dataTransfer) ? "valid" : "invalid"
    );
  };

  const handleCardDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    if (isIngesting) {
      e.dataTransfer.dropEffect = "none";
      return;
    }
    const valid = hasPotentiallySupportedDraggedFiles(e.dataTransfer);
    e.dataTransfer.dropEffect = valid ? "copy" : "none";
    const nextState = valid ? "valid" : "invalid";
    if (dragState !== nextState) {
      setDragState(nextState);
    }
  };

  const handleCardDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    if (isIngesting) return;
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    const related = e.relatedTarget as Node | null;
    if (dragCounterRef.current === 0 || !related || !e.currentTarget.contains(related)) {
      dragCounterRef.current = 0;
      setDragState("idle");
    }
  };

  const handleNativeDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setDragState("idle");
    if (isIngesting) return;
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      stageFiles(files);
    }
  };

  // Toggle scenario staging in queue
  const handleToggleScenario = (key: "compliant_coi" | "expired_coi" | "invalid_ein" | "unverified_doc") => {
    const matchedSample = SAMPLE_DOCS.find((d) => d.scenarioKey === key);
    if (!matchedSample) return;

    const existingIndex = stagedDocs.findIndex((d) => d.scenarioKey === key);

    if (existingIndex >= 0) {
      // Remove if already in queue
      setStagedDocs((prev) => prev.filter((d) => d.scenarioKey !== key));
      if (selectedScenario === key) setSelectedScenario(null);
    } else {
      // Add to staged queue
      const scenarioDoc: StagedDocument = {
        id: `scenario-${matchedSample.id}`,
        name: matchedSample.fileName,
        sizeFormatted: key === "unverified_doc" ? "210 KB" : "1.2 MB",
        type: "scenario",
        scenarioKey: key,
        progress: 100,
        isReady: true,
      };
      setStagedDocs((prev) => [scenarioDoc, ...prev]);
      setSelectedScenario(key);
    }
  };

  // Remove a single staged document
  const handleRemoveStagedDoc = (id: string) => {
    setStagedDocs((prev) => {
      const remaining = prev.filter((d) => d.id !== id);
      return remaining;
    });
  };

  // Clear all staged documents
  const handleClearAllStaged = () => {
    setStagedDocs([]);
    setSelectedScenario(null);
  };

  // Execute ingestion when the user clicks "Ingest Documents"
  const handleIngestClick = async () => {
    if (isIngesting) return;
    const runId = ++ingestRunIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    dragCounterRef.current = 0;
    setDragState("idle");
    setIsIngesting(true);

    const realFiles = stagedDocs.filter((d) => d.file).map((d) => d.file!);
    const scenarios = stagedDocs.filter((d) => d.scenarioKey).map((d) => d.scenarioKey!);

    // If no documents were explicitly staged, fall back to selected scenario or default
    if (stagedDocs.length === 0) {
      const fallbackKey = selectedScenario || "compliant_coi";
      if (onTriggerPreset) {
        onTriggerPreset(fallbackKey);
      } else if (onApplyPreset) {
        const sample = SAMPLE_DOCS.find((d) => d.scenarioKey === fallbackKey);
        if (sample) onApplyPreset(sample);
      }
      ingestTimeoutRef.current = window.setTimeout(() => {
        if (ingestRunIdRef.current !== runId || controller.signal.aborted) return;
        ingestTimeoutRef.current = null;
        abortControllerRef.current = null;
        setIsIngesting(false);
        handleCloseModal();
      }, 400);
      return;
    }

    // Process real files if any
    if (realFiles.length > 0 && onUploadFiles) {
      try {
        await onUploadFiles(realFiles, controller.signal);
      } catch {
        // Handled by upload callback
      }
    }

    // Bail out cleanly if cancelled while files were uploading
    if (controller.signal.aborted || ingestRunIdRef.current !== runId) {
      return;
    }

    // Process scenario presets if any
    if (scenarios.length > 0 && onTriggerPreset) {
      // Trigger the primary scenario preset
      onTriggerPreset(scenarios[0]);
    }

    ingestTimeoutRef.current = window.setTimeout(() => {
      if (ingestRunIdRef.current !== runId || controller.signal.aborted) return;
      ingestTimeoutRef.current = null;
      abortControllerRef.current = null;
      setIsIngesting(false);
      handleCloseModal();
    }, 450);
  };

  return (
    <BottomSheet
      open={isOpen}
      onClose={() => {
        if (!isIngesting) handleCloseModal();
      }}
      disableDrag={isIngesting}
      ariaLabel="Ingest Documents"
      zIndexClass="z-50"
      maxWidthClass="sm:max-w-[580px]"
      heightClassName="max-h-[92dvh] sm:max-h-[88vh]"
      onDragEnter={handleCardDragEnter}
      onDragOver={handleCardDragOver}
      onDragLeave={handleCardDragLeave}
      onDrop={handleNativeDrop}
      onExitComplete={() => {
        if (!isOpen) {
          setStagedDocs([]);
          setSelectedScenario(null);
          setIsIngesting(false);
          dragCounterRef.current = 0;
          setDragState("idle");
        }
      }}
      surfaceClassName={cn(
        "font-sans transition-colors duration-200",
        isDarkMode
          ? "bg-[#0e0e12] border-zinc-800 text-zinc-100"
          : "bg-white border-slate-200 text-slate-900"
      )}
    >
        {/* Hidden File Input (supports multiple files) */}
        <input
          type="file"
          ref={fileInputRef}
          accept={SUPPORTED_DOC_ACCEPT_ATTR}
          multiple
          disabled={isIngesting}
          onChange={handleNativeSelect}
          className="hidden"
        />

        {/* Modal Header (Pinned) */}
        <div className="shrink-0 p-4 sm:p-6 pb-4 sm:pb-5 border-b border-slate-200 dark:border-zinc-800 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                isDarkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-700"
              )}
            >
              <UploadCloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-[15px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
                Inbound Document Ingestion
              </h2>
              <p className="text-[10px] sm:text-[11px] font-mono text-slate-400 dark:text-zinc-500 mt-0.5 tracking-wide truncate">
                ACORD 25 COI · IRS Form W-9 · Batch OCR
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isIngesting}
            onClick={() => {
              if (!isIngesting) handleCloseModal();
            }}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:text-slate-400 dark:disabled:hover:text-zinc-400 p-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
            title={isIngesting ? "Use Cancel below to stop ingestion" : "Close [Esc]"}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Modal Body + Blocking Overlay while Ingesting */}
        <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          aria-busy={isIngesting}
          className={cn(
            "flex-1 p-4 sm:p-6 space-y-4",
            isIngesting ? "overflow-hidden pointer-events-none select-none" : "overflow-y-auto"
          )}
        >
          {/* Dropzone Area */}
          <div
            aria-disabled={isIngesting}
            onClick={() => {
              if (!isIngesting) fileInputRef.current?.click();
            }}
            className={cn(
              "border-2 border-dashed rounded-2xl py-5 sm:py-6 px-3 sm:px-4 text-center transition-all",
              isIngesting ? "cursor-not-allowed opacity-60" : "cursor-pointer",
              dragState === "valid"
                ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20 scale-[1.01]"
                : dragState === "invalid"
                ? "border-rose-400 bg-rose-50/60 dark:border-rose-500/70 dark:bg-rose-950/25"
                : "border-slate-200 hover:border-slate-300 dark:border-zinc-700 dark:hover:border-zinc-600 bg-transparent hover:bg-slate-50/50 dark:hover:bg-zinc-900/40"
            )}
          >
            <div
              className={cn(
                "w-8 h-8 mx-auto mb-2 rounded-lg border flex items-center justify-center transition-colors",
                dragState === "valid"
                  ? "border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300"
                  : dragState === "invalid"
                  ? "border-rose-300 bg-rose-100 text-rose-600 dark:border-rose-800 dark:bg-rose-900/50 dark:text-rose-400"
                  : "border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400"
              )}
            >
              {dragState === "valid" ? (
                <UploadCloud className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
            </div>
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              {dragState === "valid"
                ? "Release to queue compliance documents"
                : dragState === "invalid"
                ? "Unsupported file format detected"
                : "Drop documents here, or click to browse"}
            </div>
            <div className="text-[10.5px] font-mono text-slate-400 dark:text-zinc-500 mt-1 px-2">
              {dragState === "invalid"
                ? "Only vector PDF and certified image scans (.pdf, .png, .jpg, .webp, .tiff) are accepted"
                : "Supports standard vector PDF, certified carrier scans (up to 15MB)"}
            </div>
          </div>

          {/* Staged Uploaded Documents Section (with max-height and scrolling) */}
          <AnimatePresence initial={false}>
            {stagedDocs.length > 0 && (
              <motion.div
                key="staged-queue-section"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500 font-semibold">
                      QUEUED FOR INGESTION ({stagedDocs.length})
                    </span>
                    <button
                      type="button"
                      disabled={isIngesting}
                      onClick={handleClearAllStaged}
                      className="text-[10.5px] font-mono text-slate-400 hover:text-rose-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear queue</span>
                    </button>
                  </div>

                  {/* Scrollable list with max-height to avoid infinite window height */}
                  <div className="max-h-40 sm:max-h-48 overflow-y-auto space-y-2 pr-1">
                    <AnimatePresence initial={false}>
                      {stagedDocs.map((doc) => (
                        <motion.div
                          key={doc.id}
                          initial={{ opacity: 0, height: 0, scale: 0.98 }}
                          animate={{ opacity: 1, height: "auto", scale: 1 }}
                          exit={{ opacity: 0, height: 0, scale: 0.98 }}
                          transition={{ duration: 0.16, ease: "easeOut" }}
                          className="overflow-hidden"
                        >
                          <div
                            className={cn(
                              "flex items-center justify-between gap-3 p-2.5 sm:p-3 rounded-xl border transition-colors",
                              isDarkMode
                                ? "bg-zinc-900/70 border-zinc-800"
                                : "bg-slate-50/80 border-slate-200"
                            )}
                          >
                            {/* File icon and info */}
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={cn(
                                  "w-7 h-7 rounded-lg border flex items-center justify-center shrink-0",
                                  isDarkMode
                                    ? "bg-zinc-800 border-zinc-700 text-zinc-300"
                                    : "bg-white border-slate-200 text-slate-600"
                                )}
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate max-w-[170px] sm:max-w-[240px]">
                                  {doc.name}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 flex items-center gap-1.5 mt-0.5">
                                  <span>{doc.sizeFormatted}</span>
                                  <span>•</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                                    <CheckCircle2 className="w-2.5 h-2.5" /> Ready to ingest
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Percentage Progress Bar & Cross Remove Button */}
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="hidden xs:flex flex-col items-end gap-1">
                                <div className="w-14 sm:w-20 h-1.5 bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                                    style={{ width: `${doc.progress}%` }}
                                  />
                                </div>
                                <span className="text-[9.5px] font-mono text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {doc.progress}%
                                </span>
                              </div>

                              {/* Cross remove button */}
                              <button
                                type="button"
                                disabled={isIngesting}
                                onClick={() => handleRemoveStagedDoc(doc.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                title="Remove document"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Section Title */}
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500 font-semibold pt-1">
            INSTANT UNDERWRITING TEST SCENARIOS
          </div>

          {/* Scenario Cards (Mobile: 1 col, Tablet/Desktop: 2 cols) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
            {/* Card 1: Compliant COI */}
            <button
              type="button"
              disabled={isIngesting}
              onClick={() => handleToggleScenario("compliant_coi")}
              className={cn(
                "text-left p-3 rounded-xl border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed relative",
                stagedDocs.some((d) => d.scenarioKey === "compliant_coi")
                  ? "ring-2 ring-emerald-500 border-emerald-400 bg-emerald-50/80 dark:bg-emerald-950/40"
                  : "border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50/80 dark:bg-emerald-950/20 dark:border-emerald-800/60 dark:hover:bg-emerald-950/40"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  1. Compliant $2M COI
                </span>
                {stagedDocs.some((d) => d.scenarioKey === "compliant_coi") && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
              </div>
              <div className="text-[11px] text-emerald-600/90 dark:text-emerald-500 mt-0.5 font-normal truncate">
                Summit Facility Care (Auto-Cleared)
              </div>
            </button>

            {/* Card 2: Lapsed COI */}
            <button
              type="button"
              disabled={isIngesting}
              onClick={() => handleToggleScenario("expired_coi")}
              className={cn(
                "text-left p-3 rounded-xl border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed relative",
                stagedDocs.some((d) => d.scenarioKey === "expired_coi")
                  ? "ring-2 ring-red-500 border-red-400 bg-red-50/80 dark:bg-red-950/40"
                  : "border-red-200 bg-red-50/50 hover:bg-red-50/80 dark:bg-red-950/20 dark:border-red-800/60 dark:hover:bg-red-950/40"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                  2. Lapsed Expiration COI
                </span>
                {stagedDocs.some((d) => d.scenarioKey === "expired_coi") && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                )}
              </div>
              <div className="text-[11px] text-red-600/90 dark:text-red-500 mt-0.5 font-normal truncate">
                Apex Freight (Payment Hold)
              </div>
            </button>

            {/* Card 3: Form W-9 TIN Mismatch */}
            <button
              type="button"
              disabled={isIngesting}
              onClick={() => handleToggleScenario("invalid_ein")}
              className={cn(
                "text-left p-3 rounded-xl border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed relative",
                stagedDocs.some((d) => d.scenarioKey === "invalid_ein")
                  ? "ring-2 ring-amber-500 border-amber-400 bg-amber-50/80 dark:bg-amber-950/40"
                  : "border-amber-200 bg-amber-50/50 hover:bg-amber-50/80 dark:bg-amber-950/20 dark:border-amber-800/60 dark:hover:bg-amber-950/40"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-amber-800 dark:text-amber-400">
                  3. Form W-9 TIN Mismatch
                </span>
                {stagedDocs.some((d) => d.scenarioKey === "invalid_ein") && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
              </div>
              <div className="text-[11px] text-amber-700/90 dark:text-amber-500 mt-0.5 font-normal truncate">
                Beacon Janitorial (Notice Dispatched)
              </div>
            </button>

            {/* Card 4: Unverified Word/Docx */}
            <button
              type="button"
              disabled={isIngesting}
              onClick={() => handleToggleScenario("unverified_doc")}
              className={cn(
                "text-left p-3 rounded-xl border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed relative",
                stagedDocs.some((d) => d.scenarioKey === "unverified_doc")
                  ? "ring-2 ring-slate-500 border-slate-400 bg-slate-100 dark:bg-zinc-800"
                  : "border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:bg-zinc-900/60 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  4. Unverified Word/Docx
                </span>
                {stagedDocs.some((d) => d.scenarioKey === "unverified_doc") && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-400 shrink-0" />
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 font-normal truncate">
                Strict Refusal Triggered
              </div>
            </button>
          </div>
        </div>

        {/* Translucent blocking overlay covering the entire middle body while ingesting */}
        <AnimatePresence>
          {isIngesting && (
            <motion.div
              key="ingesting-lock-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className={cn(
                "absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center backdrop-blur-[2px] select-none cursor-wait",
                isDarkMode ? "bg-[#0e0e12]/70" : "bg-white/75"
              )}
            >
              <div
                className={cn(
                  "rounded-2xl border px-5 py-4 flex flex-col items-center gap-2.5 max-w-xs shadow-lg",
                  isDarkMode
                    ? "bg-zinc-900/95 border-zinc-800 text-zinc-100"
                    : "bg-white/95 border-slate-200 text-slate-900"
                )}
              >
                <div
                  className={cn(
                    "w-9 h-9 rounded-full border flex items-center justify-center",
                    isDarkMode
                      ? "bg-zinc-800 border-zinc-700 text-zinc-100"
                      : "bg-slate-100 border-slate-200 text-slate-800"
                  )}
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-semibold">
                    {stagedDocs.length > 1
                      ? `Ingesting ${stagedDocs.length} documents...`
                      : "Ingesting document..."}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                    Extracting and verifying compliance fields. Use Cancel below to stop.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        </div>

        {/* Modal Footer (Pinned Bottom Bar) */}
        <div
          className={cn(
            "relative z-30 shrink-0 px-4 sm:px-6 py-4 border-t flex items-center justify-between gap-3 transition-colors",
            isDarkMode
              ? "bg-white/[0.02] border-zinc-800/80"
              : "bg-slate-50/60 border-slate-200"
          )}
        >
          <button
            type="button"
            onClick={isIngesting ? handleCancelIngest : handleCloseModal}
            className="pill-btn pill-btn-glass text-xs shrink-0"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleIngestClick}
            disabled={isIngesting}
            className={cn(
              "pill-btn text-xs font-semibold shrink-0 disabled:opacity-60",
              stagedDocs.length > 0 || isIngesting
                ? "pill-btn-solid"
                : "bg-zinc-400 hover:bg-zinc-500 text-white dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-400 border border-transparent dark:border-zinc-700/70 shadow-none"
            )}
          >
            {isIngesting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>Ingesting...</span>
              </>
            ) : (
              <span>
                {stagedDocs.length > 0
                  ? `Ingest Documents (${stagedDocs.length})`
                  : "Ingest Documents"}
              </span>
            )}
          </button>
        </div>
    </BottomSheet>
  );
}
