"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import QRCode from "qrcode";
import {
  QrCode,
  X,
  Copy,
  Check,
  Download,
  ExternalLink,
  Smartphone,
  ShieldCheck,
  RefreshCw,
  Lock,
  Printer,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Vendor, Document } from "@/types/compliance";
import { buildVerificationUrl, generateVerificationHash } from "@/lib/verification";
import { useEscapeLayer } from "@/lib/escapeStack";
import { PrintableVerificationCertificate } from "@/components/verification/PrintableVerificationCertificate";
import { BottomSheet } from "@/components/ui/BottomSheet";

export interface DocumentQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: Document | null;
  vendor: Vendor | null;
  isDarkMode?: boolean;
  onNotify?: (title: string, message: string, type?: "success" | "warning" | "error" | "info") => void;
}

export function DocumentQrModal({
  isOpen,
  onClose,
  document: doc,
  vendor,
  isDarkMode = false,
  onNotify,
}: DocumentQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [showPrintCertificate, setShowPrintCertificate] = useState<boolean>(false);
  const qrImageRef = useRef<HTMLImageElement | null>(null);
  const [cachedTarget, setCachedTarget] = useState<{
    doc: Document;
    vendor: Vendor;
  } | null>(doc && vendor ? { doc, vendor } : null);

  if (doc && vendor && (cachedTarget?.doc !== doc || cachedTarget?.vendor !== vendor)) {
    setCachedTarget({ doc, vendor });
  }

  const activeDoc = doc || cachedTarget?.doc || null;
  const activeVendor = vendor || cachedTarget?.vendor || null;

  const verificationUrl =
    doc && vendor
      ? buildVerificationUrl(
          doc.id,
          vendor.id,
          typeof window !== "undefined" ? window.location.origin : undefined
        )
      : "";

  const verificationHash = doc && vendor ? generateVerificationHash(doc.id, vendor.id) : "";
  const isGenerating = isOpen && !!verificationUrl && !qrDataUrl;

  // Generate QR Code data URL whenever doc or vendor changes
  useEffect(() => {
    if (!isOpen || !verificationUrl) return;

    let isMounted = true;

    QRCode.toDataURL(verificationUrl, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: "H",
      color: {
        dark: "#09090b", // Deep zinc
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (isMounted) {
          setQrDataUrl(url);
        }
      })
      .catch((err) => {
        console.error("Failed to generate QR code:", err);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, verificationUrl]);

  // Copy Verification Link
  const handleCopyLink = async () => {
    if (!verificationUrl) return;
    try {
      await navigator.clipboard.writeText(verificationUrl);
      setCopied(true);
      if (onNotify) {
        onNotify("Verification Link Copied", "Direct mobile verification URL copied to clipboard", "success");
      }
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  // Download High-Resolution QR Code (PNG)
  const handleDownloadQr = () => {
    if (!qrDataUrl || !doc || !vendor) return;

    const link = window.document.createElement("a");
    const vendorSlug = vendor.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const docSlug = doc.type.toLowerCase();
    link.download = `verify-${vendorSlug}-${docSlug}-qr.png`;
    link.href = qrDataUrl;
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);

    if (onNotify) {
      onNotify("QR Code Downloaded", `Saved verification stamp for ${vendor.name}`, "info");
    }
  };

  // Close on Escape (priority 70, below PrintableVerificationCertificate at 80)
  useEscapeLayer(isOpen && !showPrintCertificate, onClose, 70);

  const isCompliant =
    Boolean(activeDoc && activeVendor) &&
    (activeDoc?.status === "VERIFIED" ||
      activeDoc?.status === "COMPLIANT" ||
      activeVendor?.complianceStatus === "VERIFIED" ||
      activeVendor?.complianceStatus === "COMPLIANT");

  return (
    <>
      <BottomSheet
        open={Boolean(isOpen && activeDoc && activeVendor)}
        onClose={onClose}
        ariaLabel="Instant Mobile Verification"
        zIndexClass="z-70"
        maxWidthClass="sm:max-w-lg"
        heightClassName="max-h-[92dvh]"
        onExitComplete={() => {
          if (!isOpen) setCachedTarget(null);
        }}
        surfaceClassName={cn(
          "transition-all duration-200",
          isDarkMode
            ? "bg-[#121318] border-zinc-800 text-zinc-100 shadow-black/90"
            : "bg-white border-slate-200 text-slate-900 shadow-slate-400/50"
        )}
      >
        {activeDoc && activeVendor && (
          <>
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 transition-colors",
                  isDarkMode
                    ? "bg-zinc-900 border-zinc-800 text-zinc-100"
                    : "bg-slate-100 border-slate-200 text-slate-900"
                )}
              >
                <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="min-w-0">
                <h3
                  id="qr-modal-title"
                  className="font-semibold text-sm sm:text-base text-slate-900 dark:text-zinc-100 tracking-tight leading-none truncate"
                >
                  Instant Mobile Verification
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
                  Scan to verify {activeVendor.name}&apos;s {activeDoc.type} certificate
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-400 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                title="Close [Esc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col">
            {/* Left QR Column */}
            <div className="flex-1 flex flex-col items-center justify-center text-center">
              {/* QR Code Presentation Frame */}
              <div
                className={cn(
                  "relative p-4 rounded-2xl border transition-all duration-200 shadow-sm flex flex-col items-center justify-center bg-white",
                  isDarkMode ? "border-zinc-800 shadow-black/80" : "border-slate-200 shadow-slate-200/50"
                )}
              >
                {isGenerating ? (
                  <div className="w-56 h-56 flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-zinc-500">
                    <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
                    <span className="text-xs font-mono">Generating QR...</span>
                  </div>
                ) : (
                  <div className="relative group">
                    {/* Rendered QR Image */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      ref={qrImageRef}
                      src={qrDataUrl}
                      alt={`Verification QR Code for ${activeDoc.fileName}`}
                      className="w-56 h-56 rounded-lg block select-none"
                    />

                    {/* Center Watermark Shield */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-10 h-10 rounded-xl bg-white shadow-md border border-slate-200 flex items-center justify-center">
                        <ShieldCheck className="w-6 h-6 text-emerald-600" />
                      </div>
                    </div>
                  </div>
                )}

                {/* Scan Instruction Subtitle */}
                <div className="mt-3 text-[11px] font-mono text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                  <span>Scan with any camera app</span>
                </div>
              </div>

              {/* Document Identity & Security Hash */}
              <div className="mt-3.5 w-full max-w-xs space-y-1 text-left">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-zinc-400 font-medium">Status:</span>
                  <span
                    className={cn(
                      "font-mono font-semibold px-1.5 py-0.5 rounded text-[10px]",
                      isCompliant
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60"
                        : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60"
                    )}
                  >
                    {isCompliant ? "VERIFIED COMPLIANT" : "ACTION REQUIRED"}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-zinc-400 font-medium">Document:</span>
                  <span className="font-mono text-slate-800 dark:text-zinc-200 truncate max-w-[170px]" title={activeDoc.fileName}>
                    {activeDoc.fileName}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-zinc-400 font-medium">Security Hash:</span>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-zinc-400 select-all">
                    {verificationHash}
                  </span>
                </div>
              </div>

              {/* Utility Action Buttons */}
              <div className="mt-4 w-full max-w-xs grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={cn(
                    "px-3 py-2 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                    copied
                      ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400"
                      : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800/80"
                  )}
                  title="Copy direct verification URL to clipboard"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy Link"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800/80 text-slate-700 dark:text-zinc-200 text-xs font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Download verification QR as PNG image"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>

              {/* Print Official Verification Certificate Button */}
              <button
                type="button"
                onClick={() => setShowPrintCertificate(true)}
                className="mt-2.5 w-full max-w-xs px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                title="Open print-friendly official verification certificate"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Official Verification</span>
              </button>

              {/* Direct Open in New Tab Link */}
              <div className="mt-2.5">
                <a
                  href={verificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 font-medium underline underline-offset-4 transition-colors"
                >
                  <span>Open Portal in New Tab</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Footer Note */}
          <div className="p-3 sm:p-4 border-t border-slate-100 dark:border-zinc-800/80 bg-slate-50/60 dark:bg-zinc-900/30 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
            <span className="flex items-center gap-1.5 truncate">
              <Lock className="w-3 h-3 text-emerald-500 shrink-0" />
              <span className="truncate">Cryptographically signed by Apex AP Ledger</span>
            </span>
            <span className="font-mono text-[10px] shrink-0 ml-2">256-bit Checksum</span>
          </div>
          </>
        )}
      </BottomSheet>

      {/* Printable Official Verification Certificate Dialog */}
      <PrintableVerificationCertificate
        isOpen={showPrintCertificate}
        onClose={() => setShowPrintCertificate(false)}
        document={activeDoc}
        vendor={activeVendor}
        qrDataUrl={qrDataUrl}
        verificationUrl={verificationUrl}
      />
    </>
  );
}
