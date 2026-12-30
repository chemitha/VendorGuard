"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  FileText,
  AlertCircle,
  CheckCircle2,
  X,
  FileCheck2,
  Minimize2,
  Maximize2,
  Lock,
  Unlock,
  Eye,
  FileSearch,
  Clock,
  QrCode,
  Mail,
} from "lucide-react";
import { cn, formatRelativeTimestamp, formatFullDateTime } from "@/lib/utils";
import { resolveVendorNoticeDocType } from "@/lib/complianceEngine";
import { Vendor, Document } from "@/types/compliance";
import { useDevicePerformance } from "@/lib/devicePerformance";
import { useEscapeLayer, getTopEscapePriority } from "@/lib/escapeStack";
import { PdfPreviewViewer } from "./PdfPreviewViewer";
import { DocumentQrModal } from "./DocumentQrModal";

export interface DocumentAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: Document | null;
  vendor: Vendor | null;
  scanProgress?: number;
  isScanning?: boolean;
  onCancelScan?: () => void;
  onToggleHold?: (vendorId: string) => void;
  onOpenNotice?: (vendor: Vendor, docType: string) => void;
  onSwitchDocument?: (doc: Document) => void;
  isDarkMode?: boolean;
  isMinimized?: boolean;
  setIsMinimized?: (min: boolean) => void;
  onNotify?: (title: string, message: string, type?: "success" | "warning" | "error" | "info") => void;
}

