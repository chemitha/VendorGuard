"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  ShieldCheck,
  FileCheck2,
  FileText,
  AlertTriangle,
  AlertCircle,
  Highlighter,
  MessageSquare,
  Plus,
  Trash2,
  CheckCircle2,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Flag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Document, Vendor } from "@/types/compliance";
import { useDevicePerformance } from "@/lib/devicePerformance";
import { useEscapeLayer } from "@/lib/escapeStack";
import { useTouchGestures } from "@/hooks/useTouchGestures";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { EmojiInput, EmojiTextarea } from "@/components/ui/EmojiInput";
import { HoldConfirmButton } from "@/components/ui/HoldConfirmButton";

export interface DiscrepancyNote {
  id: string;
  x: number; // percentage (0 - 100)
  y: number; // percentage (0 - 100)
  category: "COVERAGE" | "EXPIRATION" | "EIN" | "SIGNATURE" | "ENTITY" | "OTHER";
  severity: "CRITICAL" | "WARNING" | "INFO";
  title: string;
  comment: string;
  author: string;
  createdAt: string;
  resolved: boolean;
}

interface PdfPreviewViewerProps {
  document: Document;
  vendor: Vendor;
  isDarkMode?: boolean;
  rotation?: number;
  onRotateCw?: () => void;
  onResetRotation?: () => void;
  highlightedField?: "coverage" | "expiration" | "taxId" | "vendorName" | null;
  onSelectField?: (field: "coverage" | "expiration" | "taxId" | "vendorName" | null) => void;
}

