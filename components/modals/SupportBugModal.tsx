"use client";

import React, { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import { Bug, X, Copy, Check, Send, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ActionButton, ActionButtonStatus } from "@/components/ui/ActionButton";
import versionInfo from "@/public/version.json";

export type SupportReportCategory = "bug" | "ui_friction" | "feature";

export interface SupportBugModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentView?: string;
  isDarkMode?: boolean;
  onSubmitted?: (ticketId: string, category: SupportReportCategory) => void;
}

const CATEGORY_OPTIONS: Array<{
  id: SupportReportCategory;
  label: string;
  placeholder: string;
}> = [
  {
    id: "bug",
    label: "Bug",
    placeholder: "Tell us what went wrong and what you expected to happen...",
  },
  {
    id: "ui_friction",
    label: "UI / UX",
    placeholder: "Tell us what felt confusing, cramped, or awkward to use...",
  },
  {
    id: "feature",
    label: "Idea",
    placeholder: "Tell us what would save you time or make this easier...",
  },
];

const LOCAL_HISTORY_KEY = "vendorguard_support_reports";

function subscribeViewport(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function getViewportSnapshot() {
  return `${window.innerWidth} x ${window.innerHeight}`;
}

function getViewportServerSnapshot() {
  return "Desktop";
}

export function SupportBugModal({
  isOpen,
  onClose,
  currentView = "Vendor Ledger",
  isDarkMode = false,
  onSubmitted,
}: SupportBugModalProps) {
  const [category, setCategory] = useState<SupportReportCategory>("bug");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitStatus, setSubmitStatus] = useState<ActionButtonStatus>("idle");
  const [copied, setCopied] = useState(false);
  const viewportLabel = useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getViewportServerSnapshot
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const appVersion = `v${versionInfo.version}`;
  const themeLabel = isDarkMode ? "Dark" : "Light";

  const activeCategory =
    CATEGORY_OPTIONS.find((opt) => opt.id === category) || CATEGORY_OPTIONS[0];

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      const canHover = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
      if (canHover) {
        textareaRef.current?.focus();
      }
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const handleClose = useCallback(() => {
    if (submitStatus === "loading") return;
    setError(null);
    setSubmitStatus("idle");
    setCopied(false);
    onClose();
  }, [onClose, submitStatus]);

  useEscapeLayer(isOpen, handleClose, 80);

  const buildDiagnosticSummary = useCallback(() => {
    const trimmed = message.trim();
    return [
      `VendorGuard AP Support Report`,
      `Type: ${activeCategory.label}`,
      `Version: ${appVersion}`,
      `View: ${currentView}`,
      `Display: ${viewportLabel} (${themeLabel})`,
      ``,
      trimmed || "(No description entered)",
    ].join("\n");
  }, [activeCategory.label, appVersion, currentView, message, themeLabel, viewportLabel]);

  const handleCopyDetails = async () => {
    try {
      await navigator.clipboard.writeText(buildDiagnosticSummary());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy to clipboard.");
    }
  };

  const handleSubmit = useCallback(async () => {
    const trimmed = message.trim();
    if (trimmed.length < 3) {
      setError("Please add a short description before sending.");
      textareaRef.current?.focus();
      return;
    }

    setError(null);
    setSubmitStatus("loading");

    const payload = {
      category,
      message: trimmed,
      metadata: {
        appVersion,
        currentView,
        viewport: viewportLabel,
        theme: themeLabel,
      },
    };

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not send report.");
      }

      const ticketId =
        typeof data.ticketId === "string" && data.ticketId ? data.ticketId : "SUP-LOCAL";

      try {
        const existingRaw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const next = [
          {
            ticketId,
            category,
            message: trimmed.slice(0, 500),
            currentView,
            appVersion,
            createdAt: new Date().toISOString(),
          },
          ...(Array.isArray(existing) ? existing : []),
        ].slice(0, 10);
        window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota or privacy-mode errors
      }

      setSubmitStatus("success");
      onSubmitted?.(ticketId, category);

      closeTimerRef.current = window.setTimeout(() => {
        setMessage("");
        setCategory("bug");
        setError(null);
        setSubmitStatus("idle");
        onClose();
      }, 650);
    } catch (err) {
      setSubmitStatus("error");
      setError(err instanceof Error ? err.message : "Failed to send report. Please try again.");
      window.setTimeout(() => setSubmitStatus("idle"), 1400);
    }
  }, [
    appVersion,
    category,
    currentView,
    message,
    onClose,
    onSubmitted,
    themeLabel,
    viewportLabel,
  ]);

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === "Enter") {
      e.preventDefault();
      if (submitStatus === "idle") {
        void handleSubmit();
      }
    }
  };

  return (
    <BottomSheet
      open={isOpen}
      onClose={handleClose}
      ariaLabel="Report an issue"
      zIndexClass="z-[80]"
      maxWidthClass="sm:max-w-md"
      heightClassName="max-h-[90dvh] sm:max-h-[85vh]"
      surfaceClassName={cn(
        "transition-colors duration-200",
        isDarkMode
          ? "bg-[#16171d] border-zinc-800 text-zinc-100 shadow-black/90"
          : "bg-white border-slate-200 text-slate-900 shadow-slate-300/60"
      )}
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 shrink-0">
            <Bug className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 leading-none truncate">
              Submit bug
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
              Report an issue or rough edge in this app
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          disabled={submitStatus === "loading"}
          aria-label="Close report dialog"
          className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-400 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
        {/* Category Selector */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800/80">
          {CATEGORY_OPTIONS.map((opt) => {
            const active = category === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCategory(opt.id);
                  if (error) setError(null);
                }}
                className={cn(
                  "py-1.5 px-2 rounded-lg text-xs font-medium transition-all cursor-pointer",
                  active
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white font-semibold shadow-2xs border border-slate-200/80 dark:border-zinc-700/70"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 border border-transparent"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Message Input */}
        <div className="space-y-1.5">
          <textarea
            ref={textareaRef}
            rows={4}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={handleTextareaKeyDown}
            maxLength={4000}
            placeholder={activeCategory.placeholder}
            aria-label="Describe the issue"
            className={cn(
              "w-full resize-none rounded-xl border px-3 py-2.5 text-xs leading-relaxed outline-none transition-colors",
              "bg-slate-50/70 dark:bg-zinc-900/70 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500",
              error
                ? "border-rose-400 dark:border-rose-500 focus:border-rose-500"
                : "border-slate-200 dark:border-zinc-800 focus:border-slate-400 dark:focus:border-zinc-600 focus:bg-white dark:focus:bg-zinc-900"
            )}
          />
          {error && (
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>

        {/* Auto-attached Diagnostics (Compact Read-Only) */}
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800/80 bg-slate-50/50 dark:bg-zinc-900/40 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
            <Info className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
            <span>Attached automatically with your report</span>
          </div>
          <dl className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-200/70 dark:border-zinc-800/70 text-[11px]">
            <div className="min-w-0">
              <dt className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Version
              </dt>
              <dd className="font-mono text-slate-700 dark:text-zinc-200 truncate mt-0.5">
                {appVersion}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Screen
              </dt>
              <dd className="text-slate-700 dark:text-zinc-200 truncate mt-0.5" title={currentView}>
                {currentView}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Display
              </dt>
              <dd className="font-mono text-slate-700 dark:text-zinc-200 truncate mt-0.5">
                {viewportLabel}
              </dd>
            </div>
          </dl>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug pt-0.5">
            Please avoid including vendor EINs, tax IDs, or passwords.
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-zinc-800/80 bg-slate-50/50 dark:bg-zinc-900/30 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={handleCopyDetails}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Copy details</span>
              <span className="sm:hidden">Copy</span>
            </>
          )}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitStatus === "loading"}
            className="pill-btn pill-btn-glass text-xs py-1.5! px-3.5! disabled:opacity-40"
          >
            Cancel
          </button>
          <ActionButton
            onClick={handleSubmit}
            status={submitStatus}
            disabled={submitStatus === "loading"}
            icon={<Send className="w-3.5 h-3.5" />}
            label="Send"
            loadingLabel="Sending..."
            successLabel="Sent"
            errorLabel="Retry"
            className="pill-btn pill-btn-solid text-xs font-semibold py-1.5! px-4!"
          />
        </div>
      </div>
    </BottomSheet>
  );
}
