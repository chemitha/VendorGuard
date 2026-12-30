"use client";

import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useId,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

export interface TooltipMedia {
  type: "image" | "gif" | "video";
  src: string;
  alt?: string;
  poster?: string;
}

export interface TooltipAction {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
}

export interface TooltipProps {
  children: React.ReactNode;
  /** Simple label or custom node shown inside the tooltip. */
  content?: React.ReactNode;
  /** Optional bold heading for richer/tutorial tooltips. */
  title?: string;
  /** Optional body copy below the heading. */
  description?: React.ReactNode;
  /** Optional keyboard shortcut badge (e.g. "?", ",", "I", "Ctrl+K"). */
  shortcut?: string;
  /** When set, highlights why a disabled control is unavailable. */
  disabledReason?: string;
  /** Optional image, GIF, or looping video tutorial preview. */
  media?: TooltipMedia;
  /** Optional interactive action buttons inside the tooltip. */
  actions?: TooltipAction[];
  /** Preferred side; automatically flips when near viewport edges. */
  side?: "top" | "bottom";
  /** Preferred horizontal alignment; always clamped inside viewport. */
  align?: "center" | "start" | "end";
  /** Hover open delay in ms (default 180ms so accidental sweeps stay quiet). */
  delayMs?: number;
  /** Disable tooltip rendering entirely while keeping children intact. */
  disabled?: boolean;
  /** Extra classes on the trigger wrapper span. */
  className?: string;
  /** Optional custom width class for the tooltip card. */
  contentClassName?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

export function Tooltip({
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
  className,
  contentClassName,
}: TooltipProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords>({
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
        className={cn("inline-flex", className)}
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
            className={cn(
              "fixed z-[90] rounded-xl border backdrop-blur-md shadow-xl transition-opacity duration-150 motion-reduce:transition-none",
              "bg-white/95 border-slate-200 text-slate-900 shadow-slate-300/40",
              "dark:bg-zinc-900/95 dark:border-zinc-700/90 dark:text-zinc-100 dark:shadow-black/70",
              isInteractive ? "pointer-events-auto" : "pointer-events-none select-none",
              hasRichContent ? "w-64 sm:w-72 overflow-hidden" : "px-2.5 py-1.5 max-w-[260px]",
              coords.top < 0 ? "opacity-0" : "opacity-100",
              contentClassName
            )}
          >
            {media && (
              <div className="w-full bg-slate-100 dark:bg-zinc-950 border-b border-slate-200/80 dark:border-zinc-800 overflow-hidden">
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
                        className={cn(
                          "px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                          act.variant === "primary"
                            ? "bg-slate-900 text-white hover:bg-black dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                            : "border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-700"
                        )}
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
                  className={cn(
                    "font-medium",
                    disabledReason
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-slate-800 dark:text-zinc-100"
                  )}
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