export function PdfPreviewViewer({
  document: doc,
  vendor,
  isDarkMode = false,
  rotation: rotationProp,
  onRotateCw: onRotateCwProp,
  onResetRotation: onResetRotationProp,
  highlightedField = null,
  onSelectField,
}: PdfPreviewViewerProps) {
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [internalRotation, setInternalRotation] = useState<number>(0);
  const rotation = rotationProp !== undefined ? rotationProp : internalRotation;
  const [showOcrHighlights, setShowOcrHighlights] = useState<boolean>(true);
  const [useIframeIfAvailable, setUseIframeIfAvailable] = useState<boolean>(true);
  const [isAnnotating, setIsAnnotating] = useState<boolean>(false);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [showNotesDrawer, setShowNotesDrawer] = useState<boolean>(false);

  const { isLowGpu } = useDevicePerformance();

  // Measured unrotated dimensions of the document sheet
  const [sheetSize, setSheetSize] = useState<{ width: number; height: number }>({
    width: 672,
    height: 890,
  });

  // New Note Modal / Placement State
  const [newNoteCoords, setNewNoteCoords] = useState<{ x: number; y: number } | null>(null);
  const [cachedNoteCoords, setCachedNoteCoords] = useState<{ x: number; y: number } | null>(null);
  if (newNoteCoords && cachedNoteCoords !== newNoteCoords) {
    setCachedNoteCoords(newNoteCoords);
  }
  const activeNoteCoords = newNoteCoords || cachedNoteCoords;
  const [newCategory, setNewCategory] = useState<DiscrepancyNote["category"]>("COVERAGE");
  const [newSeverity, setNewSeverity] = useState<DiscrepancyNote["severity"]>("WARNING");
  const [newTitle, setNewTitle] = useState<string>("");
  const [newComment, setNewComment] = useState<string>("");

  const containerRef = useRef<HTMLDivElement>(null);
  const documentSheetRef = useRef<HTMLDivElement>(null);
  const hasAutoFittedRef = useRef(false);

  // Close internal viewer overlays/modes top-to-bottom on Escape before closing DocumentAuditModal (priority 60)
  useEscapeLayer(isAnnotating, () => setIsAnnotating(false), 62);
  useEscapeLayer(Boolean(activeNoteId), () => setActiveNoteId(null), 63);
  useEscapeLayer(showNotesDrawer, () => setShowNotesDrawer(false), 64);
  useEscapeLayer(Boolean(newNoteCoords), () => setNewNoteCoords(null), 65);

  const data = doc.extractedData || {};
  const isCoi = doc.type === "COI";
  const isW9 = doc.type === "W9";
  const isExpired = doc.status === "EXPIRED";
  const isActionRequired = doc.status === "ACTION_REQUIRED" || doc.status === "INCOMPLETE";

  // Pre-seed initial discrepancy notes based on document status and extraction facts
  const [notes, setNotes] = useState<DiscrepancyNote[]>(() => {
    const initial: DiscrepancyNote[] = [];
    if (isExpired) {
      initial.push({
        id: "note-init-exp",
        x: isCoi ? 72 : 60,
        y: isCoi ? 44 : 50,
        category: "EXPIRATION",
        severity: "CRITICAL",
        title: "Policy Lapsed / Expired",
        comment: `Policy expiration date (${data.expirationDate || "2026-10-15"}) has elapsed. Renewal endorsement demanded before release of AP hold.`,
        author: "Compliance Underwriter",
        createdAt: "2026-11-01 09:15",
        resolved: false,
      });
    }
    if (isActionRequired) {
      initial.push({
        id: "note-init-req",
        x: isCoi ? 35 : 45,
        y: isCoi ? 42 : 55,
        category: "COVERAGE",
        severity: "WARNING",
        title: "Underwriting Verification Pending",
        comment: "Document marked for additional underwriting verification. Review coverage limits and endorsements.",
        author: "Automated Rule Engine",
        createdAt: "2026-11-02 11:30",
        resolved: false,
      });
    }
    return initial;
  });

  // Track sheet natural dimensions with ResizeObserver to adapt bounding box when rotated
  useEffect(() => {
    if (!documentSheetRef.current) return;
    const updateSize = () => {
      if (documentSheetRef.current) {
        const w = documentSheetRef.current.offsetWidth || 672;
        const h = documentSheetRef.current.offsetHeight || 890;
        setSheetSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(documentSheetRef.current);
    return () => ro.disconnect();
  }, []);

  // Check if real external URL exists and user wants iframe
  const hasRealUrl = Boolean(
    doc.fileUrl &&
      (doc.fileUrl.startsWith("http://") ||
        doc.fileUrl.startsWith("https://") ||
        doc.fileUrl.startsWith("blob:") ||
        doc.fileUrl.startsWith("data:"))
  );

  const isRotatedSideways = rotation === 90 || rotation === 270;
  const scale = zoomLevel / 100;
  const baseWidth = sheetSize.width;
  const baseHeight = sheetSize.height;

  // Outer stage dimensions accommodate the rotated document bounding box precisely:
  // When rotated 90° or 270°, the visual width is baseHeight * scale, and visual height is baseWidth * scale!
  const stageWidth = (isRotatedSideways ? baseHeight : baseWidth) * scale;
  const stageHeight = (isRotatedSideways ? baseWidth : baseHeight) * scale;

  const handleZoomIn = () => {
    hasAutoFittedRef.current = true;
    setZoomLevel((prev) => Math.min(prev + 15, 175));
  };

  const handleZoomOut = () => {
    hasAutoFittedRef.current = true;
    setZoomLevel((prev) => Math.max(prev - 15, 40));
  };

  // Compute Fit-to-Width zoom without awkward 98-99% near-100% rounding
  const computeFitZoom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return 100;
    const style = getComputedStyle(el);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const availWidth = el.clientWidth - padX;
    const targetW = isRotatedSideways ? baseHeight : baseWidth;
    if (availWidth > 0 && targetW > 0 && availWidth < targetW) {
      const fitted = Math.floor((availWidth / targetW) * 100);
      return fitted >= 98 ? 100 : Math.max(fitted, 40);
    }
    return 100;
  }, [isRotatedSideways, baseHeight, baseWidth]);

  // Toggle cleanly between Fit and 100% (or snap back to Fit from any manual zoom)
  const handleResetZoom = useCallback(() => {
    hasAutoFittedRef.current = true;
    const fitZoom = computeFitZoom();
    setZoomLevel((prev) => (prev === fitZoom && fitZoom !== 100 ? 100 : fitZoom));
  }, [computeFitZoom]);

  // Auto-fit PDF to viewport width on initial mount
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const applyInitialFit = () => {
      if (hasAutoFittedRef.current || el.clientWidth <= 0) return;
      hasAutoFittedRef.current = true;
      setZoomLevel(computeFitZoom());
    };
    const ro = new ResizeObserver(applyInitialFit);
    ro.observe(el);
    const rafId = requestAnimationFrame(applyInitialFit);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [computeFitZoom]);

  const handleRotateCw = onRotateCwProp || (() => setInternalRotation((prev) => (prev + 90) % 360));

  const handleRotateCcw = () => {
    if (onRotateCwProp) {
      onRotateCwProp();
      onRotateCwProp();
      onRotateCwProp();
    } else {
      setInternalRotation((prev) => (prev - 90 + 360) % 360);
    }
  };

  const handleResetRotation = onResetRotationProp || (() => setInternalRotation(0));

  // Native multi-touch gestures (point-anchored pinch-to-zoom, coordinate-aware double-tap, and GPU-accelerated panning)
  const { isInteracting, handleDoubleClick } = useTouchGestures({
    containerRef,
    targetRef: documentSheetRef,
    zoomLevel,
    setZoomLevel,
    minZoom: 40,
    maxZoom: 220,
    disabled: isAnnotating,
    isRotatedSideways,
    sheetSize,
    getFitZoom: computeFitZoom,
  });

  // Exact Rotation-Aware Click Coordinate Mapping
  // When rotated, e.currentTarget.getBoundingClientRect() is the axis-aligned screen box.
  // We transform screen relative coordinates (u, v) into the unrotated document space (x%, y%)
  const handleSheetClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isAnnotating) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Normalized screen position [0, 1] across the visual bounding box
    const u = Math.min(Math.max(clickX / rect.width, 0), 1);
    const v = Math.min(Math.max(clickY / rect.height, 0), 1);

    let docXPct = u * 100;
    let docYPct = v * 100;

    if (rotation === 90) {
      docXPct = v * 100;
      docYPct = (1 - u) * 100;
    } else if (rotation === 180) {
      docXPct = (1 - u) * 100;
      docYPct = (1 - v) * 100;
    } else if (rotation === 270) {
      docXPct = (1 - v) * 100;
      docYPct = u * 100;
    }

    const clampedX = Math.min(Math.max(Math.round(docXPct), 5), 95);
    const clampedY = Math.min(Math.max(Math.round(docYPct), 5), 95);

    setNewNoteCoords({ x: clampedX, y: clampedY });
    setNewTitle("");
    setNewComment("");
    setNewCategory(isCoi ? "COVERAGE" : "EIN");
    setNewSeverity("WARNING");
  };



  const handleCreateNote = () => {
    if (!newNoteCoords || !newTitle.trim()) return;
    const newNote: DiscrepancyNote = {
      id: `note-${Date.now()}`,
      x: newNoteCoords.x,
      y: newNoteCoords.y,
      category: newCategory,
      severity: newSeverity,
      title: newTitle.trim(),
      comment: newComment.trim() || "No additional commentary provided.",
      author: "AP Underwriter",
      createdAt:
        new Date().toLocaleDateString() +
        " " +
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      resolved: false,
    };

    setNotes((prev) => [newNote, ...prev]);
    setActiveNoteId(newNote.id);
    setNewNoteCoords(null);
    setIsAnnotating(false);
  };

  const handleToggleResolveNote = (id: string) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, resolved: !n.resolved } : n))
    );
  };

  const handleDeleteNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (activeNoteId === id) setActiveNoteId(null);
  };

  const handlePresetSelect = (
    presetTitle: string,
    presetCategory: DiscrepancyNote["category"],
    presetSeverity: DiscrepancyNote["severity"],
    presetComment: string
  ) => {
    setNewTitle(presetTitle);
    setNewCategory(presetCategory);
    setNewSeverity(presetSeverity);
    setNewComment(presetComment);
  };

  const activeNotesCount = notes.filter((n) => !n.resolved).length;

  const handleOpenNativeViewer = () => {
    if (
      doc.fileUrl &&
      (doc.fileUrl.startsWith("http://") ||
        doc.fileUrl.startsWith("https://") ||
        doc.fileUrl.startsWith("blob:"))
    ) {
      window.open(doc.fileUrl, "_blank", "noopener,noreferrer");
      return;
    }

    // Escape every dynamic field before interpolating into synthesized HTML
    const escapeHtml = (raw: unknown): string =>
      String(raw ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    // Synthesize clean printable document view in a new browser window/tab
    const isW9Doc = doc.type === "W9";
    const safeFileName = escapeHtml(doc.fileName);
    const safeDocType = escapeHtml(doc.type);
    const safeDocId = escapeHtml(doc.id);
    const safeVendorName = escapeHtml(vendor.name);
    const safeContactEmail = escapeHtml(vendor.contactEmail);
    const safeDocStatus = escapeHtml(doc.status);
    const safeCreatedDate = escapeHtml(new Date(doc.createdAt).toLocaleDateString());
    const safeTaxId = escapeHtml(data.taxIdOrEin || "XX-XXX4109");
    const safeCoverageLabel = escapeHtml(data.coverageLabel || "$2,000,000 GL");
    const safeConfidence = escapeHtml(
      typeof data.confidenceScore === "number" ? data.confidenceScore : 96
    );
    const safeExpirationDate = escapeHtml(data.expirationDate || "2027-10-15");
    const safePaymentTerms = escapeHtml(vendor.paymentTerms);
    const safePaymentStatus = escapeHtml(vendor.paymentStatus);

    const printHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${safeFileName} - Native Browser View</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #525659; color: #111; padding: 20px; display: flex; flex-direction: column; align-items: center; min-height: 100vh; }
    .toolbar { position: sticky; top: 0; z-index: 100; width: 100%; max-width: 840px; background: #323639; color: white; padding: 10px 16px; border-radius: 8px; margin-bottom: 20px; display: flex; align-items: center; justify-content: space-between; font-size: 13px; box-shadow: 0 4px 14px rgba(0,0,0,0.3); }
    .toolbar-title { display: flex; align-items: center; gap: 8px; font-weight: 500; }
    .toolbar button { background: #0284c7; color: white; border: none; padding: 6px 14px; border-radius: 4px; font-weight: 600; cursor: pointer; font-size: 12px; transition: background 0.15s; }
    .toolbar button:hover { background: #0369a1; }
    .page { width: 100%; max-width: 840px; min-height: 1080px; background: white; padding: 48px; border-radius: 2px; box-shadow: 0 8px 28px rgba(0,0,0,0.4); font-size: 12px; line-height: 1.45; }
    h1 { font-size: 18px; font-weight: 900; text-transform: uppercase; margin-bottom: 4px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; }
    .subtitle { font-size: 10px; font-family: monospace; color: #64748b; margin-top: 6px; margin-bottom: 20px; }
    .section { border: 1px solid #cbd5e1; padding: 14px; margin-bottom: 14px; border-radius: 4px; background: #fafafa; }
    .section-title { font-weight: bold; font-size: 11px; text-transform: uppercase; margin-bottom: 8px; color: #334155; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .badge { display: inline-block; background: #e0f2fe; color: #0369a1; padding: 2px 8px; font-size: 10px; font-weight: bold; border-radius: 4px; font-family: monospace; }
    .badge-ok { background: #dcfce7; color: #15803d; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .ocr-box { border: 2px solid #0284c7; background: #f0f9ff; padding: 8px; border-radius: 4px; margin-top: 6px; }
    @media print {
      body { background: white; padding: 0; }
      .toolbar { display: none; }
      .page { box-shadow: none; border: none; max-width: 100%; padding: 24px; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-title">
      <strong>${safeFileName}</strong>
      <span style="color: #94a3b8; font-size: 11px; font-family: monospace;">(${safeDocType})</span>
    </div>
    <div style="display: flex; gap: 8px;">
      <button onclick="window.print()">Print / Save as PDF</button>
      <button onclick="window.close()" style="background: #475569;">Close</button>
    </div>
  </div>
  <div class="page">
    <h1>${isW9Doc ? "Request for Taxpayer Identification Number and Certification (Form W-9)" : "Certificate of Liability Insurance (ACORD 25)"}</h1>
    <div class="subtitle">DOCUMENT ID: ${safeDocId} &bull; VENDOR: ${safeVendorName} &bull; CREATED: ${safeCreatedDate}</div>
    
    <div class="section">
      <div class="section-title">Legal Entity &amp; Insured Information</div>
      <div class="grid">
        <div><strong>Entity Name:</strong> ${safeVendorName}</div>
        <div><strong>Contact:</strong> ${safeContactEmail}</div>
        <div><strong>Compliance Status:</strong> <span class="badge ${doc.status === "VERIFIED" ? "badge-ok" : ""}">${safeDocStatus}</span></div>
        <div><strong>Tax Classification:</strong> Limited Liability Company (LLC)</div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Optical Extraction &amp; Underwriting Verification</div>
      <div class="grid">
        <div>
          <strong>${isW9Doc ? "Masked Tax ID (EIN)" : "General Liability Coverage"}:</strong>
          <div class="ocr-box font-mono">
            <strong>${isW9Doc ? safeTaxId : safeCoverageLabel}</strong>
            <div style="font-size: 9px; color: #0284c7; margin-top: 2px;">OCR CONFIDENCE: ${safeConfidence}% MATCH</div>
          </div>
        </div>
        <div>
          <strong>Policy Expiration Date:</strong>
          <div class="ocr-box font-mono" style="border-color: ${doc.status === "EXPIRED" ? "#e11d48" : "#0284c7"}; background: ${doc.status === "EXPIRED" ? "#fff1f2" : "#f0f9ff"};">
            <strong>${safeExpirationDate}</strong>
            <div style="font-size: 9px; color: ${doc.status === "EXPIRED" ? "#e11d48" : "#0284c7"}; margin-top: 2px;">
              ${doc.status === "EXPIRED" ? "POLICY LAPSED - ACTION REQUIRED" : "ACTIVE POLICY TERM"}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Statutory Audit Certification</div>
      <div class="grid">
        <div><strong>Authorized Signature:</strong> ${data.isSigned ? "Verified &amp; Certified on File" : "Pending Authentication"}</div>
        <div><strong>Payment Terms:</strong> ${safePaymentTerms} (${safePaymentStatus})</div>
      </div>
      <p style="font-size: 11px; color: #64748b; font-family: monospace; margin-top: 12px;">
        Cryptographic Audit Hash: SHA-256 (ACME Enterprise Engine V1.38) &bull; Audited for statutory AP compliance.
      </p>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([printHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleDownload = () => {
    const notesSummary =
      notes.length > 0
        ? notes
            .map(
              (n, i) =>
                `#${i + 1} [${n.severity}] ${n.category}: ${n.title}\n   Status: ${
                  n.resolved ? "RESOLVED" : "ACTIVE DISCREPANCY"
                }\n   Location: (${n.x}%, ${n.y}%)\n   Note: ${n.comment}\n   Logged by: ${
                  n.author
                } at ${n.createdAt}`
            )
            .join("\n\n")
        : "No compliance discrepancy notes recorded.";

    const content = `ACME ENTERPRISE COMPLIANCE ARCHIVE - DOCUMENT AUDIT RECORD
============================================================
DOCUMENT: ${doc.fileName} (ID: ${doc.id})
TYPE: ${doc.type}
STATUS: ${doc.status}
CREATED AT: ${doc.createdAt}
VIEWER ORIENTATION: ${rotation} DEG | ZOOM: ${zoomLevel}%

VENDOR DETAILS:
- Name: ${vendor.name}
- Contact: ${vendor.contactEmail}
- Payment Terms: ${vendor.paymentTerms}
- Payment Status: ${vendor.paymentStatus}

OPTICAL EXTRACTION / AUDIT DATA:
- General Liability / Coverage: ${data.coverageLabel || "$2,000,000 GL"}
- Policy Expiration Date: ${data.expirationDate || "2027-10-15"}
- Masked Tax ID / EIN: ${data.taxIdOrEin || "XX-XXX4109"}
- Underwriting Confidence: ${data.confidenceScore || 96}%
- Authorized Signature: ${data.isSigned ? "VERIFIED & SIGNED" : "UNCONFIRMED"}

COMPLIANCE DISCREPANCY NOTES & AUDIT ANNOTATIONS (${notes.length} total, ${activeNotesCount} active):
------------------------------------------------------------
${notesSummary}

AUTHENTICATION HASH:
SHA256: 4a9f81bc20172901ee7d8a6b47c90823485bb21980312019827361541092a8e1
UNDERWRITER BENCHMARK: Statutory AP Compliance Standard
============================================================`;

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement("a");
    link.href = url;
    link.download = `${doc.fileName.replace(/\.pdf$/i, "")}_AuditRecord.txt`;
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-slate-100 dark:bg-zinc-950/80 border-r border-slate-200 dark:border-zinc-800/80 overflow-hidden select-none">
      {/* Top PDF Controls Toolbar: Guaranteed Single-Row Layout (Inspired by Chrome/Edge PDF Viewers) */}
      <div className="h-10 sm:h-11 px-2.5 sm:px-3 border-b border-slate-200 dark:border-zinc-800/80 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xs flex items-center justify-between gap-1.5 sm:gap-2 flex-nowrap overflow-x-auto no-scrollbar shrink-0 select-none">
        {/* Left: Document Type & File Name */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
          <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 text-[10px] font-mono font-semibold shrink-0">
            <FileText className="w-3 h-3 text-sky-600 dark:text-sky-400" />
            <span className="hidden sm:inline">PDF</span>
          </div>
          <span
            className="text-[11px] sm:text-xs font-mono font-medium text-slate-800 dark:text-zinc-200 truncate max-w-[100px] sm:max-w-[200px]"
            title={doc.fileName}
          >
            {doc.fileName}
          </span>
        </div>

        {/* Right: Integrated PDF Navigation, Zoom, Rotate & Markup Toolbar */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 flex-nowrap">
          {/* Page Indicator */}
          <span className="text-[10px] sm:text-[11px] font-mono text-slate-500 dark:text-zinc-400 px-0.5 shrink-0">
            1/1
          </span>

          {/* Divider */}
          <div className="h-3.5 w-px bg-slate-200 dark:bg-zinc-800 shrink-0 mx-0.5" />

          {/* Zoom Controls Cluster */}
          <div className="flex items-center gap-0.5 bg-slate-100/90 dark:bg-zinc-800/90 p-0.5 rounded-lg border border-slate-200/80 dark:border-zinc-700/60 shrink-0">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomLevel <= 40}
              className="p-1 rounded text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="text-[10px] font-mono font-semibold text-slate-700 dark:text-zinc-300 px-1 py-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 transition-colors cursor-pointer"
              title="Click to toggle between Fit and 100%"
            >
              {zoomLevel}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomLevel >= 175}
              className="p-1 rounded text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Divider */}
          <div className="h-3.5 w-px bg-slate-200 dark:bg-zinc-800 shrink-0 mx-0.5" />

          {/* Single Clockwise Rotate Button with Overlaid Angle Indicator */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={handleRotateCw}
              className={cn(
                "p-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center relative",
                rotation !== 0
                  ? "bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/80"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800"
              )}
              title={
                rotation !== 0
                  ? `Rotated ${rotation}° [R] (Click or press R to rotate)`
                  : "Rotate 90° Clockwise [R]"
              }
            >
              <RotateCw className="w-3.5 h-3.5" />
              {rotation !== 0 && (
                <span className="absolute -top-1 -right-1 text-[8px] font-mono font-bold px-1 rounded-full bg-sky-600 text-white leading-tight shadow-2xs">
                  {rotation}°
                </span>
              )}
            </button>
          </div>

          {/* Divider */}
          <div className="h-3.5 w-px bg-slate-200 dark:bg-zinc-800 shrink-0 mx-0.5" />

          {/* Annotate / Discrepancy Pin Trigger */}
          <button
            type="button"
            onClick={() => {
              setIsAnnotating((prev) => !prev);
              setActiveNoteId(null);
              setNewNoteCoords(null);
            }}
            className={cn(
              "p-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center relative shrink-0",
              isAnnotating
                ? "bg-amber-500 text-white shadow-xs font-semibold"
                : notes.length > 0
                ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800"
            )}
            title={
              isAnnotating
                ? "Annotating Active (Click on document to pin note)"
                : `Compliance Discrepancy Notes (${notes.length})`
            }
          >
            <Highlighter className="w-3.5 h-3.5" />
            {notes.length > 0 && (
              <span
                className={cn(
                  "absolute -top-1 -right-1 text-[8px] font-mono font-bold px-1 rounded-full leading-tight shadow-2xs",
                  isAnnotating
                    ? "bg-amber-800 text-white"
                    : activeNotesCount > 0
                    ? "bg-amber-500 text-white"
                    : "bg-slate-300 dark:bg-zinc-700 text-slate-800 dark:text-zinc-200"
                )}
              >
                {notes.length}
              </span>
            )}
          </button>

          {/* OCR Boxes Toggle */}
          <button
            type="button"
            onClick={() => setShowOcrHighlights((prev) => !prev)}
            className={cn(
              "p-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center shrink-0",
              showOcrHighlights
                ? "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60"
                : "text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
            )}
            title="Toggle Optical OCR Field Highlights"
          >
            {showOcrHighlights ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>

          {/* Native Browser PDF Reader Bridge */}
          <button
            type="button"
            onClick={handleOpenNativeViewer}
            className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex items-center justify-center shrink-0"
            title="Open in Browser Reader / New Tab (Print & Full Screen)"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          {/* Divider */}
          <div className="h-3.5 w-px bg-slate-200 dark:bg-zinc-800 shrink-0 mx-0.5" />

          {/* Download Action */}
          <button
            type="button"
            onClick={handleDownload}
            className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Download Document & Discrepancies Transcript"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Annotation Prompt Banner when in Annotating mode */}
      <AnimatePresence initial={false}>
        {isAnnotating && (
          <motion.div
            key="annotation-banner"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="overflow-hidden shrink-0"
          >
            <div className="bg-amber-500 text-white px-3 py-1.5 text-xs font-medium flex items-center justify-between shadow-inner">
              <div className="flex items-center gap-1.5 truncate">
                <Highlighter className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Click anywhere on the document sheet to pin a compliance discrepancy note.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsAnnotating(false)}
                className="px-2 py-0.5 rounded text-[10px] bg-amber-700 hover:bg-amber-800 transition-colors text-white cursor-pointer shrink-0 ml-2"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PDF Viewport Area: Flex column with margin:auto stage ensures zero negative-offset clipping */}
      <div
        ref={containerRef}
        style={{
          touchAction: isAnnotating ? "auto" : "pan-x pan-y",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
        }}
        className={cn(
          "flex-1 overflow-auto p-4 sm:p-6 flex flex-col bg-slate-200/70 dark:bg-zinc-950/90 relative select-none",
          isInteracting && "cursor-grabbing"
        )}
      >
        {/* If live iframe is available and toggled */}
        {hasRealUrl && useIframeIfAvailable ? (
          <div
            className="m-auto relative flex items-center justify-center shrink-0 transition-all duration-200"
            style={{
              width: `${stageWidth}px`,
              height: `${stageHeight}px`,
            }}
          >
            <div
              style={{
                width: `${sheetSize.width}px`,
                height: `${sheetSize.height}px`,
                position: "absolute",
                left: "50%",
                top: "50%",
                transform: `translate3d(-50%, -50%, 0) rotate(${rotation}deg) scale(${scale})`,
                WebkitTransform: `translate3d(-50%, -50%, 0) rotate(${rotation}deg) scale(${scale})`,
                transformOrigin: "center center",
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
                perspective: 1000,
                willChange: isInteracting ? "transform" : "auto",
                transition: isInteracting ? "none" : "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
              }}
              className="bg-white rounded shadow-xl overflow-hidden border border-slate-300 dark:border-zinc-700 gpu-accelerated"
            >
              <iframe
                src={doc.fileUrl}
                title={doc.fileName}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>
        ) : (
          /* HIGH-FIDELITY VECTOR DOCUMENT SHEET CANVAS (GPU-ACCELERATED) */
          <div
            className="m-auto relative flex items-center justify-center shrink-0 transition-all duration-200"
            style={{
              width: `${stageWidth}px`,
              height: `${stageHeight}px`,
            }}
          >
            <div
              ref={documentSheetRef}
              onClick={handleSheetClick}
              onDoubleClick={handleDoubleClick}
              style={{
                width: `${sheetSize.width}px`,
                position: "absolute",
                left: "50%",
                top: "50%",
                transform: `translate3d(-50%, -50%, 0) rotate(${rotation}deg) scale(${scale})`,
                WebkitTransform: `translate3d(-50%, -50%, 0) rotate(${rotation}deg) scale(${scale})`,
                transformOrigin: "center center",
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
                perspective: 1000,
                willChange: isInteracting ? "transform" : "auto",
                transition: isInteracting ? "none" : "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
              }}
              className={cn(
                "bg-white text-slate-900 rounded-sm shadow-2xl border border-slate-300/80 p-6 sm:p-8 font-sans text-[11px] leading-tight relative select-text selection:bg-slate-900 selection:text-white shrink-0 gpu-accelerated",
                isAnnotating &&
                  "cursor-crosshair ring-2 ring-amber-400 ring-offset-4 ring-offset-slate-200 dark:ring-offset-zinc-900",
                isLowGpu && "shadow-lg border-slate-300"
              )}
            >
              {/* Watermark / Status Stamp */}
              <div className="absolute right-8 top-12 pointer-events-none opacity-20 rotate-[-12deg] z-10 flex flex-col items-center border-4 border-slate-800 rounded px-4 py-1.5 select-none">
                <span className="text-xl font-mono font-black tracking-widest uppercase">
                  {doc.status}
                </span>
                <span className="text-[9px] font-mono tracking-wider">
                  AUDITED: {new Date(doc.createdAt).toLocaleDateString()}
                </span>
              </div>

              {/* ======================================================= */}
              {/* INTERACTIVE COMPLIANCE DISCREPANCY MARKUP LAYER */}
              {/* ======================================================= */}
              <div className="absolute inset-0 pointer-events-none z-20">
                {notes.map((note, idx) => {
                  const isActive = activeNoteId === note.id;
                  const isCritical = note.severity === "CRITICAL";
                  const isWarning = note.severity === "WARNING";

                  return (
                    <div
                      key={`${note.id}-${idx}`}
                      style={{ left: `${note.x}%`, top: `${note.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
                    >
                      {/* Discrepancy Pin Button: Unrotated relative to screen so numbers/icons are always upright */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveNoteId(isActive ? null : note.id);
                        }}
                        style={{
                          transform: `rotate(${-rotation}deg)`,
                          transformOrigin: "center center",
                          transition: "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
                        }}
                        className={cn(
                          "w-6 h-6 rounded-full flex items-center justify-center font-mono text-[10px] font-bold shadow-md cursor-pointer transition-colors",
                          note.resolved
                            ? "bg-emerald-600 text-white ring-2 ring-emerald-300"
                            : isCritical
                            ? "bg-rose-600 text-white ring-2 ring-rose-300 animate-pulse"
                            : isWarning
                            ? "bg-amber-500 text-white ring-2 ring-amber-300"
                            : "bg-sky-600 text-white ring-2 ring-sky-300"
                        )}
                        title={`Discrepancy #${idx + 1}: ${note.title} (${note.severity})`}
                      >
                        {note.resolved ? <Check className="w-3 h-3" /> : idx + 1}
                      </button>

                      {/* Active Note Detail Popover: Unrotated relative to screen so text is always right-side up */}
                      <AnimatePresence>
                        {isActive && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              transform: `translate(-50%, 0) rotate(${-rotation}deg)`,
                              transformOrigin: "top center",
                              transition: "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
                            }}
                            className="absolute left-1/2 mt-2 z-30"
                          >
                            <motion.div
                              key={`note-popover-${note.id}`}
                              initial={{ opacity: 0, scale: 0.94, y: -4 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.94, y: -4 }}
                              transition={{ duration: 0.15, ease: "easeOut" }}
                              className="w-64 origin-top bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-xl shadow-2xl p-3 text-left font-sans select-text"
                            >
                              <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2 mb-2">
                                <div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={cn(
                                        "text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase",
                                        note.resolved
                                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                          : isCritical
                                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                          : isWarning
                                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                          : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                                      )}
                                    >
                                      {note.category}
                                    </span>
                                    <span className="text-[9px] font-mono text-slate-400">
                                      #{idx + 1}
                                    </span>
                                  </div>
                                  <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100 mt-1 leading-tight">
                                    {note.title}
                                  </h4>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setActiveNoteId(null)}
                                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-normal mb-2.5">
                                {note.comment}
                              </p>

                              <div className="text-[9px] font-mono text-slate-400 dark:text-zinc-500 mb-2.5">
                                {note.author} · {note.createdAt}
                              </div>

                              <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-100 dark:border-zinc-800">
                                <button
                                  type="button"
                                  onClick={() => handleToggleResolveNote(note.id)}
                                  className={cn(
                                    "px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer",
                                    note.resolved
                                      ? "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200"
                                      : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-800/60"
                                  )}
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{note.resolved ? "Reopen" : "Mark Resolved"}</span>
                                </button>

                                <HoldConfirmButton
                                  onConfirm={() => handleDeleteNote(note.id)}
                                  holdDurationMs={1200}
                                  variant="ring"
                                  tone="rose"
                                  icon={<Trash2 className="w-3.5 h-3.5" />}
                                  className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                  title="Delete note"
                                  aria-label="Delete note"
                                />
                              </div>
                            </motion.div>
                          </div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              {/* Document Header Rendering Based on doc.type */}
              {isCoi ? (
                /* ======================================================= */
                /* ACORD 25 CERTIFICATE OF LIABILITY INSURANCE */
                /* ======================================================= */
                <div className="space-y-4">
                  {/* Form Title & Top Metadata */}
                  <div className="border-b-2 border-slate-900 pb-2 flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-black tracking-wider uppercase">
                        CERTIFICATE OF LIABILITY INSURANCE
                      </h2>
                      <p className="text-[9px] font-mono text-slate-500 mt-0.5">
                        ACORD 25 (2016/03) · STANDARD REVISED UNDERWRITING EDITION
                      </p>
                    </div>
                    <div className="text-right font-mono text-[9px] text-slate-600">
                      <div>DATE (MM/DD/YYYY)</div>
                      <div className="font-bold text-slate-900">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div className="text-[8px] text-slate-500 leading-normal italic border border-slate-200 p-1.5 bg-slate-50">
                    THIS CERTIFICATE IS ISSUED AS A MATTER OF INFORMATION ONLY AND CONFERS NO RIGHTS
                    UPON THE CERTIFICATE HOLDER. THIS CERTIFICATE DOES NOT AFFIRMATIVELY OR
                    NEGATIVELY AMEND, EXTEND OR ALTER THE COVERAGE AFFORDED BY THE POLICIES BELOW.
                  </div>

                  {/* Producer & Insured 2-Column Section */}
                  <div className="grid grid-cols-2 gap-3 border border-slate-300 p-2.5 bg-slate-50/40">
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-slate-700 block uppercase">
                        PRODUCER
                      </span>
                      <p className="font-semibold text-slate-900">
                        Apex Underwriting &amp; Risk Partners LLC
                      </p>
                      <p className="text-slate-600 text-[10px]">
                        100 Financial Center, Suite 400
                        <br />
                        New York, NY 10005
                      </p>
                      <p className="text-slate-600 text-[10px] font-mono">
                        Phone: (800) 555-0199
                      </p>
                    </div>

                    <div className="space-y-1 relative">
                      <span className="text-[9px] font-bold text-slate-700 block uppercase">
                        INSURED
                      </span>
                      {/* Bounding box around Insured Name */}
                      <div
                        className={cn(
                          "p-1 rounded transition-all duration-200 cursor-pointer",
                          showOcrHighlights &&
                            "bg-sky-100/70 border border-sky-400 ring-2 ring-sky-300/40",
                          highlightedField === "vendorName" &&
                            "bg-amber-100/90 border-amber-500 ring-4 ring-amber-400/80 shadow-md animate-pulse"
                        )}
                        onClick={() =>
                          onSelectField?.(highlightedField === "vendorName" ? null : "vendorName")
                        }
                      >
                        <div className="flex items-center justify-between">
                          <p className="font-bold text-slate-900 text-xs">{vendor.name}</p>
                          {showOcrHighlights && (
                            <span className="text-[8px] font-mono font-bold text-sky-700 bg-sky-200 px-1 rounded">
                              OCR: VENDOR
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 text-[10px]">
                          Corporate Procurement Headquarters
                          <br />
                          Vendor Contact: {vendor.contactEmail}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Insurers Affording Coverage */}
                  <div className="border border-slate-300 p-2 bg-white">
                    <div className="flex items-center justify-between text-[9px] font-bold text-slate-700 uppercase border-b border-slate-200 pb-1 mb-1.5">
                      <span>INSURERS AFFORDING COVERAGE</span>
                      <span>NAIC #</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px]">
                      <div className="flex justify-between">
                        <span>
                          <strong className="font-mono">INSURER A:</strong> Travelers Indemnity
                          Company
                        </span>
                        <span className="font-mono text-slate-500">25674</span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          <strong className="font-mono">INSURER B:</strong> Hartford Fire Insurance Co
                        </span>
                        <span className="font-mono text-slate-500">19682</span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          <strong className="font-mono">INSURER C:</strong> Zurich American Insurance
                        </span>
                        <span className="font-mono text-slate-500">16535</span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          <strong className="font-mono">INSURER D:</strong> Federal Insurance Co
                          (Chubb)
                        </span>
                        <span className="font-mono text-slate-500">20281</span>
                      </div>
                    </div>
                  </div>

                  {/* Coverages Table */}
                  <div className="border-2 border-slate-800 text-[9px]">
                    <div className="bg-slate-900 text-white font-bold p-1 text-center tracking-wider">
                      COVERAGES · CERTIFICATE NUMBER: AC-{doc.id.slice(-6).toUpperCase()}
                    </div>

                    <div className="grid grid-cols-12 bg-slate-100 font-bold border-b border-slate-300 p-1 text-slate-700 text-center">
                      <span className="col-span-5 text-left pl-1">TYPE OF INSURANCE</span>
                      <span className="col-span-3">POLICY NUMBER</span>
                      <span className="col-span-2">POLICY EXP (MM/DD/YYYY)</span>
                      <span className="col-span-2 text-right pr-1">LIMITS</span>
                    </div>

                    {/* General Liability Row */}
                    <div
                      className={cn(
                        "grid grid-cols-12 p-2 border-b border-slate-300 items-center transition-all duration-200 cursor-pointer",
                        showOcrHighlights &&
                          "bg-emerald-50/60 border-l-4 border-l-emerald-500 ring-1 ring-emerald-300/60",
                        highlightedField === "coverage" &&
                          "bg-emerald-100/90 border-l-4 border-l-emerald-600 ring-4 ring-emerald-400/80 shadow-md animate-pulse"
                      )}
                      onClick={() =>
                        onSelectField?.(highlightedField === "coverage" ? null : "coverage")
                      }
                    >
                      <div className="col-span-5">
                        <div className="flex items-center gap-1 font-bold text-slate-900">
                          <span className="w-2.5 h-2.5 border border-slate-900 bg-slate-900 flex items-center justify-center text-[7px] text-white">
                            ✓
                          </span>
                          <span>COMMERCIAL GENERAL LIABILITY</span>
                        </div>
                        <div className="text-[8px] text-slate-500 pl-4 mt-0.5">
                          [X] CLAIMS-MADE [X] OCCUR · GEN AGGREGATE LIMIT APPLIES PER: POLICY
                        </div>
                        {showOcrHighlights && (
                          <span className="inline-block mt-1 text-[8px] font-mono font-bold text-emerald-800 bg-emerald-100 px-1 py-0.2 rounded">
                            CONFIDENCE: {data.confidenceScore || 96}% · ACORD VERIFIED
                          </span>
                        )}
                      </div>

                      <div className="col-span-3 text-center font-mono font-semibold text-slate-800">
                        GL-849201-B
                      </div>

                      {/* Expiration Date with Highlight */}
                      <div className="col-span-2 text-center">
                        <div
                          className={cn(
                            "font-mono font-bold px-1 py-0.5 rounded transition-all duration-200 cursor-pointer",
                            isExpired
                              ? "bg-rose-100 text-rose-700 border border-rose-300"
                              : "text-slate-900",
                            highlightedField === "expiration" &&
                              "bg-amber-100 text-amber-900 border-2 border-amber-500 ring-4 ring-amber-400/80 shadow-md animate-pulse"
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectField?.(
                              highlightedField === "expiration" ? null : "expiration"
                            );
                          }}
                        >
                          {data.expirationDate || "2027-10-15"}
                        </div>
                      </div>

                      {/* Limits with Highlight */}
                      <div className="col-span-2 text-right pr-1">
                        <div className="font-mono font-bold text-slate-900 text-[10px]">
                          {data.coverageLabel || "$2,000,000"}
                        </div>
                        <div className="text-[8px] text-slate-500">EACH OCCURRENCE</div>
                        <div className="font-mono text-slate-700 text-[9px] mt-0.5">$4,000,000 AGG</div>
                      </div>
                    </div>

                    {/* Automobile Liability Row */}
                    <div className="grid grid-cols-12 p-1.5 border-b border-slate-200 items-center text-slate-700">
                      <div className="col-span-5">
                        <span className="font-semibold text-slate-900">AUTOMOBILE LIABILITY</span>
                        <div className="text-[8px] text-slate-500">[X] ANY AUTO [X] OWNED AUTOS</div>
                      </div>
                      <div className="col-span-3 text-center font-mono">CA-510294-A</div>
                      <div className="col-span-2 text-center font-mono">
                        {data.expirationDate || "2027-10-15"}
                      </div>
                      <div className="col-span-2 text-right pr-1 font-mono font-semibold">
                        $1,000,000 CSL
                      </div>
                    </div>

                    {/* Umbrella / Excess Liability */}
                    <div className="grid grid-cols-12 p-1.5 border-b border-slate-200 items-center text-slate-700">
                      <div className="col-span-5">
                        <span className="font-semibold text-slate-900">EXCESS / UMBRELLA LIAB</span>
                        <div className="text-[8px] text-slate-500">[X] OCCUR [ ] CLAIMS-MADE</div>
                      </div>
                      <div className="col-span-3 text-center font-mono">UMB-719302-C</div>
                      <div className="col-span-2 text-center font-mono">
                        {data.expirationDate || "2027-10-15"}
                      </div>
                      <div className="col-span-2 text-right pr-1 font-mono font-semibold">
                        $5,000,000 EACH
                      </div>
                    </div>

                    {/* Workers Compensation */}
                    <div className="grid grid-cols-12 p-1.5 items-center text-slate-700">
                      <div className="col-span-5">
                        <span className="font-semibold text-slate-900">
                          WORKERS COMPENSATION &amp; EMPLOYERS&apos; LIABILITY
                        </span>
                      </div>
                      <div className="col-span-3 text-center font-mono">WC-304918-X</div>
                      <div className="col-span-2 text-center font-mono">
                        {data.expirationDate || "2027-10-15"}
                      </div>
                      <div className="col-span-2 text-right pr-1 font-mono font-semibold">
                        STATUTORY LIMITS
                      </div>
                    </div>
                  </div>

                  {/* Certificate Holder & Signature */}
                  <div className="grid grid-cols-2 gap-3 border border-slate-300 p-2.5 bg-slate-50/50">
                    <div>
                      <span className="text-[9px] font-bold text-slate-700 block uppercase mb-1">
                        CERTIFICATE HOLDER
                      </span>
                      <p className="font-bold text-slate-900">Acme Enterprise Global Operations Inc.</p>
                      <p className="text-[10px] text-slate-600">
                        100 Technology Plaza, 14th Floor
                        <br />
                        Attn: Accounts Payable &amp; Vendor Compliance
                        <br />
                        San Francisco, CA 94105
                      </p>
                    </div>

                    <div className="flex flex-col justify-between pl-2 border-l border-slate-200">
                      <span className="text-[9px] font-bold text-slate-700 block uppercase">
                        AUTHORIZED REPRESENTATIVE
                      </span>
                      <div className="mt-2 pt-2 border-t border-slate-400">
                        <div className="font-serif italic text-sm text-slate-800">
                          J. R. Harrington, CIC
                        </div>
                        <div className="text-[8px] font-mono text-slate-500 mt-0.5 flex items-center gap-1">
                          <ShieldCheck className="w-2.5 h-2.5 text-emerald-600" />
                          <span>DIGITALLY SIGNED &amp; NOTARIZED</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : isW9 ? (
                /* ======================================================= */
                /* IRS FORM W-9 */
                /* ======================================================= */
                <div className="space-y-4">
                  {/* W9 Header Banner */}
                  <div className="border-b-2 border-slate-900 pb-2 grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-3 border-r border-slate-300 pr-2">
                      <h2 className="text-xl font-black font-serif tracking-tight">Form W-9</h2>
                      <p className="text-[8px] text-slate-500">(Rev. March 2024)</p>
                      <p className="text-[8px] text-slate-500">Department of the Treasury</p>
                      <p className="text-[8px] text-slate-500">Internal Revenue Service</p>
                    </div>
                    <div className="col-span-6 text-center">
                      <h3 className="text-xs font-black tracking-wider uppercase font-sans">
                        Request for Taxpayer Identification Number and Certification
                      </h3>
                      <p className="text-[9px] text-slate-600 italic mt-0.5">
                        Go to www.irs.gov/FormW9 for instructions and the latest information.
                      </p>
                    </div>
                    <div className="col-span-3 text-right font-mono text-[9px] text-slate-600">
                      <span className="border border-slate-800 px-1.5 py-0.5 font-bold">
                        Give Form to Requester
                      </span>
                    </div>
                  </div>

                  {/* Line 1 - 3 */}
                  <div className="border border-slate-300 divide-y divide-slate-200 bg-white">
                    <div className="p-2">
                      <div className="flex justify-between items-center text-[9px] text-slate-600">
                        <span>1 Name of entity/individual (as shown on your income tax return):</span>
                        {showOcrHighlights && (
                          <span className="text-[8px] font-mono font-bold text-sky-700 bg-sky-100 px-1 rounded">
                            OCR: LEGAL ENTITY
                          </span>
                        )}
                      </div>
                      <div
                        className={cn(
                          "font-bold text-slate-900 text-xs px-1 py-0.5 mt-0.5 transition-all duration-200 cursor-pointer",
                          showOcrHighlights &&
                            "bg-sky-50 border border-sky-300 rounded ring-1 ring-sky-200",
                          highlightedField === "vendorName" &&
                            "bg-amber-100 border-2 border-amber-500 rounded ring-4 ring-amber-400/80 shadow-md animate-pulse"
                        )}
                        onClick={() =>
                          onSelectField?.(highlightedField === "vendorName" ? null : "vendorName")
                        }
                      >
                        {vendor.name}
                      </div>
                    </div>

                    <div className="p-2">
                      <div className="text-[9px] text-slate-600">
                        2 Business name/disregarded entity name, if different from above:
                      </div>
                      <div className="text-slate-700 font-medium px-1 text-xs">
                        {vendor.name} Enterprises Division
                      </div>
                    </div>

                    <div className="p-2">
                      <div className="text-[9px] text-slate-600 mb-1">
                        3 Check appropriate box for federal tax classification:
                      </div>
                      <div className="flex items-center gap-3 text-[10px] text-slate-800">
                        <span>[ ] Individual/sole proprietor</span>
                        <span>[ ] C Corporation</span>
                        <span>[ ] S Corporation</span>
                        <span className="font-bold text-slate-900 flex items-center gap-1">
                          <span className="w-3 h-3 bg-slate-900 text-white flex items-center justify-center text-[8px]">
                            ✓
                          </span>
                          Limited Liability Company (LLC)
                        </span>
                      </div>
                    </div>

                    <div className="p-2 grid grid-cols-2 gap-2 text-[10px]">
                      <div>
                        <div className="text-[9px] text-slate-600">
                          5 Address (number, street, and apt. or suite no.):
                        </div>
                        <div className="font-medium text-slate-900">
                          1200 Innovation Parkway, Suite 100
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] text-slate-600">6 City, state, and ZIP code:</div>
                        <div className="font-medium text-slate-900">Austin, TX 78701</div>
                      </div>
                    </div>
                  </div>

                  {/* Part I: Taxpayer Identification Number */}
                  <div
                    className={cn(
                      "border-2 border-slate-800 p-3 transition-all duration-200 cursor-pointer",
                      showOcrHighlights &&
                        "bg-emerald-50/70 border-emerald-600 ring-2 ring-emerald-300/60",
                      highlightedField === "taxId" &&
                        "bg-emerald-100/90 border-emerald-700 ring-4 ring-emerald-400/80 shadow-md animate-pulse"
                    )}
                    onClick={() =>
                      onSelectField?.(highlightedField === "taxId" ? null : "taxId")
                    }
                  >
                    <div className="flex items-center justify-between border-b border-slate-300 pb-1 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-slate-900 text-white font-black px-1.5 py-0.5 text-[10px]">
                          Part I
                        </span>
                        <span className="font-bold text-xs uppercase text-slate-900">
                          Taxpayer Identification Number (TIN)
                        </span>
                      </div>
                      {showOcrHighlights && (
                        <span className="text-[8px] font-mono font-bold text-emerald-800 bg-emerald-200 px-1.5 py-0.5 rounded">
                          OCR MATCH 99% CONFIDENCE
                        </span>
                      )}
                    </div>

                    <p className="text-[9px] text-slate-600 leading-tight mb-2">
                      Enter your TIN in the appropriate box. The TIN provided must match the name given on
                      line 1 to avoid backup withholding.
                    </p>

                    <div className="flex items-center justify-between gap-4 pt-1">
                      <div className="text-[10px] font-bold text-slate-700">
                        Employer Identification Number (EIN):
                      </div>
                      <div className="flex items-center gap-1 font-mono text-sm font-bold bg-white px-3 py-1.5 border-2 border-slate-900 rounded shadow-xs">
                        <span className="tracking-widest text-slate-900">
                          {data.taxIdOrEin || "XX-XXX4109"}
                        </span>
                        <ShieldCheck className="w-4 h-4 text-emerald-600 ml-2" />
                      </div>
                    </div>
                  </div>

                  {/* Part II: Certification */}
                  <div className="border border-slate-300 p-2.5 bg-slate-50/50 space-y-1.5">
                    <div className="flex items-center gap-2 border-b border-slate-300 pb-1">
                      <span className="bg-slate-900 text-white font-black px-1.5 py-0.5 text-[10px]">
                        Part II
                      </span>
                      <span className="font-bold text-xs uppercase text-slate-900">Certification</span>
                    </div>
                    <p className="text-[8px] text-slate-600 leading-tight">
                      Under penalties of perjury, I certify that: 1. The number shown on this form is my
                      correct taxpayer identification number; 2. I am not subject to backup
                      withholding; and 3. I am a U.S. citizen or other U.S. person.
                    </p>

                    <div className="pt-2 border-t border-slate-300 flex items-center justify-between">
                      <div>
                        <span className="text-[9px] font-bold text-slate-700 block">Sign Here:</span>
                        <div className="font-serif italic text-base text-slate-900">
                          Authorized Fiscal Officer
                        </div>
                      </div>
                      <div className="text-right font-mono text-[9px] text-slate-600">
                        <div>DATE CERTIFIED:</div>
                        <div className="font-bold text-slate-900">
                          {new Date(doc.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* ======================================================= */
                /* GENERIC COMMERCIAL INVOICE / OTHER COMPLIANCE DOCUMENT */
                /* ======================================================= */
                <div className="space-y-4">
                  <div className="border-b-2 border-slate-900 pb-2 flex justify-between items-center">
                    <div>
                      <h2 className="text-sm font-black tracking-wider uppercase">
                        ENTERPRISE COMPLIANCE DOCUMENT
                      </h2>
                      <p className="text-[9px] font-mono text-slate-500">
                        TYPE: {doc.type} · ID: {doc.id}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[9px]">
                      <div>RECORD CREATED</div>
                      <div className="font-bold">{new Date(doc.createdAt).toLocaleDateString()}</div>
                    </div>
                  </div>

                  <div className="p-3 border border-slate-300 bg-slate-50 space-y-2">
                    <div className="font-semibold text-slate-900 text-xs">
                      File: {doc.fileName}
                    </div>
                    <p className="text-slate-600 text-[10px]">
                      Associated Vendor: {vendor.name} ({vendor.contactEmail})
                    </p>
                    <p className="text-slate-600 text-[10px]">
                      Extracted Tax Identification / Reference:{" "}
                      <strong className="font-mono">{data.taxIdOrEin || "XX-XXX4109"}</strong>
                    </p>
                    <p className="text-slate-600 text-[10px]">
                      Coverage / Policy Expiration:{" "}
                      <strong className="font-mono">{data.expirationDate || "2027-10-15"}</strong>
                    </p>
                  </div>
                </div>
              )}

              {/* Document Bottom Security Strip */}
              <div className="mt-6 pt-3 border-t border-slate-300 flex items-center justify-between text-[8px] font-mono text-slate-400">
                <div className="flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  <span>CRYPTOGRAPHIC AUDIT PASSED · ACME ENGINE V1.35.1</span>
                </div>
                <div>PAGE 1 OF 1</div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* ADD DISCREPANCY NOTE MODAL DIALOG */}
        {/* ======================================================= */}
        <AnimatePresence
          onExitComplete={() => {
            if (!newNoteCoords) setCachedNoteCoords(null);
          }}
        >
          {newNoteCoords && activeNoteCoords && (
            <motion.div
              key="new-note-modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setNewNoteCoords(null)}
              className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs cursor-default"
            >
              <motion.div
                key="new-note-modal-card"
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-xl shadow-2xl border border-slate-200 dark:border-zinc-700 p-4 font-sans text-xs cursor-default"
              >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 pb-2 mb-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-md bg-amber-100 dark:bg-amber-950/80 flex items-center justify-center text-amber-700 dark:text-amber-400">
                    <Flag className="w-3.5 h-3.5" />
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-zinc-100 text-sm">
                    Pin Compliance Discrepancy
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setNewNoteCoords(null)}
                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Preset Discrepancy Suggestions */}
              <div className="mb-3">
                <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 block mb-1">
                  Quick Presets:
                </span>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetSelect(
                        "Insufficient Policy Limit",
                        "COVERAGE",
                        "CRITICAL",
                        "General aggregate or per-occurrence limit falls below required $1,000,000 threshold."
                      )
                    }
                    className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 cursor-pointer transition-colors"
                  >
                    Limit Below Threshold
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetSelect(
                        "Expired Policy Period",
                        "EXPIRATION",
                        "CRITICAL",
                        "Policy expiration date has elapsed; active certificate endorsement demanded."
                      )
                    }
                    className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 cursor-pointer transition-colors"
                  >
                    Expired Policy
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetSelect(
                        "EIN Digit Mismatch",
                        "EIN",
                        "WARNING",
                        "Extracted Employer Identification Number differs from vendor tax record."
                      )
                    }
                    className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 cursor-pointer transition-colors"
                  >
                    EIN Mismatch
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePresetSelect(
                        "Missing Broker Signature",
                        "SIGNATURE",
                        "WARNING",
                        "Authorized representative signature block is unverified or blank."
                      )
                    }
                    className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 cursor-pointer transition-colors"
                  >
                    Missing Signature
                  </button>
                </div>
              </div>

              {/* Form Fields */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 block mb-1">
                      Category
                    </label>
                    <SmartDropdown<string>
                      value={newCategory}
                      onChange={(val) => setNewCategory(val as any)}
                      options={[
                        { value: "COVERAGE", label: "Coverage Limit" },
                        { value: "EXPIRATION", label: "Expiration Date" },
                        { value: "EIN", label: "EIN / Tax ID" },
                        { value: "SIGNATURE", label: "Signature" },
                        { value: "ENTITY", label: "Legal Entity" },
                        { value: "OTHER", label: "Other Discrepancy" },
                      ]}
                      isDarkMode={isDarkMode}
                      fullWidth={true}
                      defaultPlacement="down"
                      ariaLabel="Select discrepancy category"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 block mb-1">
                      Severity
                    </label>
                    <SmartDropdown<string>
                      value={newSeverity}
                      onChange={(val) => setNewSeverity(val as any)}
                      options={[
                        { value: "CRITICAL", label: "Critical (Blocks AP)" },
                        { value: "WARNING", label: "Warning (Review Needed)" },
                        { value: "INFO", label: "Informational Note" },
                      ]}
                      isDarkMode={isDarkMode}
                      fullWidth={true}
                      defaultPlacement="down"
                      ariaLabel="Select discrepancy severity"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 block mb-1">
                    Discrepancy Title
                  </label>
                  <EmojiInput
                    type="text"
                    value={newTitle}
                    onValueChange={setNewTitle}
                    placeholder="e.g. Policy aggregate threshold not met"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 text-xs"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 block mb-1">
                    Auditor Commentary / Instructions
                  </label>
                  <EmojiTextarea
                    rows={3}
                    value={newComment}
                    onValueChange={setNewComment}
                    placeholder="Provide remediation steps or context for AP and procurement..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 text-xs"
                  />
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
                  <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 whitespace-nowrap shrink-0">
                    Pinned at ({activeNoteCoords.x}%, {activeNoteCoords.y}%)
                  </span>
                  <div className="flex items-center gap-2 shrink-0 ml-auto whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setNewNoteCoords(null)}
                      className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newTitle.trim()}
                      onClick={handleCreateNote}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Pin Discrepancy
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ======================================================= */}
      {/* BOTTOM COMPLIANCE NOTES / DISCREPANCY AUDIT DRAWER */}
      {/* ======================================================= */}
      <div className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
        <div
          onClick={() => setShowNotesDrawer((prev) => !prev)}
          className="px-3 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/60 transition-colors"
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 truncate">
            <Flag className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
              <span className="sm:hidden">Notes</span>
              <span className="hidden sm:inline">Compliance Discrepancies &amp; Notes</span>
            </span>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 shrink-0">
              {notes.length}
            </span>
            {activeNotesCount > 0 && (
              <span className="text-[10px] font-mono text-rose-600 dark:text-rose-400 font-semibold shrink-0">
                ({activeNotesCount} active)
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsAnnotating(true);
              }}
              className="px-2.5 py-1 rounded text-[10px] font-mono font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/80 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span>Add Note</span>
            </button>
            {showNotesDrawer ? (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </div>
        </div>

        {/* Collapsible Notes List */}
        <AnimatePresence initial={false}>
          {showNotesDrawer && (
            <motion.div
              key="pdf-notes-drawer"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <div className="p-3 border-t border-slate-200 dark:border-zinc-800 max-h-48 overflow-y-auto space-y-2 text-xs">
                {notes.length > 0 ? (
                  notes.map((note, idx) => (
                    <div
                      key={`drawer-${note.id}-${idx}`}
                      onClick={() => setActiveNoteId(note.id)}
                      className={cn(
                        "p-2.5 rounded-lg border transition-all cursor-pointer flex items-start justify-between gap-3",
                        activeNoteId === note.id
                          ? "border-amber-400 bg-amber-50/50 dark:bg-amber-950/30"
                          : "border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/40 hover:border-slate-300 dark:hover:border-zinc-700"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[9px] font-bold text-slate-400">
                            #{idx + 1}
                          </span>
                          <span
                            className={cn(
                              "text-[9px] font-mono font-bold px-1.5 py-0.2 rounded uppercase",
                              note.severity === "CRITICAL"
                                ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                : note.severity === "WARNING"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                            )}
                          >
                            {note.category}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-zinc-100 truncate">
                            {note.title}
                          </span>
                          {note.resolved && (
                            <span className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                              <Check className="w-2.5 h-2.5" />
                              Resolved
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1 line-clamp-2">
                          {note.comment}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleResolveNote(note.id);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-emerald-600 cursor-pointer"
                          title={note.resolved ? "Reopen discrepancy" : "Mark resolved"}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <HoldConfirmButton
                          onConfirm={() => handleDeleteNote(note.id)}
                          holdDurationMs={1200}
                          variant="ring"
                          tone="rose"
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                          className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete note"
                          aria-label="Delete note"
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-center text-slate-400 dark:text-zinc-500 font-mono text-xs">
                    No discrepancies or compliance notes flagged on this document.
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
