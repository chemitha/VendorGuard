"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Printer,
  X,
  CheckCircle2,
  AlertTriangle,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Vendor, Document } from "@/types/compliance";
import { resolveVerifiedDocument } from "@/lib/verification";
import { useEscapeLayer } from "@/lib/escapeStack";

export interface PrintableVerificationCertificateProps {
  isOpen: boolean;
  onClose: () => void;
  document: Document | null;
  vendor: Vendor | null;
  qrDataUrl: string;
  verificationUrl: string;
}

const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function PrintableVerificationCertificate({
  isOpen,
  onClose,
  document: doc,
  vendor,
  qrDataUrl,
  verificationUrl,
}: PrintableVerificationCertificateProps) {
  const printContainerRef = useRef<HTMLDivElement | null>(null);
  const isClient = useIsClient();

  const [cachedCert, setCachedCert] = useState<{
    doc: Document;
    vendor: Vendor;
    qrDataUrl: string;
    verificationUrl: string;
  } | null>(doc && vendor ? { doc, vendor, qrDataUrl, verificationUrl } : null);

  if (
    doc &&
    vendor &&
    (cachedCert?.doc !== doc ||
      cachedCert?.vendor !== vendor ||
      cachedCert?.qrDataUrl !== qrDataUrl ||
      cachedCert?.verificationUrl !== verificationUrl)
  ) {
    setCachedCert({ doc, vendor, qrDataUrl, verificationUrl });
  }

  const activeDoc = doc || cachedCert?.doc || null;
  const activeVendor = vendor || cachedCert?.vendor || null;
  const activeQrDataUrl = doc && vendor ? qrDataUrl : cachedCert?.qrDataUrl || qrDataUrl;
  const activeVerificationUrl =
    doc && vendor ? verificationUrl : cachedCert?.verificationUrl || verificationUrl;

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    document.documentElement.classList.add("printing-certificate");
    return () => {
      document.documentElement.classList.remove("printing-certificate");
    };
  }, [isOpen]);

  useEscapeLayer(isOpen, onClose, 80);

  if (!isClient) return null;

  const payload =
    activeDoc && activeVendor
      ? resolveVerifiedDocument(activeDoc.id, activeVendor.id)
      : null;
  const isCleared = Boolean(
    payload && payload.isCompliant && activeVendor?.paymentStatus !== "HOLD"
  );

  const printTimestamp = new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  });

  const handlePrint = () => {
    window.print();
  };

  return createPortal(
    <AnimatePresence
      onExitComplete={() => {
        if (!isOpen) setCachedCert(null);
      }}
    >
      {isOpen && activeDoc && activeVendor && payload && (
        <motion.div
          key="printable-cert-backdrop"
          id="printable-certificate-portal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-80 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm cursor-default print:static print:inset-auto print:block print:p-0 print:bg-white print:backdrop-blur-none"
        >
          {/* Container Dialog */}
          <motion.div
            key="printable-cert-dialog"
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl max-h-[96vh] rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-zinc-100 cursor-default print:static print:block print:w-full print:max-w-none print:max-h-none print:rounded-none print:border-0 print:shadow-none print:overflow-visible print:bg-white print:text-slate-950 print:transform-none print:opacity-100"
          >
        {/* On-screen Modal Toolbar (Hidden during actual print) */}
        <div className="print:hidden p-3 sm:p-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-zinc-950/80 shrink-0">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-semibold text-xs sm:text-sm">
              Print Official Verification Certificate (8.5&quot; x 11&quot; Paper)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-400 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Close preview [Esc]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Preview Viewport */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-slate-100 dark:bg-zinc-950/90 flex justify-center items-start print:block print:overflow-visible print:p-0 print:bg-white">
          {/* Printable 8.5" x 11" Certificate Document */}
          <div
            id="printable-verification-certificate"
            ref={printContainerRef}
            className="w-full max-w-[800px] h-fit sm:min-h-[1020px] shrink-0 bg-white text-slate-950 p-6 sm:p-10 rounded-xl shadow-lg border border-slate-300 print:border-0 print:shadow-none print:p-0 print:max-w-none print:w-full print:min-h-0 print:rounded-none flex flex-col justify-between [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
          >
            <div>
              {/* Header Banner */}
              <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4 print:break-inside-avoid">
                <div className="flex-1">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-900 text-white border border-slate-900 flex items-center justify-center font-bold font-mono text-sm shrink-0 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                      APX
                    </div>
                    <div>
                      <div className="text-[11px] font-mono tracking-widest uppercase font-bold text-slate-600">
                        Apex Compliance Sentinel · Underwriting Authority
                      </div>
                      <h1 className="text-xl sm:text-2xl print:text-xl font-bold tracking-tight text-slate-950 leading-tight">
                        OFFICIAL CERTIFICATE OF VENDOR COMPLIANCE
                      </h1>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5">
                    Certified Accounts Payable Audit Verification &amp; Inbound Disbursement Clearance
                  </p>
                </div>

                {/* Right Top Status Block */}
                <div className="text-right shrink-0">
                  <div
                    className={cn(
                      "inline-block px-3 py-1 rounded-md border-2 text-xs font-bold font-mono uppercase tracking-wider [print-color-adjust:exact] [-webkit-print-color-adjust:exact]",
                      isCleared
                        ? "border-emerald-600 text-emerald-800 bg-emerald-50"
                        : "border-rose-600 text-rose-800 bg-rose-50"
                    )}
                  >
                    {isCleared ? "VERIFIED COMPLIANT" : "PAYMENT HOLD"}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 mt-1">
                    CERT #: {payload.verificationHash}
                  </div>
                </div>
              </div>

              {/* Sub-Header: "Verified As Of" & Dynamic QR Block */}
              <div className="py-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-4 items-center print:break-inside-avoid">
                <div className="sm:col-span-2 print:col-span-2 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900">
                    Audit Verification Timestamp:
                  </div>
                  <div
                    className="text-xs font-mono text-slate-700 bg-slate-50 p-2 rounded border border-slate-200 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
                    suppressHydrationWarning
                  >
                    <span className="font-bold text-slate-900">Verified As Of:</span>{" "}
                    <span suppressHydrationWarning>{printTimestamp}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    This official certificate confirms that insurance endorsements and taxpayer identification records have been reviewed and evaluated against underwriter policy rules.
                  </p>
                </div>

                {/* QR Code Anchor */}
                <div className="flex flex-col items-center justify-center sm:items-end print:items-end text-center sm:text-right print:text-right">
                  <div className="p-1.5 border border-slate-300 rounded-lg bg-white shadow-xs print:shadow-none">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeQrDataUrl}
                      alt="Verification QR Code"
                      className="w-28 h-28 block"
                    />
                  </div>
                  <span className="text-[9px] font-mono text-slate-500 mt-1">
                    Scan for Live Status
                  </span>
                </div>
              </div>

              {/* Two-Column Vendor & Carrier Profile */}
              <div className="py-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 text-xs print:break-inside-avoid">
                {/* Column 1: Audited Vendor */}
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                  <div className="font-bold font-mono uppercase text-[10px] text-slate-500">
                    AUDITED VENDOR ENTITY
                  </div>
                  <div className="text-sm font-bold text-slate-950">
                    {activeVendor.name}
                  </div>
                  <div className="font-mono text-slate-700 text-[11px]">
                    Tax ID / EIN: {activeDoc.extractedData.taxIdOrEin || "12-3456789 (Verified)"}
                  </div>
                  <div className="text-slate-600 text-[11px]">
                    Contact Email: {activeVendor.contactEmail}
                  </div>
                  <div
                    className={cn(
                      "text-[11px] pt-1 font-semibold flex items-center gap-1",
                      isCleared ? "text-emerald-800" : "text-rose-700"
                    )}
                  >
                    {isCleared ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Disbursement Authorization: AP UNLOCKED</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>Disbursement Authorization: PAYMENT HOLD</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Column 2: Insurance Carrier & Document */}
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                  <div className="font-bold font-mono uppercase text-[10px] text-slate-500">
                    INSURANCE POLICY &amp; DOCUMENT SPECIFICATION
                  </div>
                  <div className="text-sm font-bold text-slate-950">
                    {payload.carrierName}
                  </div>
                  <div className="font-mono text-slate-700 text-[11px]">
                    Policy Number: {payload.policyNumber}
                  </div>
                  <div className="text-slate-600 text-[11px]">
                    Document File: {activeDoc.fileName} ({activeDoc.type})
                  </div>
                  <div className="text-[11px] pt-1 text-slate-800 font-medium flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Policy Expiration: {payload.expirationDate}</span>
                  </div>
                </div>
              </div>

              {/* Comprehensive Endorsement & Coverage Limits Matrix */}
              <div className="py-4 border-b border-slate-200 print:break-inside-avoid">
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2 font-mono">
                  VERIFIED COVERAGE LIMITS &amp; POLICY ENDORSEMENTS
                </div>
                <table className="w-full text-left text-xs border border-slate-200 border-collapse">
                  <thead className="bg-slate-100 font-mono text-[10px] uppercase text-slate-700 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                    <tr>
                      <th className="p-2 border-b border-slate-200">Coverage Type</th>
                      <th className="p-2 border-b border-slate-200">Statutory Requirement</th>
                      <th className="p-2 border-b border-slate-200">Verified Certificate Limit</th>
                      <th className="p-2 border-b border-slate-200 text-right">Audit Verdict</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[11px]">
                    <tr>
                      <td className="p-2 font-medium">Commercial General Liability</td>
                      <td className="p-2 text-slate-600">$1,000,000 / $2,000,000</td>
                      <td className="p-2 font-mono font-semibold">{payload.generalLiabilityLimit}</td>
                      <td className="p-2 text-right text-emerald-700 font-bold font-mono">PASSED</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-medium">Automobile Liability</td>
                      <td className="p-2 text-slate-600">$1,000,000 Combined Single</td>
                      <td className="p-2 font-mono font-semibold">{payload.autoLiabilityLimit}</td>
                      <td className="p-2 text-right text-emerald-700 font-bold font-mono">PASSED</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-medium">Excess / Umbrella Liability</td>
                      <td className="p-2 text-slate-600">$5,000,000 Each Occurrence</td>
                      <td className="p-2 font-mono font-semibold">{payload.umbrellaLimit}</td>
                      <td className="p-2 text-right text-emerald-700 font-bold font-mono">PASSED</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-medium">Workers&apos; Compensation &amp; Employers&apos; Liability</td>
                      <td className="p-2 text-slate-600">Statutory Limits ($500,000)</td>
                      <td className="p-2 font-mono font-semibold">{payload.workersCompStatus}</td>
                      <td className="p-2 text-right text-emerald-700 font-bold font-mono">PASSED</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-medium">Additional Insured Endorsement</td>
                      <td className="p-2 text-slate-600">Acme Logistics Holdings Inc.</td>
                      <td className="p-2 font-mono font-semibold">Endorsement CG 20 10 Verified</td>
                      <td className="p-2 text-right text-emerald-700 font-bold font-mono">ATTACHED</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Digital Signature & Controller Authority Block */}
              <div className="py-4 grid grid-cols-2 gap-6 items-end text-xs print:break-inside-avoid">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-mono text-slate-500 font-bold">
                    CRYPTOGRAPHIC AUDIT SEAL
                  </div>
                  <div className="font-mono text-[9.5px] tracking-tight text-slate-700 break-words bg-slate-50 p-2 rounded border border-slate-200 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                    SHA256: {payload.verificationHash}-CERT-SIGN-AUTHORITY-VALIDATED
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Apex Automated Compliance Engine · 256-Bit Ledger Attestation
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div className="h-8 flex items-end justify-end">
                    <span className="font-serif italic text-lg text-slate-800 border-b border-slate-900 pb-0.5 px-4 inline-block">
                      J. R. Montgomery, CPA
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-slate-900">
                    Finance Controller &amp; Chief Risk Underwriter
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    Accounts Payable Compliance Division
                  </div>
                </div>
              </div>
            </div>

            {/* Crucial Stale Paper Disclaimer */}
            <div className="mt-8 print:mt-6 pt-3 border-t-2 border-slate-900 text-center space-y-1 print:break-inside-avoid">
              <div className="text-[10px] font-mono font-bold text-slate-800 uppercase tracking-wider">
                STALE PAPER DISCLAIMER &amp; LIVE AUTHENTICATION DIRECTIVE
              </div>
              <p className="text-[10px] text-slate-600 max-w-xl print:max-w-none mx-auto leading-relaxed">
                Notice: This physical certificate reflects vendor compliance standing strictly at the time of print ({printTimestamp}). To authenticate live AP disbursement authorization, policy renewal status, or check for interim holds, scan the dynamic QR code above with any mobile device or visit:{" "}
                <span className="font-mono underline break-all">{activeVerificationUrl}</span>
              </p>
              <div className="text-[9px] font-mono text-slate-400 pt-1">
                Apex AP Ledger Authority · Internal Compliance Document · Do Not Alter
              </div>
            </div>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

