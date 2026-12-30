"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, AlertCircle, X } from "lucide-react";

export type PluginActionStatus = "idle" | "loading" | "success" | "error";

export interface PluginActionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => unknown | Promise<unknown>;
  icon?: React.ReactNode;
  label: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  status?: PluginActionStatus;
  minLoadingMs?: number;
  feedbackDurationMs?: number;
}

/**
 * Self-contained spinner-to-checkmark button for the Automated Report Generator plugin.
 * Requires only React and lucide-react so the plugin remains portable across projects.
 */
export function PluginActionButton({
  onClick,
  icon,
  label,
  loadingLabel,
  successLabel,
  errorLabel,
  status: controlledStatus,
  minLoadingMs = 280,
  feedbackDurationMs = 1500,
  className = "",
  disabled,
  type = "button",
  ...rest
}: PluginActionButtonProps) {
  const [internalStatus, setInternalStatus] = useState<PluginActionStatus>("idle");
  const isMountedRef = useRef(true);
  const resetTimerRef = useRef<number | null>(null);

  const status = controlledStatus ?? internalStatus;
  const isBusy = status === "loading";

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const scheduleReset = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setInternalStatus("idle");
      }
    }, feedbackDurationMs);
  }, [feedbackDurationMs]);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!onClick || disabled || isBusy) return;
    if (controlledStatus !== undefined) {
      await onClick(e);
      return;
    }

    const startedAt = performance.now();
    setInternalStatus("loading");
    try {
      const result = await onClick(e);
      const elapsed = performance.now() - startedAt;
      if (minLoadingMs > 0 && elapsed < minLoadingMs) {
        await new Promise((r) => window.setTimeout(r, minLoadingMs - elapsed));
      }
      if (!isMountedRef.current) return;
      setInternalStatus(result === false ? "error" : "success");
      scheduleReset();
    } catch {
      const elapsed = performance.now() - startedAt;
      if (minLoadingMs > 0 && elapsed < minLoadingMs) {
        await new Promise((r) => window.setTimeout(r, minLoadingMs - elapsed));
      }
      if (!isMountedRef.current) return;
      setInternalStatus("error");
      scheduleReset();
    }
  };

  const currentLabel =
    status === "loading"
      ? loadingLabel || label
      : status === "success"
      ? successLabel || label
      : status === "error"
      ? errorLabel || label
      : label;

  return (
    <button
      type={type}
      disabled={disabled || isBusy}
      aria-busy={isBusy}
      onClick={handleClick}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-zinc-500 ${className}`}
      {...rest}
    >
      {status === "loading" ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
      ) : status === "success" ? (
        <Check className="w-3.5 h-3.5 stroke-[2.5] text-emerald-500 shrink-0" />
      ) : status === "error" ? (
        <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
      ) : (
        icon
      )}
      <span>{currentLabel}</span>
    </button>
  );
}

export interface PluginHoldConfirmButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onConfirm: () => void;
  holdDurationMs?: number;
  variant?: "fill" | "ring";
  icon?: React.ReactNode;
  label?: string;
  holdingLabel?: string;
  confirmedLabel?: string;
}

/**
 * Self-contained hold-to-confirm destructive button for the report generator plugin.
 * Supports pointer, touch, and Space/Enter keyboard hold with zero external dependencies.
 */
export function PluginHoldConfirmButton({
  onConfirm,
  holdDurationMs = 1200,
  variant = "fill",
  icon,
  label,
  holdingLabel = "Hold...",
  confirmedLabel,
  className = "",
  disabled,
  title,
  "aria-label": ariaLabel,
  type = "button",
  ...rest
}: PluginHoldConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const committedRef = useRef(false);
  const confirmResetRef = useRef<number | null>(null);
  const keyHeldRef = useRef(false);
  const onConfirmRef = useRef(onConfirm);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startTimeRef.current = null;
  }, []);

  const cancelHold = useCallback(() => {
    stopLoop();
    keyHeldRef.current = false;
    setIsHolding(false);
    setProgress(0);
  }, [stopLoop]);

  const startHold = useCallback(() => {
    if (disabled || isConfirmed || startTimeRef.current !== null) return;
    committedRef.current = false;
    setIsHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (startTimeRef.current === null) return;
      const elapsed = now - startTimeRef.current;
      const next = Math.min(1, elapsed / holdDurationMs);
      setProgress(next);

      if (next >= 1) {
        stopLoop();
        setIsHolding(false);
        setProgress(0);
        if (!committedRef.current) {
          committedRef.current = true;
          keyHeldRef.current = false;
          setIsConfirmed(true);
          onConfirmRef.current();
          if (confirmResetRef.current !== null) {
            window.clearTimeout(confirmResetRef.current);
          }
          confirmResetRef.current = window.setTimeout(() => {
            setIsConfirmed(false);
          }, 1200);
        }
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, isConfirmed, holdDurationMs, stopLoop]);

  useEffect(() => {
    const onBlur = () => cancelHold();
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("blur", onBlur);
      stopLoop();
      if (confirmResetRef.current !== null) {
        window.clearTimeout(confirmResetRef.current);
      }
    };
  }, [cancelHold, stopLoop]);

  const secondsLabel = (holdDurationMs / 1000).toFixed(1).replace(/\.0$/, "");
  const effectiveTitle = title
    ? `${title} (hold ${secondsLabel}s)`
    : `Hold ${secondsLabel}s to confirm`;
  const effectiveAriaLabel = ariaLabel
    ? `${ariaLabel} (hold ${secondsLabel} seconds to confirm)`
    : label
    ? `${label} (hold ${secondsLabel} seconds to confirm)`
    : `Hold ${secondsLabel} seconds to confirm`;

  const displayLabel = isConfirmed
    ? confirmedLabel || label
    : isHolding
    ? holdingLabel
    : label;

  const ringRadius = 11;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <button
      type={type}
      disabled={disabled}
      title={effectiveTitle}
      aria-label={effectiveAriaLabel}
      aria-pressed={isHolding}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.stopPropagation();
        startHold();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        cancelHold();
      }}
      onPointerLeave={() => cancelHold()}
      onPointerCancel={() => cancelHold()}
      onContextMenu={(e) => {
        if (isHolding) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && isHolding) {
          e.stopPropagation();
          cancelHold();
          return;
        }
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          if (!keyHeldRef.current) {
            keyHeldRef.current = true;
            startHold();
          }
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          cancelHold();
        }
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className={`relative overflow-hidden select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 ${className}`}
      {...rest}
    >
      {variant === "fill" && isHolding && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full text-rose-500/25 dark:text-rose-500/35"
        >
          <rect x="0" y="0" width={progress * 100} height="100" fill="currentColor" />
        </svg>
      )}

      {variant === "ring" && isHolding && (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className="pointer-events-none absolute inset-0 w-full h-full -rotate-90 text-rose-600 dark:text-rose-400"
        >
          <circle
            cx="14"
            cy="14"
            r={ringRadius}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth="2.5"
          />
          <circle
            cx="14"
            cy="14"
            r={ringRadius}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringCircumference * (1 - progress)}
          />
        </svg>
      )}

      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {isConfirmed ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.5] shrink-0" />
        ) : (
          icon
        )}
        {displayLabel !== undefined && <span>{displayLabel}</span>}
      </span>
    </button>
  );
}

export interface PluginToastRecord {
  id: string;
  title: string;
  message: string;
  tone: "success" | "warning" | "error" | "info";
}

export function enqueuePluginToast(
  prev: PluginToastRecord[],
  next: PluginToastRecord,
  maxVisible = 3
): PluginToastRecord[] {
  const deduped = prev.filter((t) => t.id !== next.id);
  if (deduped.length + 1 <= maxVisible) {
    return [next, ...deduped];
  }

  let evictIdx = -1;
  for (let i = deduped.length - 1; i >= 0; i--) {
    if (deduped[i].tone !== "error") {
      evictIdx = i;
      break;
    }
  }

  if (next.tone !== "error" && evictIdx === -1) {
    return deduped.slice(0, maxVisible);
  }

  if (evictIdx === -1) {
    evictIdx = deduped.length - 1;
  }
  const kept = [...deduped];
  if (evictIdx >= 0) {
    kept.splice(evictIdx, 1);
  }
  return [next, ...kept].slice(0, maxVisible);
}

export function PluginToastStack({
  toasts,
  onDismiss,
}: {
  toasts: PluginToastRecord[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      aria-label="Report generator notifications"
      className="fixed top-[max(0.75rem,env(safe-area-inset-top))] sm:top-auto sm:bottom-5 left-0 right-0 sm:left-5 sm:right-auto z-50 flex flex-col gap-2 w-full max-w-[368px] sm:max-w-sm mx-auto sm:mx-0 pointer-events-none px-3 sm:px-0"
    >
      {toasts.slice(0, 3).map((toast) => (
        <PluginToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function PluginToastCard({
  toast,
  onDismiss,
}: {
  toast: PluginToastRecord;
  onDismiss: (id: string) => void;
}) {
  const isError = toast.tone === "error";
  const durationMs = 4500;
  const remainingRef = useRef(durationMs);
  const startedAtRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [progress, setProgress] = useState(1);
  const isPaused = isHovered || isFocusWithin;

  useEffect(() => {
    if (isError) return;

    if (isPaused) {
      if (startedAtRef.current > 0) {
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (performance.now() - startedAtRef.current)
        );
        startedAtRef.current = 0;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    if (remainingRef.current <= 0) {
      onDismiss(toast.id);
      return;
    }

    startedAtRef.current = performance.now();
    const timer = window.setTimeout(() => onDismiss(toast.id), remainingRef.current);

    const tick = () => {
      if (startedAtRef.current <= 0) return;
      const left = Math.max(
        0,
        remainingRef.current - (performance.now() - startedAtRef.current)
      );
      setProgress(left / durationMs);
      if (left > 0) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(timer);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (startedAtRef.current > 0) {
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (performance.now() - startedAtRef.current)
        );
        startedAtRef.current = 0;
      }
    };
  }, [isError, isPaused, toast.id, onDismiss]);

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setIsHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setIsHovered(false);
      }}
      onFocusCapture={() => setIsFocusWithin(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocusWithin(false);
        }
      }}
      className={`pointer-events-auto relative overflow-hidden rounded-xl sm:rounded-lg border bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md shadow-lg px-3 py-2.5 sm:p-3.5 flex items-start justify-between gap-3 ${
        isError
          ? "border-rose-300 dark:border-rose-700"
          : "border-slate-200 dark:border-zinc-700"
      }`}
    >
      <div className="space-y-0.5 min-w-0">
        <div className="flex items-center gap-2">
          <div
            className={`text-xs font-semibold ${
              toast.tone === "success"
                ? "text-emerald-700 dark:text-emerald-400"
                : toast.tone === "warning"
                ? "text-amber-700 dark:text-amber-400"
                : isError
                ? "text-rose-700 dark:text-rose-400"
                : "text-slate-900 dark:text-zinc-100"
            }`}
          >
            {toast.title}
          </div>
          {(isError || isPaused) && (
            <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
              {isError ? "Action needed" : "Paused"}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-600 dark:text-zinc-400">{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 rounded-full p-0.5"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      {!isError && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 2"
          preserveAspectRatio="none"
          className={`pointer-events-none absolute inset-x-0 bottom-0 w-full h-[2px] ${
            toast.tone === "success"
              ? "text-emerald-500"
              : toast.tone === "warning"
              ? "text-amber-500"
              : "text-sky-500"
          }`}
        >
          <rect x="0" y="0" width={progress * 100} height="2" fill="currentColor" />
        </svg>
      )}
    </div>
  );
}

const tooltipEmptySubscribe = () => () => {};

export interface PluginTooltipMedia {
  type: "image" | "gif" | "video";
  src: string;
  alt?: string;
  poster?: string;
}

export interface PluginTooltipAction {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
}

export interface PluginTooltipProps {
  children: React.ReactNode;
  content?: React.ReactNode;
  title?: string;
  description?: React.ReactNode;
  shortcut?: string;
  disabledReason?: string;
  media?: PluginTooltipMedia;
  actions?: PluginTooltipAction[];
  side?: "top" | "bottom";
  align?: "center" | "start" | "end";
  delayMs?: number;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
}

interface PluginTooltipCoords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

/**
 * Self-contained portal tooltip for the Automated Report Generator plugin.
 * Supports button hints, disabled-state explanations, and optional image/GIF/video tutorials with actions.
 * Uses only React, react-dom, and standard Tailwind classes so the plugin stays 100% portable.
 */
export function PluginTooltip({
  children,
  content,
  title,
  description,
  shortcut,
  disabledReason,
  media,
  actions,
  side = "top",
  align = "center",
  delayMs = 180,
  disabled = false,
  className = "",
  contentClassName = "",
}: PluginTooltipProps) {
  const isClient = useSyncExternalStore(
    tooltipEmptySubscribe,
    () => true,
    () => false
  );
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PluginTooltipCoords>({
    top: -9999,
    left: -9999,
    placement: side,
  });

  const hasRichContent = Boolean(title || description || media || (actions && actions.length > 0));
  const isInteractive = Boolean(media || (actions && actions.length > 0));
  const hasAnyContent = Boolean(disabledReason || content || hasRichContent);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const bubbleEl = bubbleRef.current;
    if (!triggerEl || !bubbleEl) return;

    const tr = triggerEl.getBoundingClientRect();
    const br = bubbleEl.getBoundingClientRect();
    const margin = 8;
    const gap = 8;

    const spaceAbove = tr.top - margin;
    const spaceBelow = window.innerHeight - tr.bottom - margin;
    let placement: "top" | "bottom" = side;
    if (side === "top" && spaceAbove < br.height + gap && spaceBelow > spaceAbove) {
      placement = "bottom";
    } else if (side === "bottom" && spaceBelow < br.height + gap && spaceAbove > spaceBelow) {
      placement = "top";
    }

    const top = placement === "top" ? tr.top - br.height - gap : tr.bottom + gap;

    let left: number;
    if (align === "start") {
      left = tr.left;
    } else if (align === "end") {
      left = tr.right - br.width;
    } else {
      left = tr.left + tr.width / 2 - br.width / 2;
    }
    left = Math.max(margin, Math.min(left, window.innerWidth - br.width - margin));

    const clampedTop = Math.max(margin, Math.min(top, window.innerHeight - br.height - margin));
    setCoords({ top: clampedTop, left, placement });
  }, [align, side]);

  const canUseHoverTooltip = useCallback(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }, []);

  const dismissImmediately = useCallback(() => {
    clearTimers();
    setOpen(false);
  }, [clearTimers]);

  const scheduleOpen = useCallback(() => {
    if (disabled || !hasAnyContent || !canUseHoverTooltip()) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) return;
    openTimerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, delayMs);
  }, [canUseHoverTooltip, delayMs, disabled, hasAnyContent, open]);

  const handlePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLSpanElement>) => {
      if (e.pointerType !== "mouse") return;
      scheduleOpen();
    },
    [scheduleOpen]
  );

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent<HTMLSpanElement>) => {
      if (e.pointerType !== "mouse") return;
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (isInteractive) {
        closeTimerRef.current = window.setTimeout(() => {
          setOpen(false);
        }, 140);
      } else {
        setOpen(false);
      }
    },
    [isInteractive]
  );

  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLSpanElement>) => {
      if (!canUseHoverTooltip()) return;
      const target = e.target as HTMLElement;
      let isFocusVisible = true;
      try {
        isFocusVisible = target.matches(":focus-visible");
      } catch {
        isFocusVisible = true;
      }
      if (!isFocusVisible) return;
      scheduleOpen();
    },
    [canUseHoverTooltip, scheduleOpen]
  );

  const scheduleClose = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (isInteractive) {
      closeTimerRef.current = window.setTimeout(() => {
        setOpen(false);
      }, 140);
    } else {
      setOpen(false);
    }
  }, [isInteractive]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(updatePosition);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleReposition = () => updatePosition();
    const handleScroll = () => setOpen(false);
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const handleMediaChange = (e: MediaQueryListEvent) => {
      if (!e.matches) setOpen(false);
    };

    window.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleScroll, true);
    mq.addEventListener("change", handleMediaChange);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleScroll, true);
      mq.removeEventListener("change", handleMediaChange);
    };
  }, [open, updatePosition]);

  useEffect(() => clearTimers, [clearTimers]);

  if (disabled || !hasAnyContent) {
    return <>{children}</>;
  }

  return (
    <>
      <span
        ref={triggerRef}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onPointerDown={dismissImmediately}
        onClick={dismissImmediately}
        onFocus={handleFocus}
        onBlur={scheduleClose}
        aria-describedby={open ? tooltipId : undefined}
        className={`inline-flex ${className}`.trim()}
      >
        {children}
      </span>

      {isClient &&
        open &&
        createPortal(
          <div
            ref={bubbleRef}
            id={tooltipId}
            role="tooltip"
            onMouseEnter={isInteractive ? clearTimers : undefined}
            onMouseLeave={isInteractive ? scheduleClose : undefined}
            style={{ top: coords.top, left: coords.left }}
            className={`fixed z-[90] rounded-xl border backdrop-blur-md shadow-xl transition-opacity duration-150 motion-reduce:transition-none bg-white/95 border-slate-200 text-slate-900 shadow-slate-300/40 dark:bg-zinc-900/95 dark:border-zinc-700/90 dark:text-zinc-100 dark:shadow-black/70 ${
              isInteractive ? "pointer-events-auto" : "pointer-events-none select-none"
            } ${
              hasRichContent ? "w-64 sm:w-72 overflow-hidden" : "px-2.5 py-1.5 max-w-[260px]"
            } ${coords.top < 0 ? "opacity-0" : "opacity-100"} ${contentClassName}`.trim()}
          >
            {media && (
              <div className="w-full bg-slate-100 dark:bg-[#121318] border-b border-slate-200/80 dark:border-zinc-800 overflow-hidden">
                {media.type === "video" ? (
                  <video
                    src={media.src}
                    poster={media.poster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-36 object-cover block"
                  />
                ) : (
                  <img
                    src={media.src}
                    alt={media.alt || title || "Tooltip preview"}
                    className="w-full h-36 object-cover block"
                  />
                )}
              </div>
            )}

            {hasRichContent ? (
              <div className="p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  {title && (
                    <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
                      {title}
                    </div>
                  )}
                  {shortcut && (
                    <kbd className="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 font-mono text-[10px] font-semibold text-slate-600 dark:text-zinc-300 leading-none">
                      {shortcut}
                    </kbd>
                  )}
                </div>
                {description && (
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-300">
                    {description}
                  </p>
                )}
                {!description && content && (
                  <div className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-300">
                    {content}
                  </div>
                )}
                {disabledReason && (
                  <p className="text-[11px] leading-snug font-medium text-amber-700 dark:text-amber-400 pt-1 border-t border-slate-200/70 dark:border-zinc-800">
                    {disabledReason}
                  </p>
                )}
                {actions && actions.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-1.5">
                    {actions.map((act) => (
                      <button
                        key={act.label}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          act.onClick();
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                          act.variant === "primary"
                            ? "bg-slate-900 text-white hover:bg-black dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                            : "border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-700"
                        }`}
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] leading-snug">
                <span
                  className={`font-medium ${
                    disabledReason
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-slate-800 dark:text-zinc-100"
                  }`}
                >
                  {disabledReason || content}
                </span>
                {shortcut && !disabledReason && (
                  <kbd className="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 font-mono text-[10px] font-semibold text-slate-600 dark:text-zinc-300 leading-none">
                    {shortcut}
                  </kbd>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
