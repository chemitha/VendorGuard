"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  Bug,
  X,
  Copy,
  Check,
  Send,
  Info,
  ImagePlus,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ActionButton, ActionButtonStatus } from "@/components/ui/ActionButton";
import {
  subscribeActionTrail,
  getRecentActionsSnapshot,
  getRecentActionsServerSnapshot,
} from "@/lib/actionTrail";
import versionInfo from "@/public/version.json";

export type SupportReportCategory = "bug" | "ui_friction" | "feature";

export interface SupportBugModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentView?: string;
  isDarkMode?: boolean;
  onSubmitted?: (ticketId: string, category: SupportReportCategory) => void;
}

interface AttachedScreenshot {
  id: string;
  name: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  sizeBytes: number;
  dataUrl: string;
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

const LOCAL_HISTORY_KEY = "taldra_support_reports";
const MAX_SCREENSHOTS = 2;
const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024;
const MAX_FINAL_BYTES = 3 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1600;
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

async function processScreenshotFile(file: File): Promise<AttachedScreenshot> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Only PNG, JPEG, or WebP screenshots are supported.");
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error("Screenshot is too large (max 8 MB before compression).");
  }

  const originalDataUrl = await readFileAsDataUrl(file);
  let mimeType = file.type as "image/png" | "image/jpeg" | "image/webp";
  let finalDataUrl = originalDataUrl;

  // Downscale very large screenshots or compress files over 2.5 MB
  if (typeof document !== "undefined") {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not decode image."));
      img.src = originalDataUrl;
    });

    const needsResize =
      img.naturalWidth > MAX_IMAGE_DIMENSION ||
      img.naturalHeight > MAX_IMAGE_DIMENSION;
    const needsCompress = file.size > 2.5 * 1024 * 1024;

    if (needsResize || needsCompress) {
      const scale = needsResize
        ? Math.min(
            MAX_IMAGE_DIMENSION / img.naturalWidth,
            MAX_IMAGE_DIMENSION / img.naturalHeight
          )
        : 1;
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        const targetMime = needsCompress ? "image/jpeg" : mimeType;
        const candidate = canvas.toDataURL(
          targetMime,
          targetMime === "image/png" ? undefined : 0.84
        );
        if (estimateDataUrlBytes(candidate) < estimateDataUrlBytes(originalDataUrl) || needsResize) {
          finalDataUrl = candidate;
          mimeType = targetMime;
        }
      }
    }
  }

  const sizeBytes = estimateDataUrlBytes(finalDataUrl);
  if (sizeBytes > MAX_FINAL_BYTES) {
    throw new Error("Compressed screenshot is still over 3 MB. Try cropping it.");
  }

  const safeName = (file.name || "screenshot.png")
    .replace(/[^\w.\- ]+/g, "_")
    .trim()
    .slice(0, 64) || "screenshot.png";

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: safeName,
    mimeType,
    sizeBytes,
    dataUrl: finalDataUrl,
  };
}

