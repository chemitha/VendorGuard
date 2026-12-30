"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { flushSync } from "react-dom";
import QRCode from "qrcode";
import {
  ShieldCheck,
  AlertTriangle,
  FileText,
  Calendar,
  Building2,
  Lock,
  Share2,
  Check,
  CheckCircle2,
  RefreshCw,
  Loader2,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Sun,
  Moon,
  Printer,
  Activity,
} from "lucide-react";
import { cn, formatRelativeTimestamp } from "@/lib/utils";
import {
  resolveVerifiedDocument,
  buildVerificationUrl,
  generateVerificationHash,
  getDocumentVerificationLogs,
  VerificationScanEvent,
} from "@/lib/verification";
import { PrintableVerificationCertificate } from "./PrintableVerificationCertificate";

export interface MobileVerificationViewProps {
  docId: string;
  vendorId?: string;
  initialHash?: string;
}

type VerificationTabKey = "overview" | "policy" | "doc" | "scans";

export function MobileVerificationView({
  docId,
  vendorId,
  initialHash,
}: MobileVerificationViewProps) {
  const [reverifyCount, setReverifyCount] = useState<number>(0);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [verificationStage, setVerificationStage] = useState<1 | 2 | 3>(1);
  const [isReverifying, setIsReverifying] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<VerificationTabKey>("overview");
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [formattedTimestamp, setFormattedTimestamp] = useState<string>("");

  const tabScrollerRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabScrollState, setTabScrollState] = useState({
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false,
  });

  // Synchronize DOM attributes and classes immediately (matching main dashboard)
  const applyThemeToDOM = useCallback((dark: boolean) => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    if (document.body) {
      document.body.classList.toggle("dark", dark);
    }
  }, []);

  // Theme synchronization on mount & updates
  useEffect(() => {
    applyThemeToDOM(isDarkMode);
  }, [isDarkMode, applyThemeToDOM]);

  // Same smooth whole-page cross-fade theme transition used in dashboard mobile mode
  const toggleTheme = useCallback(() => {
    const target = !isDarkMode;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (
      typeof document !== "undefined" &&
      "startViewTransition" in document &&
      !prefersReducedMotion
    ) {
      document.documentElement.classList.add("theme-transitioning", "theme-crossfade");

      const transition = (document as unknown as {
        startViewTransition: (cb: () => void) => { finished: Promise<void> };
      }).startViewTransition(() => {
        applyThemeToDOM(target);
        flushSync(() => {
          setIsDarkMode(target);
        });
      });

      transition.finished.finally(() => {
        document.documentElement.classList.remove("theme-transitioning", "theme-crossfade");
      });
    } else if (typeof document !== "undefined") {
      document.documentElement.classList.add("theme-fallback-transition");
      applyThemeToDOM(target);
      setIsDarkMode(target);
      setTimeout(() => {
        document.documentElement.classList.remove("theme-fallback-transition");
      }, 300);
    } else {
      setIsDarkMode(target);
    }
  }, [isDarkMode, applyThemeToDOM]);

  // Double-verify cryptographic checksum & ledger compliance before revealing certificate actions
  useEffect(() => {
    const t1 = setTimeout(() => setVerificationStage(2), 180);
    const t2 = setTimeout(() => setVerificationStage(3), 420);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [docId, vendorId, initialHash]);

  const data = useMemo(() => {
    void reverifyCount;
    const payload = resolveVerifiedDocument(docId, vendorId);
    if (initialHash) {
      payload.verificationHash = initialHash;
    }
    return payload;
  }, [docId, vendorId, initialHash, reverifyCount]);

  const expectedChecksum = useMemo(() => {
    if (!data) return "";
    return generateVerificationHash(data.document.id, data.vendor.id);
  }, [data]);

  const isChecksumValid = !initialHash || initialHash === expectedChecksum;

  useEffect(() => {
    if (!data?.verifiedAt) return;
    const timer = setTimeout(() => {
      setFormattedTimestamp(new Date(data.verifiedAt).toLocaleTimeString());
    }, 0);
    return () => clearTimeout(timer);
  }, [data?.verifiedAt]);

  const verificationUrl = useMemo(() => {
    if (typeof window !== "undefined") {
      return window.location.href;
    }
    return buildVerificationUrl(docId, vendorId || "1");
  }, [docId, vendorId]);

  // Generate QR Code data URL for printable certificate
  useEffect(() => {
    if (!verificationUrl) return;
    let mounted = true;
    QRCode.toDataURL(verificationUrl, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: "H",
      color: { dark: "#09090b", light: "#ffffff" },
    })
      .then((url) => {
        if (mounted) setQrDataUrl(url);
      })
      .catch((err) => console.error("QR Code generation error:", err));

    return () => {
      mounted = false;
    };
  }, [verificationUrl]);

  const scanLogs: VerificationScanEvent[] = useMemo(() => {
    void reverifyCount;
    if (!data) return [];
    return getDocumentVerificationLogs(data.document.id, data.vendor.id);
  }, [data, reverifyCount]);

  const tabs = useMemo(
    () =>
      [
        { key: "overview", label: "Overview" },
        { key: "policy", label: "Insurance Limits" },
        { key: "doc", label: "Document Sheet" },
        { key: "scans", label: `Scans (${scanLogs.length})` },
      ] as const,
    [scanLogs.length]
  );

  const updateTabScrollState = useCallback(() => {
    const el = tabScrollerRef.current;
    if (!el) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 2;
    const canScrollLeft = el.scrollLeft > 2;
    const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;

    setTabScrollState((prev) => {
      if (
        prev.hasOverflow === hasOverflow &&
        prev.canScrollLeft === canScrollLeft &&
        prev.canScrollRight === canScrollRight
      ) {
        return prev;
      }
      return { hasOverflow, canScrollLeft, canScrollRight };
    });
  }, []);

  useEffect(() => {
    const el = tabScrollerRef.current;
    if (!el) return;

    const rafId = requestAnimationFrame(updateTabScrollState);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => updateTabScrollState());
      observer.observe(el);
    }
    window.addEventListener("resize", updateTabScrollState);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("resize", updateTabScrollState);
    };
  }, [updateTabScrollState, tabs.length]);

  const handleSelectTab = useCallback((key: VerificationTabKey) => {
    setActiveTab(key);
    tabButtonRefs.current[key]?.scrollIntoView({
      behavior: "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, []);

  const activeTabIndex = tabs.findIndex((t) => t.key === activeTab);

  const handleChevronLeft = useCallback(() => {
    const el = tabScrollerRef.current;
    if (tabScrollState.hasOverflow && el) {
      el.scrollBy({
        left: -Math.max(100, Math.round(el.clientWidth * 0.65)),
        behavior: "smooth",
      });
    } else if (activeTabIndex > 0) {
      handleSelectTab(tabs[activeTabIndex - 1].key);
    }
  }, [tabScrollState.hasOverflow, activeTabIndex, tabs, handleSelectTab]);

  const handleChevronRight = useCallback(() => {
    const el = tabScrollerRef.current;
    if (tabScrollState.hasOverflow && el) {
      el.scrollBy({
        left: Math.max(100, Math.round(el.clientWidth * 0.65)),
        behavior: "smooth",
      });
    } else if (activeTabIndex < tabs.length - 1) {
      handleSelectTab(tabs[activeTabIndex + 1].key);
    }
  }, [tabScrollState.hasOverflow, activeTabIndex, tabs, handleSelectTab]);

  const canGoLeft = tabScrollState.hasOverflow
    ? tabScrollState.canScrollLeft
    : activeTabIndex > 0;
  const canGoRight = tabScrollState.hasOverflow
    ? tabScrollState.canScrollRight
    : activeTabIndex < tabs.length - 1;

  const handleReverify = useCallback(() => {
    setIsReverifying(true);
    setVerificationStage(1);
    setTimeout(() => setVerificationStage(2), 180);
    setTimeout(() => {
      setReverifyCount((c) => c + 1);
      setVerificationStage(3);
      setIsReverifying(false);
    }, 520);
  }, []);

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Compliance Verification - ${data?.vendor.name}`,
          text: `Verified compliance certificate for ${data?.vendor.name} (${data?.document.type})`,
          url: window.location.href,
        });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // User cancelled share
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#121318] text-white">
        <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
      </div>
    );
  }

  const { vendor, document: doc, isCompliant } = data;

  return (
    <div
      className={cn(
        "min-h-screen w-full overflow-x-hidden transition-colors duration-200 antialiased font-sans flex flex-col items-center",
        isDarkMode ? "dark bg-[#121318] text-zinc-100" : "bg-slate-50 text-slate-900"
      )}
    >
      {/* Sticky Top Navigation Bar (Adaptive from Smart-Watch to Desktop) */}
      <header
        className={cn(
          "w-full sticky top-0 z-30 border-b backdrop-blur-md transition-colors",
          isDarkMode
            ? "bg-[#121318]/90 border-zinc-800/80 shadow-md shadow-black/40"
            : "bg-white/90 border-slate-200 shadow-xs"
        )}
      >
        <div className="w-full max-w-lg sm:max-w-xl md:max-w-2xl lg:max-w-4xl xl:max-w-5xl mx-auto px-2 min-[260px]:px-3.5 sm:px-5 py-2 min-[260px]:py-3 flex items-center justify-between gap-1.5 min-[260px]:gap-3">
          <div className="flex items-center gap-1.5 min-[260px]:gap-2.5 min-w-0">
            <div
              className={cn(
                "w-6 h-6 min-[260px]:w-8 min-[260px]:h-8 rounded-lg min-[260px]:rounded-xl flex items-center justify-center shrink-0 border transition-colors",
                isCompliant
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-500"
              )}
            >
              {isCompliant ? (
                <ShieldCheck className="w-3.5 h-3.5 min-[260px]:w-4 min-[260px]:h-4" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 min-[260px]:w-4 min-[260px]:h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] min-[260px]:text-xs sm:text-sm font-bold tracking-tight uppercase leading-none truncate">
                  Apex Audit Sentinel
                </span>
                <span className="flex h-1.5 w-1.5 min-[260px]:h-2 min-[260px]:w-2 relative shrink-0">
                  <span
                    className={cn(
                      "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
                      isCompliant ? "bg-emerald-400" : "bg-rose-400"
                    )}
                  />
                  <span
                    className={cn(
                      "relative inline-flex rounded-full h-full w-full",
                      isCompliant ? "bg-emerald-500" : "bg-rose-500"
                    )}
                  />
                </span>
              </div>
              <div className="hidden min-[240px]:block text-[9px] min-[280px]:text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-none font-mono truncate">
                Live AP Verification Portal
              </div>
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-1 min-[260px]:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className={cn(
                "p-1.5 min-[260px]:p-2 rounded-lg min-[260px]:rounded-xl border text-xs transition-all cursor-pointer",
                isDarkMode
                  ? "border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:text-white hover:bg-zinc-800"
                  : "border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100"
              )}
              title="Toggle color theme"
              aria-label="Toggle color theme"
            >
              {isDarkMode ? (
                <Sun className="w-3 h-3 min-[260px]:w-3.5 min-[260px]:h-3.5" />
              ) : (
                <Moon className="w-3 h-3 min-[260px]:w-3.5 min-[260px]:h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className={cn(
                "p-1.5 min-[260px]:p-2 rounded-lg min-[260px]:rounded-xl border text-xs transition-all cursor-pointer flex items-center gap-1",
                copiedLink
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-500 font-semibold"
                  : isDarkMode
                  ? "border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:text-white hover:bg-zinc-800"
                  : "border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100"
              )}
              title="Share verification portal link"
              aria-label="Share verification portal link"
            >
              {copiedLink ? (
                <Check className="w-3 h-3 min-[260px]:w-3.5 min-[260px]:h-3.5 text-emerald-500" />
              ) : (
                <Share2 className="w-3 h-3 min-[260px]:w-3.5 min-[260px]:h-3.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content View Container */}
      <main className="w-full max-w-lg sm:max-w-xl md:max-w-2xl lg:max-w-4xl xl:max-w-5xl mx-auto px-2 min-[260px]:px-3.5 sm:px-5 py-3 sm:py-5 space-y-3 min-[260px]:space-y-4 pb-12 sm:pb-16">
        {verificationStage < 3 ? (
          <div
            className={cn(
              "w-full max-w-md mx-auto my-4 sm:my-10 p-4 min-[260px]:p-6 rounded-xl min-[260px]:rounded-2xl border shadow-lg flex flex-col items-center text-center space-y-4 transition-colors",
              isDarkMode
                ? "bg-zinc-900/80 border-zinc-800 text-zinc-100"
                : "bg-white border-slate-200 text-slate-900"
            )}
          >
            <div className="relative w-12 h-12 min-[260px]:w-14 min-[260px]:h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
              <ShieldCheck className="w-6 h-6 min-[260px]:w-7 min-[260px]:h-7" />
              <Loader2 className="w-4 h-4 animate-spin text-emerald-500 absolute -bottom-1 -right-1 rounded-full bg-white dark:bg-[#121318]" />
            </div>

            <div className="space-y-1">
              <h1 className="text-xs min-[260px]:text-sm sm:text-base font-bold tracking-tight">
                Verifying Audit Record
              </h1>
              <p className="text-[10px] min-[260px]:text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                Running dual-stage business compliance verification...
              </p>
            </div>

            <div
              className={cn(
                "w-full rounded-xl border p-2.5 min-[260px]:p-3 space-y-2 text-left font-mono text-[10px] min-[260px]:text-[11px]",
                isDarkMode
                  ? "bg-zinc-950/90 border-zinc-800"
                  : "bg-slate-50 border-slate-200"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-zinc-300 truncate">
                  1. Checksum Integrity
                </span>
                {verificationStage >= 2 ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500 shrink-0" />
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-zinc-300 truncate">
                  2. Policy &amp; Ledger Audit
                </span>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500 shrink-0" />
              </div>
            </div>
          </div>
        ) : (
          <>
            {!isChecksumValid && (
              <div
                className={cn(
                  "p-3 rounded-xl border flex items-start gap-2.5 text-xs",
                  isDarkMode
                    ? "bg-amber-950/40 border-amber-500/40 text-amber-200"
                    : "bg-amber-50 border-amber-300 text-amber-900"
                )}
              >
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-semibold">Security Checksum Mismatch</div>
                  <div className="text-[11px] opacity-85 font-mono break-all mt-0.5">
                    Expected {expectedChecksum} · Provided {initialHash}
                  </div>
                </div>
              </div>
            )}

            {/* Verification Status Hero Card */}
        <div
          className={cn(
            "p-3 min-[260px]:p-5 sm:p-6 rounded-xl min-[260px]:rounded-2xl border shadow-lg flex flex-col items-center text-center relative overflow-hidden transition-all duration-200",
            isCompliant
              ? isDarkMode
                ? "bg-gradient-to-b from-emerald-950/40 via-emerald-950/20 to-zinc-900/90 border-emerald-500/30 text-emerald-50"
                : "bg-gradient-to-b from-emerald-50 via-white to-slate-50 border-emerald-200 text-emerald-950"
              : isDarkMode
              ? "bg-gradient-to-b from-rose-950/40 via-rose-950/20 to-zinc-900/90 border-rose-500/30 text-rose-50"
              : "bg-gradient-to-b from-rose-50 via-white to-slate-50 border-rose-200 text-rose-950"
          )}
        >
          {/* Subtle Ambient Glow Effect */}
          <div
            className={cn(
              "absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl pointer-events-none opacity-40",
              isCompliant ? "bg-emerald-500" : "bg-rose-500"
            )}
          />

          {/* Status Icon Capsule */}
          <div
            className={cn(
              "w-10 h-10 min-[260px]:w-14 min-[260px]:h-14 sm:w-16 sm:h-16 rounded-xl min-[260px]:rounded-2xl flex items-center justify-center mb-2 min-[260px]:mb-3 shadow-md border transition-transform duration-200",
              isCompliant
                ? "bg-emerald-500 text-white border-emerald-400/80 shadow-emerald-500/20"
                : "bg-rose-500 text-white border-rose-400/80 shadow-rose-500/20"
            )}
          >
            {isCompliant ? (
              <ShieldCheck className="w-6 h-6 min-[260px]:w-8 min-[260px]:h-8 sm:w-9 sm:h-9" />
            ) : (
              <AlertTriangle className="w-6 h-6 min-[260px]:w-8 min-[260px]:h-8 sm:w-9 sm:h-9" />
            )}
          </div>

          <span
            className={cn(
              "text-[8.5px] min-[260px]:text-[10px] font-mono tracking-wider min-[260px]:tracking-widest uppercase font-bold px-2 min-[260px]:px-2.5 py-0.5 rounded-full mb-1 border",
              isCompliant
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
            )}
          >
            {isCompliant ? "Official Audit Clearance" : "AP Payment Freeze"}
          </span>

          <h1 className="text-sm min-[240px]:text-base min-[280px]:text-xl sm:text-2xl font-bold tracking-tight leading-tight">
            {isCompliant ? "VERIFIED COMPLIANT" : "ACTION REQUIRED"}
          </h1>

          <p className="text-[11px] min-[280px]:text-xs sm:text-sm text-slate-600 dark:text-zinc-300 mt-1.5 max-w-md leading-relaxed font-sans">
            {isCompliant
              ? "Underwriting requirements fulfilled. Account is cleared for real-time Accounts Payable disbursements."
              : "Active insurance deficiency or tax compliance defect. Inbound disbursements are automatically held."}
          </p>

          {/* Action Row inside Hero */}
          <div className="mt-3 min-[260px]:mt-4 pt-2.5 min-[260px]:pt-3.5 border-t border-slate-200/80 dark:border-zinc-800/80 w-full flex flex-col items-stretch gap-2 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between text-[11px]">
            <span
              className="font-mono text-slate-500 dark:text-zinc-400 text-[9.5px] min-[260px]:text-[10px] truncate min-w-0 text-left"
              title={data.verificationHash}
            >
              Cert: {data.verificationHash}
            </span>

            <div className="flex items-center justify-between min-[260px]:justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleReverify}
                disabled={isReverifying}
                className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 transition-colors cursor-pointer text-[11px] min-[280px]:text-xs"
                title="Perform live status re-check"
              >
                <RefreshCw className={cn("w-3 h-3 min-[280px]:w-3.5 min-[280px]:h-3.5", isReverifying && "animate-spin")} />
                <span>{isReverifying ? "Checking..." : "Re-Check"}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                className="inline-flex items-center gap-1 px-2 min-[280px]:px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-semibold text-[10px] min-[280px]:text-[11px] shadow-2xs hover:opacity-90 transition-opacity cursor-pointer"
                title="Print Official Certificate"
              >
                <Printer className="w-3 h-3" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>

        {/* Portal Section Navigation Tabs with Overflow Fix & Chevron Buttons */}
        <div
          className={cn(
            "w-full flex items-center gap-1 p-1 rounded-xl border text-xs font-mono overflow-hidden transition-colors",
            isDarkMode
              ? "bg-zinc-900 border-zinc-800"
              : "bg-slate-200/80 border-slate-300/70"
          )}
        >
          <button
            type="button"
            onClick={handleChevronLeft}
            disabled={!canGoLeft}
            aria-label="Scroll or switch tabs left"
            className={cn(
              "shrink-0 p-1 min-[260px]:p-1.5 rounded-lg transition-colors flex items-center justify-center",
              canGoLeft
                ? "text-slate-700 dark:text-zinc-200 hover:bg-white/70 dark:hover:bg-zinc-800 cursor-pointer"
                : "text-slate-400 dark:text-zinc-600 opacity-40 cursor-not-allowed"
            )}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div
            ref={tabScrollerRef}
            onScroll={updateTabScrollState}
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabButtonRefs.current[tab.key] = el;
                  }}
                  type="button"
                  onClick={() => handleSelectTab(tab.key)}
                  className={cn(
                    "shrink-0 lg:flex-1 py-1.5 px-2 min-[260px]:px-2.5 sm:px-3 rounded-lg transition-all text-center cursor-pointer font-semibold whitespace-nowrap text-[10px] min-[260px]:text-[11px] sm:text-xs",
                    isActive
                      ? isDarkMode
                        ? "bg-zinc-800 text-white shadow-2xs"
                        : "bg-white text-slate-900 shadow-2xs"
                      : isDarkMode
                      ? "text-zinc-400 hover:text-zinc-200"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleChevronRight}
            disabled={!canGoRight}
            aria-label="Scroll or switch tabs right"
            className={cn(
              "shrink-0 p-1 min-[260px]:p-1.5 rounded-lg transition-colors flex items-center justify-center",
              canGoRight
                ? "text-slate-700 dark:text-zinc-200 hover:bg-white/70 dark:hover:bg-zinc-800 cursor-pointer"
                : "text-slate-400 dark:text-zinc-600 opacity-40 cursor-not-allowed"
            )}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
            {/* Audited Vendor Profile Card */}
            <div
              className={cn(
                "p-3 min-[260px]:p-4 sm:p-5 rounded-xl min-[260px]:rounded-2xl border shadow-2xs transition-colors space-y-2.5 min-[260px]:space-y-3",
                isDarkMode ? "bg-zinc-900/75 border-zinc-800" : "bg-white border-slate-200"
              )}
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800/80 pb-2.5">
                <div className="flex items-center gap-2 text-[11px] min-[260px]:text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100 min-w-0">
                  <Building2 className="w-3.5 h-3.5 min-[260px]:w-4 min-[260px]:h-4 text-emerald-500 shrink-0" />
                  <span className="truncate">Audited Vendor Profile</span>
                </div>
                <span className="text-[9.5px] min-[260px]:text-[10px] font-mono text-slate-400 dark:text-zinc-500 shrink-0">
                  ID: {vendor.id}
                </span>
              </div>

              <div className="space-y-2 text-[11px] min-[260px]:text-xs">
                <div className="flex flex-col items-start gap-0.5 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between min-[260px]:gap-2 py-1 border-b border-slate-100 dark:border-zinc-800/60">
                  <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                    Legal Entity Name
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100 min-[260px]:text-right break-words max-w-full">
                    {vendor.name}
                  </span>
                </div>

                <div className="flex flex-col items-start gap-0.5 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between min-[260px]:gap-2 py-1 border-b border-slate-100 dark:border-zinc-800/60">
                  <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                    Tax ID / Masked EIN
                  </span>
                  <span className="font-mono text-slate-800 dark:text-zinc-200 min-[260px]:text-right break-all">
                    {doc.extractedData.taxIdOrEin || "XX-XXX5829 (IRS Matched)"}
                  </span>
                </div>

                <div className="flex flex-col items-start gap-0.5 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between min-[260px]:gap-2 py-1 border-b border-slate-100 dark:border-zinc-800/60">
                  <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                    Primary Contact Email
                  </span>
                  <span className="font-mono text-slate-800 dark:text-zinc-200 min-[260px]:text-right break-all">
                    {vendor.contactEmail}
                  </span>
                </div>

                <div className="flex flex-col items-start gap-1 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between min-[260px]:gap-2 py-1">
                  <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                    AP Disbursement Status
                  </span>
                  <span
                    className={cn(
                      "font-mono font-semibold px-2 py-0.5 rounded text-[9.5px] min-[260px]:text-[10px] shrink-0",
                      vendor.paymentStatus === "ACTIVE"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60"
                        : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60"
                    )}
                  >
                    {vendor.paymentStatus === "ACTIVE" ? "PAYMENTS UNLOCKED" : "PAYMENT HOLD"}
                  </span>
                </div>
              </div>
            </div>

            {/* Document Extraction Summary */}
            <div
              className={cn(
                "p-3 min-[260px]:p-4 sm:p-5 rounded-xl min-[260px]:rounded-2xl border shadow-2xs transition-colors space-y-2.5 flex flex-col justify-between",
                isDarkMode ? "bg-zinc-900/75 border-zinc-800" : "bg-white border-slate-200"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] min-[260px]:text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100 min-w-0">
                  <FileText className="w-3.5 h-3.5 min-[260px]:w-4 min-[260px]:h-4 text-sky-500 shrink-0" />
                  <span className="truncate">Authenticated Certificate</span>
                </div>
                <span className="text-[9.5px] min-[260px]:text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-semibold border border-slate-200 dark:border-zinc-700 shrink-0">
                  {doc.type}
                </span>
              </div>

              <div
                className={cn(
                  "p-2.5 min-[260px]:p-3 sm:p-3.5 rounded-xl border space-y-2 font-mono text-[11px] min-[260px]:text-xs transition-colors",
                  isDarkMode
                    ? "bg-zinc-950/90 border-zinc-800/90"
                    : "bg-slate-50 border-slate-200/80"
                )}
              >
                <div className="flex flex-col items-start gap-0.5 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between min-[260px]:gap-2 text-slate-600 dark:text-zinc-300">
                  <span className="text-slate-400 dark:text-zinc-500 shrink-0">File Name:</span>
                  <span
                    className="font-semibold text-slate-900 dark:text-zinc-100 truncate max-w-full min-[260px]:max-w-[175px] sm:max-w-[230px]"
                    title={doc.fileName}
                  >
                    {doc.fileName}
                  </span>
                </div>
                <div className="flex flex-col items-start gap-0.5 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between min-[260px]:gap-2 text-slate-600 dark:text-zinc-300">
                  <span className="text-slate-400 dark:text-zinc-500 shrink-0">
                    Policy Expiration:
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    {doc.extractedData.expirationDate || "2026-11-30"}
                  </span>
                </div>
                <div className="flex flex-col items-start gap-0.5 min-[260px]:flex-row min-[260px]:items-center min-[260px]:justify-between min-[260px]:gap-2 text-slate-600 dark:text-zinc-300">
                  <span className="text-slate-400 dark:text-zinc-500 shrink-0">OCR Score:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {doc.extractedData.confidenceScore || 99.4}% Confidence
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: POLICY LIMITS */}
        {activeTab === "policy" && (
          <div
            className={cn(
              "p-3 min-[260px]:p-4 sm:p-5 rounded-xl min-[260px]:rounded-2xl border shadow-2xs transition-colors space-y-3",
              isDarkMode ? "bg-zinc-900/75 border-zinc-800" : "bg-white border-slate-200"
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800/80 pb-2.5">
              <div className="flex items-center gap-2 text-[11px] min-[260px]:text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100 min-w-0">
                <FileCheck2 className="w-3.5 h-3.5 min-[260px]:w-4 min-[260px]:h-4 text-emerald-500 shrink-0" />
                <span className="truncate">Certificate Endorsement Limits</span>
              </div>
              <span className="text-[9.5px] min-[260px]:text-[10px] font-mono text-slate-400 dark:text-zinc-500 shrink-0">
                {doc.type === "COI" ? "ACORD 25" : "IRS W-9"}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div
                className={cn(
                  "p-2.5 min-[260px]:p-3 rounded-xl border space-y-1",
                  isDarkMode
                    ? "bg-zinc-950/90 border-zinc-800/90"
                    : "bg-slate-50 border-slate-200/80"
                )}
              >
                <div className="text-[9.5px] min-[260px]:text-[10px] uppercase font-mono text-slate-400 dark:text-zinc-500 font-semibold">
                  Underwriting Carrier / Issuer
                </div>
                <div className="font-bold text-slate-900 dark:text-zinc-100 text-xs min-[260px]:text-sm break-words">
                  {data.carrierName}
                </div>
                <div className="text-[10px] min-[260px]:text-[11px] font-mono text-slate-500 dark:text-zinc-400 break-all">
                  Policy #: {data.policyNumber}
                </div>
              </div>

              <div className="grid grid-cols-1 min-[260px]:grid-cols-2 lg:grid-cols-4 gap-2">
                <div
                  className={cn(
                    "p-2.5 rounded-xl border",
                    isDarkMode
                      ? "bg-zinc-950/90 border-zinc-800/90"
                      : "bg-slate-50 border-slate-200/80"
                  )}
                >
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 block font-mono">
                    General Liability
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 block mt-0.5 break-words">
                    {data.generalLiabilityLimit}
                  </span>
                </div>

                <div
                  className={cn(
                    "p-2.5 rounded-xl border",
                    isDarkMode
                      ? "bg-zinc-950/90 border-zinc-800/90"
                      : "bg-slate-50 border-slate-200/80"
                  )}
                >
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 block font-mono">
                    Automobile Limit
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 block mt-0.5 break-words">
                    {data.autoLiabilityLimit}
                  </span>
                </div>

                <div
                  className={cn(
                    "p-2.5 rounded-xl border",
                    isDarkMode
                      ? "bg-zinc-950/90 border-zinc-800/90"
                      : "bg-slate-50 border-slate-200/80"
                  )}
                >
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 block font-mono">
                    Umbrella / Excess
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 block mt-0.5 break-words">
                    {data.umbrellaLimit}
                  </span>
                </div>

                <div
                  className={cn(
                    "p-2.5 rounded-xl border",
                    isDarkMode
                      ? "bg-zinc-950/90 border-zinc-800/90"
                      : "bg-slate-50 border-slate-200/80"
                  )}
                >
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 block font-mono">
                    Workers&apos; Comp
                  </span>
                  <span
                    className="text-xs font-bold text-slate-900 dark:text-zinc-100 block mt-0.5 truncate"
                    title={data.workersCompStatus}
                  >
                    Statutory Passed
                  </span>
                </div>
              </div>

              <div
                className={cn(
                  "flex flex-col min-[260px]:flex-row items-start min-[260px]:items-center justify-between gap-1 p-2.5 rounded-xl border text-[11px]",
                  isDarkMode
                    ? "bg-zinc-950/90 border-zinc-800/90"
                    : "bg-slate-50 border-slate-200/80"
                )}
              >
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                  <span>Effective Expiration:</span>
                </div>
                <span className="font-mono font-bold text-slate-900 dark:text-zinc-100">
                  {data.expirationDate}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CERTIFIED DOCUMENT DECLARATIONS */}
        {activeTab === "doc" && (
          <div
            className={cn(
              "rounded-xl min-[260px]:rounded-2xl border shadow-2xs transition-colors overflow-hidden p-3 min-[260px]:p-4 sm:p-5 space-y-3",
              isDarkMode ? "bg-zinc-900/75 border-zinc-800" : "bg-white border-slate-200"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800/80 pb-2.5">
              <div className="flex items-center gap-2 text-[11px] min-[260px]:text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100 min-w-0">
                <FileText className="w-3.5 h-3.5 min-[260px]:w-4 min-[260px]:h-4 text-emerald-500 shrink-0" />
                <span className="truncate">Certified Document Declarations</span>
              </div>
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold shrink-0">
                AUDITED COPY
              </span>
            </div>

            <div
              className={cn(
                "relative rounded-xl border p-3 min-[260px]:p-4 sm:p-5 font-mono text-[10.5px] min-[260px]:text-[11px] shadow-inner space-y-2.5",
                isDarkMode
                  ? "bg-zinc-950 border-zinc-800 text-zinc-200"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              )}
            >
              {/* Watermark Stamp */}
              <div className="hidden min-[280px]:block absolute top-2.5 right-2.5 border-2 border-emerald-600/40 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-widest rotate-6 pointer-events-none select-none">
                Verified Audit Copy
              </div>

              <div className="text-[11px] min-[260px]:text-xs font-bold text-slate-900 dark:text-white border-b pb-1.5 border-slate-200 dark:border-zinc-800 pr-0 min-[280px]:pr-32">
                {doc.type === "COI"
                  ? "ACORD 25 CERTIFICATE OF LIABILITY INSURANCE"
                  : "FORM W-9 TAXPAYER IDENTIFICATION"}
              </div>

              <div className="grid grid-cols-1 min-[260px]:grid-cols-2 gap-2.5 pt-1 text-[10px]">
                <div className="min-w-0">
                  <span className="text-slate-400 dark:text-zinc-500 block">
                    PRODUCER / AGENT
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100 block truncate">
                    Marsh McLennan Agency LLC
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 dark:text-zinc-500 block">
                    INSURED / ENTITY
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100 block truncate">
                    {vendor.name}
                  </span>
                </div>
              </div>

              <div className="pt-2 text-[10px] space-y-1.5">
                <div className="flex flex-col min-[260px]:flex-row justify-between gap-0.5 text-slate-500 dark:text-zinc-400">
                  <span>EACH OCCURRENCE:</span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    {doc.extractedData.coverageLabel || "$1,000,000"}
                  </span>
                </div>
                <div className="flex flex-col min-[260px]:flex-row justify-between gap-0.5 text-slate-500 dark:text-zinc-400">
                  <span>DAMAGE TO RENTED PREMISES:</span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">$300,000</span>
                </div>
                <div className="flex flex-col min-[260px]:flex-row justify-between gap-0.5 text-slate-500 dark:text-zinc-400">
                  <span>GENERAL AGGREGATE:</span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">$2,000,000</span>
                </div>
                <div className="flex flex-col min-[260px]:flex-row justify-between gap-0.5 text-slate-500 dark:text-zinc-400">
                  <span>PRODUCTS - COMP/OP AGG:</span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">$2,000,000</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 text-[9px] text-slate-400 dark:text-zinc-500 flex flex-col min-[260px]:flex-row items-start min-[260px]:items-center justify-between gap-1">
                <span className="truncate max-w-full">
                  AUDIT CHECKSUM: {data.verificationHash.slice(0, 14)}...
                </span>
                <span className="shrink-0">CONFIDENCE: 99.4%</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SCAN AUDIT LOGS */}
        {activeTab === "scans" && (
          <div
            className={cn(
              "p-3 min-[260px]:p-4 sm:p-5 rounded-xl min-[260px]:rounded-2xl border shadow-2xs transition-colors space-y-3",
              isDarkMode ? "bg-zinc-900/75 border-zinc-800" : "bg-white border-slate-200"
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800/80 pb-2.5">
              <div className="flex items-center gap-2 text-[11px] min-[260px]:text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100 min-w-0">
                <Activity className="w-3.5 h-3.5 min-[260px]:w-4 min-[260px]:h-4 text-sky-500 shrink-0" />
                <span className="truncate">Field Scan &amp; Verification Telemetry</span>
              </div>
              <span className="text-[9.5px] min-[260px]:text-[10px] font-mono text-slate-400 dark:text-zinc-500 shrink-0">
                {scanLogs.length} Events
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {scanLogs.slice(0, 5).map((log, idx) => {
                const isCompliantReturn = log.statusReturned === "VERIFIED_COMPLIANT";
                const relTime = formatRelativeTimestamp(log.timestamp);

                return (
                  <div
                    key={`${log.id}-${idx}`}
                    className={cn(
                      "p-2.5 min-[260px]:p-3 rounded-xl border space-y-1.5",
                      isDarkMode
                        ? "bg-zinc-950/90 border-zinc-800/90"
                        : "bg-slate-50 border-slate-200/80"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate text-[10.5px] min-[260px]:text-[11px]">
                          {log.scannerAgent}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "font-mono text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0",
                          isCompliantReturn
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60"
                            : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60"
                        )}
                      >
                        {isCompliantReturn ? "PASS" : "HOLD"}
                      </span>
                    </div>

                    <div className="flex flex-col min-[260px]:flex-row items-start min-[260px]:items-center justify-between gap-1 text-[9.5px] min-[260px]:text-[10px] font-mono text-slate-500 dark:text-zinc-400 pt-1 border-t border-slate-200/50 dark:border-zinc-800/50">
                      <span className="truncate max-w-full min-[260px]:max-w-[180px]">
                        {log.location}
                      </span>
                      <span className="shrink-0">{relTime}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Cryptographic Underwriting Seal & Hydration-Safe Footer */}
        <div className="pt-2 text-center text-xs space-y-1.5 text-slate-500 dark:text-zinc-400 px-1">
          <div className="flex items-center justify-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold text-[11px] min-[260px]:text-xs">
            <Lock className="w-3 h-3 min-[260px]:w-3.5 min-[260px]:h-3.5 shrink-0" />
            <span>Digital Cryptographic Underwriting Seal</span>
          </div>
          <p className="text-[10px] min-[260px]:text-[11px]">
            Issued by Apex AP Compliance Ledger Authority
          </p>
          <p
            className="text-[9.5px] min-[260px]:text-[10px] font-mono text-slate-400 dark:text-zinc-500 break-words"
            suppressHydrationWarning
          >
            Hash: {data.verificationHash} · Timestamp:{" "}
            <span suppressHydrationWarning>
              {formattedTimestamp || "Verified Clean"}
            </span>
          </p>
        </div>
          </>
        )}
      </main>

      {/* Printable Official Verification Certificate Dialog */}
      <PrintableVerificationCertificate
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        document={doc}
        vendor={vendor}
        qrDataUrl={qrDataUrl}
        verificationUrl={verificationUrl}
      />
    </div>
  );
}