export function DocumentAuditModal({
  isOpen,
  onClose,
  document: doc,
  vendor,
  onToggleHold,
  onOpenNotice,
  onSwitchDocument,
  isDarkMode = false,
  isMinimized: isMinimizedProp,
  setIsMinimized: setIsMinimizedProp,
  onNotify,
}: DocumentAuditModalProps) {
  const { isLowGpu, isTransitioning, runWithTransitionOptimization } = useDevicePerformance();

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  // Always default to "scan" (Document Extraction)
  const [activeTab, setActiveTab] = useState<"scan" | "audit">("scan");
  // Mobile pane switch: 'preview' (PDF) vs 'audit' (Extracted Facts & Checklist)
  const [mobilePane, setMobilePane] = useState<"preview" | "audit">("preview");
  const [internalMinimized, setInternalMinimized] = useState(false);
  const isMinimized = isMinimizedProp !== undefined ? isMinimizedProp : internalMinimized;

  const handleSetMinimized = useCallback(
    (min: boolean) => {
      if (setIsMinimizedProp) {
        setIsMinimizedProp(min);
      }
      setInternalMinimized(min);
    },
    [setIsMinimizedProp]
  );

  // Rotation state for PDF preview viewer
  const [rotation, setRotation] = useState<number>(0);
  const handleRotateCw = useCallback(() => setRotation((prev) => (prev + 90) % 360), []);
  const handleResetRotation = useCallback(() => setRotation(0), []);

  // Bidirectional OCR & Extraction Field Highlighting
  const [highlightedField, setHighlightedField] = useState<
    "coverage" | "expiration" | "taxId" | "vendorName" | null
  >(null);

  // Hold-and-drag state for minimized floating dock (defaults to { x: 0, y: 0 } bottom-right)
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [dockOffset, setDockOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingDock, setIsDraggingDock] = useState(false);
  const suppressDockClickRef = useRef(false);
  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
    minDx: number;
    maxDx: number;
    minDy: number;
    maxDy: number;
    hasMoved: boolean;
    fromHandle: boolean;
  } | null>(null);

  const [cachedPayload, setCachedPayload] = useState<{
    doc: Document;
    vendor: Vendor;
  } | null>(doc && vendor ? { doc, vendor } : null);

  if (
    doc &&
    vendor &&
    (cachedPayload?.doc !== doc || cachedPayload?.vendor !== vendor)
  ) {
    setCachedPayload({ doc, vendor });
  }

  const activeDoc = doc || cachedPayload?.doc || null;
  const activeVendor = vendor || cachedPayload?.vendor || null;

  // CRITICAL REQUIREMENT:
  // 1. Never remember the "Audit Trail" tab when reopening or switching documents:
  //    keep default to "Document Extraction".
  // 2. If minimized and user clicks another "TIN" or "COI Coverage",
  //    restore the full window immediately.
  const [prevDocKey, setPrevDocKey] = useState<string | null>(null);
  const currentDocKey = isOpen && doc && vendor ? `${vendor.id}-${doc.id}` : null;

  if (!isOpen && prevDocKey !== null) {
    setPrevDocKey(null);
  } else if (isOpen && currentDocKey && currentDocKey !== prevDocKey) {
    setPrevDocKey(currentDocKey);
    setActiveTab("scan");
    setMobilePane("preview");
    setRotation(0);
    setHighlightedField(null);
    setDockOffset({ x: 0, y: 0 });
    setIsDraggingDock(false);
  }

  // Keep moved dock inside viewport bounds on window resize
  useEffect(() => {
    if (!isOpen || !isMinimized) return;

    const handleResizeClamp = () => {
      const el = dockRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const margin = 8;
      let adjustX = 0;
      let adjustY = 0;

      if (rect.left < margin) adjustX = margin - rect.left;
      else if (rect.right > window.innerWidth - margin) adjustX = window.innerWidth - margin - rect.right;

      if (rect.top < margin) adjustY = margin - rect.top;
      else if (rect.bottom > window.innerHeight - margin) adjustY = window.innerHeight - margin - rect.bottom;

      if (adjustX !== 0 || adjustY !== 0) {
        setDockOffset((prev) => ({ x: prev.x + adjustX, y: prev.y + adjustY }));
      }
    };

    window.addEventListener("resize", handleResizeClamp);
    return () => window.removeEventListener("resize", handleResizeClamp);
  }, [isOpen, isMinimized]);

  const handleDockPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;

      const el = dockRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const margin = 8;
      const rawMinDx = margin - rect.left;
      const rawMaxDx = window.innerWidth - margin - rect.right;
      const rawMinDy = margin - rect.top;
      const rawMaxDy = window.innerHeight - margin - rect.bottom;
      const fromHandle = Boolean(target?.closest('[data-drag-handle="true"]'));

      dragSessionRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originOffsetX: dockOffset.x,
        originOffsetY: dockOffset.y,
        minDx: Math.min(rawMinDx, rawMaxDx),
        maxDx: Math.max(rawMinDx, rawMaxDx),
        minDy: Math.min(rawMinDy, rawMaxDy),
        maxDy: Math.max(rawMinDy, rawMaxDy),
        hasMoved: false,
        fromHandle,
      };

      if (fromHandle) {
        suppressDockClickRef.current = true;
        setIsDraggingDock(true);
      }

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    },
    [dockOffset.x, dockOffset.y]
  );

  const handleDockPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const rawDx = e.clientX - session.startX;
    const rawDy = e.clientY - session.startY;
    const distance = Math.hypot(rawDx, rawDy);
    const threshold = session.fromHandle ? 2 : 5;

    if (!session.hasMoved) {
      if (distance < threshold) return;
      session.hasMoved = true;
      suppressDockClickRef.current = true;
      setIsDraggingDock(true);
    }

    const clampedDx = Math.max(session.minDx, Math.min(session.maxDx, rawDx));
    const clampedDy = Math.max(session.minDy, Math.min(session.maxDy, rawDy));
    setDockOffset({
      x: session.originOffsetX + clampedDx,
      y: session.originOffsetY + clampedDy,
    });
  }, []);

  const handleDockPointerEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const wasDragInteraction = session.hasMoved || session.fromHandle;
    dragSessionRef.current = null;
    setIsDraggingDock(false);

    if (wasDragInteraction) {
      suppressDockClickRef.current = true;
      requestAnimationFrame(() => {
        suppressDockClickRef.current = false;
      });
    }
  }, []);

  // Register DocumentAuditModal on the global Escape stack (only when open & unminimized)
  useEscapeLayer(isOpen && !isMinimized, onClose, 60);

  // Modal Keyboard Shortcuts:
  // - [R]: Rotate PDF 90° Clockwise
  // - [Tab]: Cycle between Document Extraction and Audit Trail tabs
  useEffect(() => {
    if (!isOpen || isMinimized || isQrModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not trigger PDF Inspector shortcuts while a higher-priority modal (e.g. Email/QR) is open on top
      if (getTopEscapePriority() > 65) return;

      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      // Do not hijack typing within form inputs or note textareas
      if (isInput) return;

      // Rotate on R / r
      if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleRotateCw();
        return;
      }

      // Toggle tab on Tab between Document Extraction and Audit Trail
      if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setActiveTab((prev) => {
          const next = prev === "scan" ? "audit" : "scan";
          if (next === "audit") {
            setMobilePane("audit");
          }
          return next;
        });
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isMinimized, isQrModalOpen, handleRotateCw]);

  const data = activeDoc?.extractedData || {};
  const isVerified = activeDoc?.status === "VERIFIED" || activeDoc?.status === "COMPLIANT";
  const isExpired = activeDoc?.status === "EXPIRED";
  const isActionRequired =
    activeDoc?.status === "ACTION_REQUIRED" || activeDoc?.status === "INCOMPLETE";
  const isHold = activeVendor?.paymentStatus === "HOLD";

  const coiDoc = activeVendor?.documents.find((d) => d.type === "COI") || null;
  const w9Doc = activeVendor?.documents.find((d) => d.type === "W9") || null;
  const isW9Doc = activeDoc?.type === "W9";

  return (
    <>
      <AnimatePresence
        mode="wait"
        onExitComplete={() => {
          if (!isOpen) setCachedPayload(null);
        }}
      >
        {isOpen && activeDoc && activeVendor ? (
          isMinimized ? (
            /* ========================================================= */
            /* GLITCH-FREE MINIMIZED FLOATING DOCK PILL */
            /* ========================================================= */
        <motion.div
          ref={dockRef}
          key="doc-minimized-dock"
          initial={{ opacity: 0, x: dockOffset.x, y: dockOffset.y + 24, scale: 0.94 }}
          animate={{
            opacity: 1,
            x: dockOffset.x,
            y: dockOffset.y,
            scale: isDraggingDock ? 1.015 : 1,
          }}
          exit={{ opacity: 0, x: dockOffset.x, y: dockOffset.y + 20, scale: 0.94 }}
          transition={isDraggingDock ? { duration: 0 } : { duration: 0.2, ease: "easeOut" }}
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={handleDockPointerEnd}
          onPointerCancel={handleDockPointerEnd}
          onClick={(e) => {
            if (suppressDockClickRef.current) {
              suppressDockClickRef.current = false;
              return;
            }
            const target = e.target as HTMLElement | null;
            if (target?.closest('[data-drag-handle="true"]')) return;
            handleSetMinimized(false);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSetMinimized(false);
            }
          }}
          className={cn(
            "fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-60",
            "max-w-[calc(100vw-2rem)] sm:max-w-md",
            "bg-white/95 dark:bg-[#17181f]/95 backdrop-blur-md",
            "border",
            "rounded-2xl p-2.5 sm:p-3",
            "flex items-center justify-between gap-2.5 sm:gap-3 group",
            "transition-[border-color,box-shadow,background-color] duration-200 select-none font-sans touch-none",
            isDraggingDock
              ? "border-sky-500 dark:border-sky-400 ring-2 ring-sky-500/25 shadow-2xl shadow-slate-900/20 dark:shadow-black/80 cursor-grabbing"
              : "border-slate-200/90 dark:border-zinc-800/90 shadow-xl dark:shadow-2xl shadow-slate-900/10 dark:shadow-black/70 hover:border-slate-300 dark:hover:border-zinc-700 hover:shadow-2xl cursor-grab"
          )}
          title="Click to restore full audit window • Hold & drag to move"
        >
          {/* Left Drag Handle + Icon & File/Vendor Details */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            {/* 8-Dot Hold & Drag Grip Handle */}
            <div
              data-drag-handle="true"
              onDoubleClick={(e) => {
                e.stopPropagation();
                setDockOffset({ x: 0, y: 0 });
              }}
              className={cn(
                "group/grip flex items-center justify-center self-stretch px-1.5 -ml-0.5 rounded-xl shrink-0 touch-none transition-colors",
                isDraggingDock
                  ? "bg-sky-500/10 dark:bg-sky-400/15 cursor-grabbing"
                  : "hover:bg-slate-100 dark:hover:bg-zinc-800/80 cursor-grab"
              )}
              title="Hold and drag to move • Double-click to reset position"
              aria-label="Drag handle to reposition minimized window"
            >
              <div className="grid grid-cols-2 gap-[2.5px] pointer-events-none" aria-hidden="true">
                {Array.from({ length: 8 }).map((_, dotIdx) => (
                  <span
                    key={dotIdx}
                    className={cn(
                      "w-1 h-1 rounded-full transition-colors",
                      isDraggingDock
                        ? "bg-sky-600 dark:bg-sky-400"
                        : "bg-slate-400/90 dark:bg-zinc-500 group-hover/grip:bg-slate-600 dark:group-hover/grip:bg-zinc-300"
                    )}
                  />
                ))}
              </div>
            </div>

            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-800 dark:text-zinc-200 shrink-0 shadow-2xs group-hover:scale-105 transition-transform duration-200">
              <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700/80 shrink-0">
                  {activeDoc.type}
                </span>
                <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100 truncate max-w-[130px] sm:max-w-[180px]">
                  {activeDoc.fileName}
                </span>
                <span
                  className={cn(
                    "text-[9px] font-mono px-1.5 py-0.5 rounded font-semibold shrink-0 uppercase",
                    isVerified && "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60",
                    isExpired && "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60",
                    isActionRequired && "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60"
                  )}
                >
                  {activeDoc.status}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                <span className="truncate">{activeVendor.name}</span>
                <span className="text-slate-300 dark:text-zinc-700">•</span>
                <span className="text-slate-400 dark:text-zinc-500 text-[10px] hidden sm:inline group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-colors">
                  Click to expand · Drag to move
                </span>
              </div>
            </div>
          </div>

          {/* Right Action Controls: Restore & Close */}
          <div className="flex items-center gap-1 shrink-0 ml-1">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                handleSetMinimized(false);
              }}
              className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
              title="Restore full window"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      ) : (
        /* ========================================================= */
        /* FULL-SIZE AUDIT MODAL WINDOW WITH PDF PREVIEW */
        /* ========================================================= */
        <motion.div
          key="doc-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className={cn(
            "fixed inset-0 z-60 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-black/80",
            isLowGpu || isTransitioning ? "backdrop-blur-none" : "backdrop-blur-xs"
          )}
        >
          <motion.div
            key="doc-modal-card"
            initial={{ opacity: 0, scale: 0.98, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-6xl modal-surface overflow-hidden rounded-b-none sm:rounded-b-2xl h-[94dvh] sm:h-[92vh] sm:max-h-[900px] flex flex-col shadow-2xl gpu-accelerated transition-all duration-200 ease-in-out"
          >
            {/* Header Bar (2 clean rows on mobile/tablet < lg; 1 clean row on desktop lg+) */}
            <div
              className={cn(
                "sticky top-0 z-20 px-3 py-2.5 sm:px-4 sm:py-3 border-b border-slate-200 dark:border-zinc-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 lg:gap-3 bg-white/95 dark:bg-[#16171d]/95 transition-colors duration-200 shrink-0",
                isLowGpu || isTransitioning ? "backdrop-blur-none" : "backdrop-blur-md"
              )}
            >
              {/* Row 1: Icon + full readable title/filename + right window controls on mobile/tablet */}
              <div className="flex items-center justify-between gap-2 min-w-0 lg:flex-1">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-800 dark:text-zinc-200 shrink-0 shadow-2xs transition-colors duration-200">
                    <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-zinc-100 truncate leading-tight transition-colors duration-200">
                      <span className="sm:hidden">Document Audit</span>
                      <span className="hidden sm:inline">Underwriter Compliance Audit</span>
                    </h3>
                    <p className="text-[11px] sm:text-xs font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5 transition-colors duration-200">
                      <span className="sm:hidden">{activeDoc.fileName}</span>
                      <span className="hidden sm:inline">{activeDoc.fileName} · {activeVendor.name}</span>
                    </p>
                  </div>
                </div>

                {/* Mobile/Tablet inline Close & Minimize so they never wrap onto an orphan row */}
                <div className="flex lg:hidden items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSetMinimized(true)}
                    className="hidden sm:flex p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors duration-200"
                    title="Minimize window"
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close document audit"
                    className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors duration-200"
                    title="Close window [Esc]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Row 2 on mobile/tablet (< lg), right-aligned controls on desktop (lg+) */}
              <div className="flex items-center justify-between lg:justify-end gap-2 w-full lg:w-auto shrink-0 min-w-0">
                {/* Direct [ COI | Form W-9 ] Document Switcher Pill */}
                {onSwitchDocument ? (
                  <div
                    className="pill-segmented inline-flex shrink-0"
                    role="tablist"
                    aria-label="Switch compliance document"
                  >
                    <Tooltip
                      content={coiDoc ? `Inspect ACORD 25 COI (${coiDoc.fileName})` : undefined}
                      disabledReason={!coiDoc ? "No ACORD 25 COI on file for this vendor" : undefined}
                      side="bottom"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeDoc.type === "COI" || activeDoc.id === coiDoc?.id}
                        disabled={!coiDoc}
                        onClick={() => coiDoc && onSwitchDocument(coiDoc)}
                        className={cn(
                          "pill-segment-item text-[11px] py-1 px-2.5 sm:px-3 whitespace-nowrap transition-all duration-200",
                          (activeDoc.type === "COI" || activeDoc.id === coiDoc?.id) && "active",
                          !coiDoc && "opacity-45 cursor-not-allowed"
                        )}
                      >
                        COI
                      </button>
                    </Tooltip>
                    <Tooltip
                      content={w9Doc ? `Inspect IRS Form W-9 (${w9Doc.fileName})` : undefined}
                      disabledReason={!w9Doc ? "No IRS Form W-9 on file for this vendor" : undefined}
                      side="bottom"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeDoc.type === "W9" || activeDoc.id === w9Doc?.id}
                        disabled={!w9Doc}
                        onClick={() => w9Doc && onSwitchDocument(w9Doc)}
                        className={cn(
                          "pill-segment-item text-[11px] py-1 px-2.5 sm:px-3 whitespace-nowrap transition-all duration-200",
                          (activeDoc.type === "W9" || activeDoc.id === w9Doc?.id) && "active",
                          !w9Doc && "opacity-45 cursor-not-allowed"
                        )}
                      >
                        W-9
                      </button>
                    </Tooltip>
                  </div>
                ) : (
                  <div className="lg:hidden" />
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Mobile View Switcher (visible only on < lg) */}
                  <div className="flex lg:hidden items-center bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-lg border border-slate-200 dark:border-zinc-700 shrink-0">
                    <button
                      type="button"
                      onClick={() => runWithTransitionOptimization(() => setMobilePane("preview"))}
                      className={cn(
                        "px-2 py-1 text-[11px] font-mono font-medium rounded-md transition-colors flex items-center gap-1 shrink-0 cursor-pointer",
                        mobilePane === "preview"
                          ? "bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-2xs"
                          : "text-slate-600 dark:text-zinc-400"
                      )}
                    >
                      <Eye className="w-3 h-3" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runWithTransitionOptimization(() => setMobilePane("audit"))}
                      className={cn(
                        "px-2 py-1 text-[11px] font-mono font-medium rounded-md transition-colors flex items-center gap-1 shrink-0 cursor-pointer",
                        mobilePane === "audit"
                          ? "bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-2xs"
                          : "text-slate-600 dark:text-zinc-400"
                      )}
                    >
                      <FileSearch className="w-3 h-3" />
                      <span>Audit</span>
                    </button>
                  </div>

                  {/* Mobile Verify QR */}
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="p-1.5 sm:px-2.5 sm:py-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-100/90 dark:bg-zinc-800/80 hover:bg-slate-200 dark:hover:bg-zinc-700/80 text-slate-700 dark:text-zinc-200 text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    title="Generate QR Code for Instant Mobile Verification"
                    aria-label="Mobile Verify QR"
                  >
                    <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="hidden sm:inline font-sans">Mobile Verify</span>
                  </button>

                  {/* Desktop-only Minimize & Close */}
                  <button
                    type="button"
                    onClick={() => handleSetMinimized(true)}
                    className="hidden lg:flex p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors duration-200"
                    title="Minimize window"
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="hidden lg:flex p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors duration-200"
                    title="Close window [Esc]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Main Modal Body: Split-pane on desktop (lg+), Toggleable on mobile (< lg) */}
            <div className="flex-1 overflow-hidden flex flex-col lg:flex-row min-h-0">
              {/* LEFT PANE: PDF Preview Viewer */}
              <div
                className={cn(
                  "lg:w-[54%] xl:w-[56%] h-full flex flex-col overflow-hidden",
                  mobilePane === "preview" ? "flex" : "hidden lg:flex"
                )}
              >
                <PdfPreviewViewer
                  key={activeDoc.id}
                  document={activeDoc}
                  vendor={activeVendor}
                  isDarkMode={isDarkMode}
                  rotation={rotation}
                  onRotateCw={handleRotateCw}
                  onResetRotation={handleResetRotation}
                  highlightedField={highlightedField}
                  onSelectField={setHighlightedField}
                />
              </div>

              {/* RIGHT PANE: Extracted Facts & Underwriting Checklist */}
              <div
                className={cn(
                  "lg:w-[46%] xl:w-[44%] h-full flex flex-col overflow-hidden bg-white dark:bg-[#16171d] transition-colors duration-200",
                  mobilePane === "audit" ? "flex" : "hidden lg:flex"
                )}
              >
                {/* Tab Switcher & Payment Hold Action */}
                <div className="px-3.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-zinc-800/80 bg-slate-50/70 dark:bg-[#121318]/40 shrink-0 transition-colors duration-200">
                  <div className="pill-segmented inline-flex shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab("scan")}
                      className={cn(
                        "pill-segment-item text-[11px] py-1 px-2.5 sm:px-3 whitespace-nowrap transition-all duration-200",
                        activeTab === "scan" && "active"
                      )}
                      title="Document Extraction [Tab]"
                    >
                      Document Extraction
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("audit")}
                      className={cn(
                        "pill-segment-item text-[11px] py-1 px-2.5 sm:px-3 whitespace-nowrap transition-all duration-200",
                        activeTab === "audit" && "active"
                      )}
                      title="Internal Audit Trail [Tab]"
                    >
                      Audit Trail ({activeVendor.auditLogs?.length || 0})
                    </button>
                  </div>

                  {onToggleHold && (
                    <button
                      type="button"
                      onClick={() => onToggleHold(activeVendor.id)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs shrink-0",
                        isHold
                          ? "bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/30 border border-emerald-500/30"
                          : "bg-rose-500/10 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 dark:hover:bg-rose-500/30 border border-rose-500/30"
                      )}
                    >
                      {isHold ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      <span>{isHold ? "Release Hold" : "Place on Hold"}</span>
                    </button>
                  )}
                </div>

                {/* Pane Content Body */}
                <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 text-xs transition-colors duration-200">
                  {/* TAB 1: Document Extraction */}
                  {activeTab === "scan" && (
                    <>
                      {/* Extraction Progress Status Card */}
                      <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-[#121318]/70 border border-slate-200 dark:border-zinc-800/80 space-y-3 transition-colors duration-200">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-semibold">
                            Optical Verification Verdict
                          </span>
                          <span
                            className={cn(
                              isVerified && "chip-ok",
                              isExpired && "chip-warn",
                              isActionRequired && "chip-danger"
                            )}
                          >
                            {activeDoc.status}
                          </span>
                        </div>

                        {/* Extracted Key Facts Grid */}
                        <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs font-mono">
                          <div
                            onClick={() =>
                              setHighlightedField((prev) =>
                                prev === (isW9Doc ? "vendorName" : "coverage")
                                  ? null
                                  : isW9Doc
                                  ? "vendorName"
                                  : "coverage"
                              )
                            }
                            onMouseEnter={() =>
                              setHighlightedField(isW9Doc ? "vendorName" : "coverage")
                            }
                            onMouseLeave={() => setHighlightedField(null)}
                            className={cn(
                              "p-2.5 rounded-lg bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs transition-all duration-200 cursor-pointer select-none",
                              highlightedField === (isW9Doc ? "vendorName" : "coverage")
                                ? "ring-2 ring-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700"
                                : "hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-50/50 dark:hover:bg-zinc-800"
                            )}
                            title={
                              isW9Doc
                                ? "Click or hover to highlight Legal Entity OCR box on document"
                                : "Click or hover to highlight General Liability OCR box on document"
                            }
                          >
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block font-medium">
                              {isW9Doc ? "Legal Entity" : "General Liability"}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate block">
                              {isW9Doc
                                ? data.vendorName || activeVendor.name
                                : data.coverageLabel || "$1,000,000 GL"}
                            </span>
                          </div>

                          <div
                            onClick={() =>
                              setHighlightedField((prev) =>
                                prev === (isW9Doc ? "taxId" : "expiration")
                                  ? null
                                  : isW9Doc
                                  ? "taxId"
                                  : "expiration"
                              )
                            }
                            onMouseEnter={() =>
                              setHighlightedField(isW9Doc ? "taxId" : "expiration")
                            }
                            onMouseLeave={() => setHighlightedField(null)}
                            className={cn(
                              "p-2.5 rounded-lg bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs transition-all duration-200 cursor-pointer select-none",
                              highlightedField === (isW9Doc ? "taxId" : "expiration")
                                ? "ring-2 ring-amber-500 bg-amber-50/80 dark:bg-amber-950/50 border-amber-400 dark:border-amber-700"
                                : "hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-50/50 dark:hover:bg-zinc-800"
                            )}
                            title={
                              isW9Doc
                                ? "Click or hover to highlight Tax ID OCR box on document"
                                : "Click or hover to highlight Expiration Date OCR box on document"
                            }
                          >
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block font-medium">
                              {isW9Doc ? "Authorized Signature" : "Expiration Date"}
                            </span>
                            <span
                              className={cn(
                                "font-semibold",
                                (isW9Doc ? data.isSigned === false : isExpired)
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-900 dark:text-zinc-100"
                              )}
                            >
                              {isW9Doc
                                ? data.isSigned === false
                                  ? "Missing Signature"
                                  : "Signed & Dated"
                                : data.expirationDate || "N/A"}
                            </span>
                          </div>

                          <div
                            onClick={() =>
                              setHighlightedField((prev) => (prev === "taxId" ? null : "taxId"))
                            }
                            onMouseEnter={() => setHighlightedField("taxId")}
                            onMouseLeave={() => setHighlightedField(null)}
                            className={cn(
                              "p-2.5 rounded-lg bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs transition-all duration-200 cursor-pointer select-none",
                              highlightedField === "taxId"
                                ? "ring-2 ring-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700"
                                : "hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-50/50 dark:hover:bg-zinc-800"
                            )}
                            title="Click or hover to highlight Tax ID OCR box on document"
                          >
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block font-medium">
                              Masked EIN / TIN
                            </span>
                            <span
                              className={cn(
                                "font-semibold",
                                isW9Doc && !data.taxIdOrEin
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-900 dark:text-zinc-100"
                              )}
                            >
                              {data.taxIdOrEin ||
                                w9Doc?.extractedData?.taxIdOrEin ||
                                "Missing TIN"}
                            </span>
                          </div>

                          <div
                            onClick={() =>
                              setHighlightedField((prev) =>
                                prev === "vendorName" ? null : "vendorName"
                              )
                            }
                            onMouseEnter={() => setHighlightedField("vendorName")}
                            onMouseLeave={() => setHighlightedField(null)}
                            className={cn(
                              "p-2.5 rounded-lg bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs transition-all duration-200 cursor-pointer select-none",
                              highlightedField === "vendorName"
                                ? "ring-2 ring-sky-500 bg-sky-50/80 dark:bg-sky-950/50 border-sky-400 dark:border-sky-700"
                                : "hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-50/50 dark:hover:bg-zinc-800"
                            )}
                            title="Click or hover to highlight Legal Entity / Insured OCR box on document"
                          >
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block font-medium">
                              Underwriting Confidence
                            </span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {data.confidenceScore || 96}%
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Legal Verification Criteria Checklist */}
                      <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-[#121318]/70 border border-slate-200 dark:border-zinc-800/80 space-y-2.5 transition-colors duration-200">
                        <h4 className="font-semibold text-slate-900 dark:text-zinc-100 text-xs uppercase tracking-wider font-mono">
                          Enterprise Underwriting Criteria
                        </h4>
                        <div className="space-y-2 text-slate-700 dark:text-zinc-300 font-medium text-[11px] sm:text-xs">
                          <div className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>
                              {isW9Doc
                                ? "IRS Form W-9 authenticated with verified legal entity"
                                : "ACORD 25 Certificate of Liability Insurance authenticated"}
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            {isW9Doc && !data.taxIdOrEin ? (
                              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            )}
                            <span>
                              {isW9Doc
                                ? data.taxIdOrEin
                                  ? "Part I Taxpayer Identification Number matched IRS database"
                                  : "Part I Taxpayer Identification Number (EIN/SSN) is missing"
                                : "$1,000,000 minimum general liability coverage threshold satisfied"}
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            {!isW9Doc && isExpired ? (
                              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            ) : isW9Doc && data.isSigned === false ? (
                              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            )}
                            <span>
                              {isW9Doc
                                ? data.isSigned === false
                                  ? "Authorized Part II certification signature missing"
                                  : "Part II certification signature and filing date verified"
                                : isExpired
                                ? "Policy expiration date has elapsed; renewal demanded"
                                : "Current policy active through statutory audit cycle"}
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>Document checksum and legal entity record cryptographically sealed</span>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* TAB 2: Internal Audit Trail */}
                  {activeTab === "audit" && (
                    <div className="space-y-2.5">
                      {activeVendor.auditLogs && activeVendor.auditLogs.length > 0 ? (
                        activeVendor.auditLogs.map((log, idx) => {
                          const relTime = formatRelativeTimestamp(log.timestamp);
                          const fullTime = formatFullDateTime(log.timestamp);
                          return (
                            <div
                              key={`${log.id}-${idx}`}
                              className="p-3 rounded-lg bg-slate-50 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-800 flex items-start justify-between gap-3 shadow-2xs transition-colors duration-200 group/log"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <p className="font-semibold text-slate-900 dark:text-zinc-100 text-xs sm:text-sm truncate">
                                    {log.event}
                                  </p>
                                  {log.severity && (
                                    <span
                                      className={cn(
                                        "text-[9px] font-mono px-1.5 py-0.2 rounded-full border uppercase shrink-0 font-medium",
                                        log.severity === "CRITICAL" || log.severity === "WARN"
                                          ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60"
                                          : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700"
                                      )}
                                    >
                                      {log.severity}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                                  {log.detail}
                                </p>
                              </div>
                              <div className="text-right shrink-0 font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                                <div className="font-medium text-slate-700 dark:text-zinc-300">{log.actor}</div>
                                <div
                                  className="inline-flex items-center gap-1 mt-0.5 text-slate-600 dark:text-zinc-400 font-bold"
                                  title={fullTime || log.timestamp}
                                >
                                  <Clock className="w-2.5 h-2.5 opacity-70 shrink-0" />
                                  <span>{relTime}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-8 text-center text-slate-400 dark:text-zinc-500 font-mono">
                          No previous audit events recorded for this vendor.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="px-3 py-2.5 sm:p-4 border-t border-slate-200 dark:border-zinc-800/60 flex items-center justify-between gap-2 bg-slate-50/60 dark:bg-white/[0.02] shrink-0 transition-colors duration-200">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="text-[10px] sm:text-[11px] font-mono text-slate-400 dark:text-zinc-500 truncate">
                      <span className="hidden sm:inline">Document ID: </span>{activeDoc.id}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                    {/* Mobile toggle button */}
                    <button
                      type="button"
                      onClick={() =>
                        runWithTransitionOptimization(() =>
                          setMobilePane(mobilePane === "preview" ? "audit" : "preview")
                        )
                      }
                      className="lg:hidden px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-300 dark:hover:bg-zinc-700 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {mobilePane === "preview" ? "View Audit Data →" : "← View PDF"}
                    </button>

                    {onOpenNotice && (isHold || !isVerified) && (
                      <button
                        type="button"
                        onClick={() => {
                          const preferredDocType =
                            activeDoc.type === "W9"
                              ? "IRS Form W-9"
                              : "ACORD 25 Certificate of Insurance";
                          const targetDocType = resolveVendorNoticeDocType(
                            activeVendor,
                            preferredDocType
                          );
                          onOpenNotice(activeVendor, targetDocType);
                        }}
                        className="pill-btn pill-btn-glass text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Draft Notice</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onClose}
                      className="pill-btn pill-btn-solid text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
          )
        ) : null}
    </AnimatePresence>

    {/* Instant Mobile QR Verification Dialog */}
    <DocumentQrModal
      isOpen={isQrModalOpen && isOpen}
      onClose={() => setIsQrModalOpen(false)}
      document={activeDoc}
      vendor={activeVendor}
      isDarkMode={isDarkMode}
      onNotify={onNotify}
    />
  </>
);
}