export function SupportBugModal({
  isOpen,
  onClose,
  isDarkMode = false,
  onSubmitted,
}: SupportBugModalProps) {
  const [category, setCategory] = useState<SupportReportCategory>("bug");
  const [message, setMessage] = useState("");
  const [screenshots, setScreenshots] = useState<AttachedScreenshot[]>([]);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitStatus, setSubmitStatus] = useState<ActionButtonStatus>("idle");
  const [copied, setCopied] = useState(false);

  const viewportLabel = useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getViewportServerSnapshot
  );
  const recentActions = useSyncExternalStore(
    subscribeActionTrail,
    getRecentActionsSnapshot,
    getRecentActionsServerSnapshot
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const appVersion = `v${versionInfo.version}`;
  const themeLabel = isDarkMode ? "Dark" : "Light";

  const activeCategory =
    CATEGORY_OPTIONS.find((opt) => opt.id === category) || CATEGORY_OPTIONS[0];

  const addScreenshotFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      const remaining = MAX_SCREENSHOTS - screenshots.length;
      if (remaining <= 0) {
        setError(`You can attach up to ${MAX_SCREENSHOTS} screenshots.`);
        return;
      }

      const toProcess = files.slice(0, remaining);
      setError(null);

      try {
        const processed: AttachedScreenshot[] = [];
        for (const file of toProcess) {
          const item = await processScreenshotFile(file);
          processed.push(item);
        }
        setScreenshots((prev) => [...prev, ...processed].slice(0, MAX_SCREENSHOTS));
        if (files.length > remaining) {
          setError(`Only the first ${MAX_SCREENSHOTS} screenshots were attached.`);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not attach screenshot."
        );
      }
    },
    [screenshots.length]
  );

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

  // Support Ctrl+V / Cmd+V screenshot pasting anywhere while dialog is open
  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imageFiles = items
        .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
        .map((item) => item.getAsFile())
        .filter((file): file is File => Boolean(file));

      if (imageFiles.length > 0) {
        e.preventDefault();
        void addScreenshotFiles(imageFiles);
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [isOpen, addScreenshotFiles]);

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
    setIsDraggingImage(false);
    onClose();
  }, [onClose, submitStatus]);

  useEscapeLayer(isOpen, handleClose, 80);

  const buildDiagnosticSummary = useCallback(() => {
    const trimmed = message.trim();
    const lines = [
      `Taldra Support Report`,
      `Type: ${activeCategory.label}`,
      `Version: ${appVersion}`,
      `Display: ${viewportLabel} (${themeLabel})`,
    ];
    if (recentActions.length > 0) {
      lines.push(`Recent actions: ${recentActions.join(" -> ")}`);
    }
    if (screenshots.length > 0) {
      lines.push(`Screenshots attached: ${screenshots.length}`);
    }
    lines.push(``, trimmed || "(No description entered)");
    return lines.join("\n");
  }, [
    activeCategory.label,
    appVersion,
    message,
    recentActions,
    screenshots.length,
    themeLabel,
    viewportLabel,
  ]);

  const handleCopyDetails = async () => {
    try {
      await navigator.clipboard.writeText(buildDiagnosticSummary());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy to clipboard.");
    }
  };

  const handleRemoveScreenshot = (id: string) => {
    setScreenshots((prev) => prev.filter((item) => item.id !== id));
    if (error) setError(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImage(false);
    const files = Array.from(e.dataTransfer.files || []).filter((file) =>
      file.type.startsWith("image/")
    );
    if (files.length === 0) {
      setError("Drop a PNG, JPEG, or WebP screenshot image.");
      return;
    }
    void addScreenshotFiles(files);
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
        viewport: viewportLabel,
        theme: themeLabel,
      },
      recentActions: recentActions.slice(-5),
      screenshots: screenshots.map((s) => ({
        name: s.name,
        mimeType: s.mimeType,
        sizeBytes: s.sizeBytes,
        dataUrl: s.dataUrl,
      })),
    };

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "Could not send report."
        );
      }

      const ticketId =
        typeof data.ticketId === "string" && data.ticketId
          ? data.ticketId
          : "SUP-LOCAL";

      try {
        const existingRaw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const next = [
          {
            ticketId,
            category,
            message: trimmed.slice(0, 500),
            recentActions: recentActions.slice(-5),
            screenshotCount: screenshots.length,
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
        setScreenshots([]);
        setError(null);
        setSubmitStatus("idle");
        onClose();
      }, 650);
    } catch (err) {
      setSubmitStatus("error");
      setError(
        err instanceof Error
          ? err.message
          : "Failed to send report. Please try again."
      );
      window.setTimeout(() => setSubmitStatus("idle"), 1400);
    }
  }, [
    appVersion,
    category,
    message,
    onClose,
    onSubmitted,
    recentActions,
    screenshots,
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
          <div className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 shrink-0">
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
          className="w-8 h-8 rounded-full border border-slate-200 dark:border-zinc-800 text-slate-400 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer disabled:opacity-40 shrink-0 flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
        {/* Category Selector */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-slate-100/90 dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800/80">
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
                  "py-1.5 px-2 rounded-full text-xs font-medium transition-all cursor-pointer",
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
              "w-full resize-none rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed outline-none transition-colors",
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

        {/* Optional Screenshot Attach / Drop / Paste */}
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              void addScreenshotFiles(files);
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingImage(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingImage(false);
            }}
            onDrop={handleDrop}
            className={cn(
              "rounded-2xl border border-dashed px-3 py-2.5 transition-colors flex items-center justify-between gap-2.5",
              isDraggingImage
                ? "border-slate-900 dark:border-zinc-200 bg-slate-100 dark:bg-zinc-800/70"
                : "border-slate-200 dark:border-zinc-800 bg-slate-50/40 dark:bg-zinc-900/30"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ImagePlus className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-700 dark:text-zinc-200 truncate">
                  Screenshot (optional)
                </p>
                <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                  Paste (Ctrl+V), drop, or choose up to {MAX_SCREENSHOTS} images
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={screenshots.length >= MAX_SCREENSHOTS}
              className="px-3 py-1 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              Attach
            </button>
          </div>

          {screenshots.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {screenshots.map((shot) => (
                <div
                  key={shot.id}
                  className="group relative rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/70 overflow-hidden"
                >
                  <div className="aspect-video w-full bg-slate-100 dark:bg-zinc-950 overflow-hidden">
                    <img
                      src={shot.dataUrl}
                      alt={shot.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-2 py-1.5 flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-mono text-slate-600 dark:text-zinc-300 truncate">
                      {shot.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 shrink-0">
                      {formatBytes(shot.sizeBytes)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveScreenshot(shot.id)}
                    aria-label={`Remove ${shot.name}`}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Auto-attached Diagnostics (Compact Read-Only) */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 bg-slate-50/50 dark:bg-zinc-900/40 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
            <Info className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
            <span>Attached automatically with your report</span>
          </div>
          <dl className="grid grid-cols-2 gap-3 pt-1.5 border-t border-slate-200/70 dark:border-zinc-800/70 text-[11px]">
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
                Display
              </dt>
              <dd className="font-mono text-slate-700 dark:text-zinc-200 truncate mt-0.5">
                {viewportLabel}
              </dd>
            </div>
          </dl>
          {recentActions.length > 0 && (
            <div className="pt-1.5 border-t border-slate-200/70 dark:border-zinc-800/70">
              <dt className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Recent actions
              </dt>
              <dd className="text-[11px] text-slate-700 dark:text-zinc-200 mt-1 leading-relaxed">
                {recentActions.slice(-4).join(" -> ")}
              </dd>
            </div>
          )}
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
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer whitespace-nowrap"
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
