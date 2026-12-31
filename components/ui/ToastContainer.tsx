"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  X,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AppNotification } from "@/types/compliance";

export const MAX_VISIBLE_TOASTS = 5;
export const COLLAPSED_DECK_DEPTH = 3;
export const DEFAULT_TOAST_DURATION_MS = 4500;
const MIN_TOAST_DURATION_MS = 4200;
const MAX_TOAST_DURATION_MS = 9500;
const STACK_GAP_PX = 10;
const PEEK_OFFSET_PX = 10;
const PEEK_SCALE_STEP = 0.045;

/**
 * Scales auto-dismiss duration to message length (~55ms per extra character above 40)
 * so short confirmations clear quickly while longer notices remain readable.
 */
export function computeToastDurationMs(
  title: string,
  message: string,
  explicitMs?: number
): number {
  if (typeof explicitMs === "number" && explicitMs > 0) {
    return explicitMs;
  }
  const totalLen = (title?.length || 0) + (message?.length || 0);
  const extraChars = Math.max(0, totalLen - 40);
  return Math.min(MAX_TOAST_DURATION_MS, Math.max(MIN_TOAST_DURATION_MS, DEFAULT_TOAST_DURATION_MS + extraChars * 55));
}

/**
 * Adds a notification toast into a smooth stacked deck:
 * - Merges matching active toasts by incrementing repeatCount (x2, x3...) and promoting to front.
 * - Keeps up to MAX_VISIBLE_TOASTS cards in the deck without abrupt popLayout jumping.
 * - Protects sticky error toasts by evicting the oldest non-error toast first.
 */
export function enqueueCappedToast<
  T extends {
    id: string;
    type: string;
    title?: string;
    message?: string;
    timestamp?: string;
    repeatCount?: number;
    lastUpdatedAt?: number;
  }
>(prev: T[], next: T, maxVisible = MAX_VISIBLE_TOASTS): T[] {
  const dedupeKeyMatch = (item: T) =>
    item.id === next.id ||
    (Boolean(next.title) &&
      item.title === next.title &&
      item.message === next.message &&
      item.type === next.type);

  const existingIdx = prev.findIndex(dedupeKeyMatch);
  if (existingIdx !== -1) {
    const existing = prev[existingIdx];
    const merged: T = {
      ...existing,
      ...next,
      id: existing.id, // Preserve stable key so the card updates cleanly in place
      repeatCount: (existing.repeatCount ?? 1) + 1,
      lastUpdatedAt: next.lastUpdatedAt ?? Date.now(),
    };
    return [merged, ...prev.filter((_, i) => i !== existingIdx)].slice(0, maxVisible);
  }

  const fresh: T = {
    ...next,
    repeatCount: next.repeatCount ?? 1,
    lastUpdatedAt: next.lastUpdatedAt ?? Date.now(),
  };

  if (prev.length < maxVisible) {
    return [fresh, ...prev];
  }

  const kept = [...prev];
  const isNextError = fresh.type === "error";

  // Prefer evicting the oldest non-error toast so sticky errors are protected
  let evictIdx = -1;
  for (let i = kept.length - 1; i >= 0; i--) {
    if (kept[i].type !== "error") {
      evictIdx = i;
      break;
    }
  }

  if (evictIdx === -1) {
    if (!isNextError) {
      // Every slot holds an active error toast; keep errors pinned
      return kept.slice(0, maxVisible);
    }
    evictIdx = kept.length - 1;
  }

  if (evictIdx >= 0) {
    kept.splice(evictIdx, 1);
  }
  return [fresh, ...kept].slice(0, maxVisible);
}

export interface ToastContainerProps {
  toasts: AppNotification[];
  onDismiss: (id: string) => void;
  onDismissAll?: () => void;
}

const desktopMqSubscribe = (cb: () => void) => {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(min-width: 640px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export function ToastContainer({ toasts, onDismiss, onDismissAll }: ToastContainerProps) {
  const isDesktop = useSyncExternalStore(
    desktopMqSubscribe,
    () => window.matchMedia("(min-width: 640px)").matches,
    () => true
  );
  const stackToasts = useMemo(() => toasts.slice(0, MAX_VISIBLE_TOASTS), [toasts]);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [isTouchExpanded, setIsTouchExpanded] = useState(false);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const shouldReduceMotion = useReducedMotion();

  const isExpanded = isHovered || isFocusWithin || (isTouchExpanded && stackToasts.length > 1);
  const hasMultiple = stackToasts.length > 1;
  const [prevExpanded, setPrevExpanded] = useState(isExpanded);
  const [staggerMode, setStaggerMode] = useState<"expand" | "collapse" | null>(null);

  if (isExpanded !== prevExpanded) {
    setPrevExpanded(isExpanded);
    setStaggerMode(isExpanded ? "expand" : "collapse");
  }

  // Collapse touch expansion once stack drops back to 0 or 1
  useEffect(() => {
    if (stackToasts.length <= 1 && isTouchExpanded) {
      const id = window.setTimeout(() => setIsTouchExpanded(false), 0);
      return () => window.clearTimeout(id);
    }
  }, [stackToasts.length, isTouchExpanded]);

  // Clear stagger mode shortly after expand/collapse settles so normal enters/exits stay snappy
  useEffect(() => {
    if (!staggerMode) return;
    const id = window.setTimeout(() => setStaggerMode(null), 320);
    return () => window.clearTimeout(id);
  }, [staggerMode, isExpanded]);

  const handleMeasureHeight = useCallback((id: string, height: number) => {
    setHeights((prev) => {
      if (prev[id] && Math.abs(prev[id] - height) < 1) return prev;
      return { ...prev, [id]: height };
    });
  }, []);

  // Precompute vertical offsets:
  // - Desktop: latest at bottom (y=0), older cards fan upward.
  // - Mobile collapsed: latest at top (y=0), older cards peek beneath.
  // - Mobile expanded: oldest at top (y=0), latest rolls down to the bottom.
  const offsets = useMemo(() => {
    const map: Record<string, number> = {};
    let running = 0;
    for (let i = 0; i < stackToasts.length; i++) {
      const t = stackToasts[i];
      map[t.id] = running;
      running += (heights[t.id] ?? 80) + STACK_GAP_PX;
    }

    const mobileExpandedMap: Record<string, number> = {};
    let mobileRunning = 0;
    for (let i = stackToasts.length - 1; i >= 0; i--) {
      const t = stackToasts[i];
      mobileExpandedMap[t.id] = mobileRunning;
      mobileRunning += (heights[t.id] ?? 80) + STACK_GAP_PX;
    }

    return {
      map,
      mobileExpandedMap,
      totalHeight: Math.max(0, running - STACK_GAP_PX),
    };
  }, [stackToasts, heights]);

  const frontHeight = stackToasts[0] ? heights[stackToasts[0].id] ?? 80 : 0;
  const peekDepth = Math.min(Math.max(0, stackToasts.length - 1), COLLAPSED_DECK_DEPTH - 1);
  const containerHeight = isExpanded
    ? offsets.totalHeight
    : frontHeight + peekDepth * PEEK_OFFSET_PX;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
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
      className={cn(
        "fixed top-[max(0.75rem,env(safe-area-inset-top))] sm:top-auto sm:bottom-6 left-0 right-0 sm:left-6 sm:right-auto z-[70] max-w-[368px] sm:max-w-[388px] w-full mx-auto sm:mx-0 px-3 sm:px-0",
        stackToasts.length === 0 ? "pointer-events-none" : "pointer-events-auto"
      )}
    >
      <div
        className="relative w-full transition-[height] duration-250 ease-out"
        style={{ height: stackToasts.length > 0 ? Math.max(frontHeight, containerHeight) : 0 }}
      >
        <AnimatePresence initial={false}>
          {stackToasts.map((toast, index) => {
            const isFront = index === 0;
            const collapsedHidden = !isExpanded && index >= COLLAPSED_DECK_DEPTH;
            const targetY = isExpanded
              ? isDesktop
                ? -(offsets.map[toast.id] ?? 0)
                : offsets.mobileExpandedMap[toast.id] ?? 0
              : (isDesktop ? -1 : 1) *
                Math.min(index, COLLAPSED_DECK_DEPTH - 1) *
                PEEK_OFFSET_PX;
            const targetScale = isExpanded
              ? 1
              : Math.max(0.84, 1 - Math.min(index, COLLAPSED_DECK_DEPTH) * PEEK_SCALE_STEP);
            const targetOpacity = collapsedHidden
              ? 0
              : isExpanded
              ? 1
              : Math.max(0.55, 1 - index * 0.16);
            // Mobile roll wave: index 0 (latest) leads both down-to-bottom expand and bottom-to-top collapse
            const staggerDelay =
              !isDesktop && !shouldReduceMotion && staggerMode
                ? index * (staggerMode === "collapse" ? 0.045 : 0.035)
                : 0;

            return (
              <ToastItem
                key={toast.id}
                toast={toast}
                index={index}
                isDesktop={isDesktop}
                isFront={isFront}
                isStackExpanded={isExpanded}
                isGroupPaused={isHovered || isFocusWithin || isTouchExpanded}
                totalCount={stackToasts.length}
                targetY={targetY}
                targetScale={targetScale}
                targetOpacity={targetOpacity}
                staggerDelay={staggerDelay}
                shouldReduceMotion={Boolean(shouldReduceMotion)}
                onDismiss={onDismiss}
                onMeasureHeight={handleMeasureHeight}
                onExpandTouch={() => {
                  if (!isExpanded && hasMultiple) {
                    setIsTouchExpanded(true);
                  }
                }}
                onCollapseTouch={() => {
                  if (isTouchExpanded) {
                    setIsTouchExpanded(false);
                  }
                }}
              />
            );
          })}
        </AnimatePresence>
      </div>

      {/* Collapsed mobile/touch affordance hint when multiple toasts are piled */}
      <AnimatePresence>
        {hasMultiple && !isExpanded && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="flex justify-center mt-2 sm:hidden"
          >
            <button
              type="button"
              onClick={() => setIsTouchExpanded(true)}
              aria-expanded={false}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium bg-white/95 dark:bg-zinc-900/95 text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-zinc-700/90 shadow-md cursor-pointer backdrop-blur-md active:scale-95 transition-transform"
            >
              <span>View all {stackToasts.length} notifications</span>
              <ChevronDown className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile expand/collapse + clear-all controls when the pile is fanned out */}
      <AnimatePresence>
        {hasMultiple && isTouchExpanded && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="flex items-center justify-center gap-2 mt-2 sm:hidden"
          >
            <button
              type="button"
              onClick={() => setIsTouchExpanded(false)}
              aria-expanded={true}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium bg-white/95 dark:bg-zinc-900/95 text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-zinc-700/90 shadow-md cursor-pointer backdrop-blur-md active:scale-95 transition-transform"
            >
              <ChevronDown className="w-3 h-3 rotate-180 text-slate-500 dark:text-zinc-400" />
              <span>Show less</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsTouchExpanded(false);
                if (onDismissAll) {
                  onDismissAll();
                } else {
                  stackToasts.forEach((t) => onDismiss(t.id));
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-md cursor-pointer active:scale-95 transition-transform"
            >
              <span>Clear all</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ToastItemProps {
  toast: AppNotification;
  index: number;
  isDesktop: boolean;
  isFront: boolean;
  isStackExpanded: boolean;
  isGroupPaused: boolean;
  totalCount: number;
  targetY: number;
  targetScale: number;
  targetOpacity: number;
  staggerDelay: number;
  shouldReduceMotion: boolean;
  onDismiss: (id: string) => void;
  onMeasureHeight: (id: string, height: number) => void;
  onExpandTouch: () => void;
  onCollapseTouch: () => void;
}

function ToastItem({
  toast,
  index,
  isDesktop,
  isFront,
  isStackExpanded,
  isGroupPaused,
  totalCount,
  targetY,
  targetScale,
  targetOpacity,
  staggerDelay,
  shouldReduceMotion,
  onDismiss,
  onMeasureHeight,
  onExpandTouch,
  onCollapseTouch,
}: ToastItemProps) {
  const isSuccess = toast.type === "success";
  const isWarning = toast.type === "warning";
  const isError = toast.type === "error";
  const didDragRef = useRef(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const repeatCount = toast.repeatCount ?? 1;
  const durationMs = useMemo(
    () => computeToastDurationMs(toast.title, toast.message, toast.durationMs),
    [toast.title, toast.message, toast.durationMs]
  );

  const remainingRef = useRef<number>(durationMs);
  const startedAtRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastResetTokenRef = useRef<number>(toast.lastUpdatedAt ?? 0);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(1);

  const isPaused = isGroupPaused || isDragging || (!isFront && !isStackExpanded);

  // Measure rendered card height for accurate fan-out offsets (zero overlap/clip)
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const report = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) onMeasureHeight(toast.id, h);
    };
    report();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(report);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [toast.id, toast.title, toast.message, toast.actionLabel, onMeasureHeight]);

  // Reset countdown smoothly when a duplicate toast increments repeatCount
  useEffect(() => {
    const token = toast.lastUpdatedAt ?? 0;
    if (token !== lastResetTokenRef.current) {
      lastResetTokenRef.current = token;
      remainingRef.current = durationMs;
      const id = window.setTimeout(() => setProgress(1), 0);
      return () => window.clearTimeout(id);
    }
  }, [toast.lastUpdatedAt, durationMs]);

  useEffect(() => {
    // Error toasts stay open until explicitly dismissed by the user
    if (isError) return;

    if (isPaused) {
      if (startedAtRef.current > 0) {
        const elapsed = performance.now() - startedAtRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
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
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, remainingRef.current);

    if (!shouldReduceMotion) {
      const tick = () => {
        if (startedAtRef.current <= 0) return;
        const elapsed = performance.now() - startedAtRef.current;
        const left = Math.max(0, remainingRef.current - elapsed);
        setProgress(left / durationMs);
        if (left > 0) {
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => {
      window.clearTimeout(timer);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (startedAtRef.current > 0) {
        const elapsed = performance.now() - startedAtRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
        startedAtRef.current = 0;
      }
    };
  }, [isError, isPaused, toast.id, toast.lastUpdatedAt, onDismiss, durationMs, shouldReduceMotion]);

  return (
    <motion.div
      ref={rootRef}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      initial={
        shouldReduceMotion
          ? { opacity: 0, y: 0, scale: 1 }
          : { opacity: 0, y: isDesktop ? 22 : -18, scale: 0.97 }
      }
      animate={{
        opacity: targetOpacity,
        y: targetY,
        scale: targetScale,
      }}
      exit={
        shouldReduceMotion
          ? { opacity: 0, transition: { duration: 0.14 } }
          : {
              opacity: 0,
              y: isDesktop ? targetY + 12 : targetY - 12,
              scale: Math.max(0.88, targetScale - 0.04),
              transition: { duration: 0.18, ease: [0.32, 0, 0.67, 0] },
            }
      }
      transition={
        shouldReduceMotion
          ? { duration: 0.14 }
          : {
              type: "spring",
              stiffness: 380,
              damping: 32,
              mass: 0.85,
              delay: staggerDelay,
            }
      }
      style={{
        zIndex: MAX_VISIBLE_TOASTS - index,
        transformOrigin: isDesktop ? "bottom center" : "top center",
        touchAction: isDesktop ? "pan-y" : "none",
      }}
      drag={isFront || isStackExpanded ? true : false}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={{
        left: isDesktop ? 0.55 : 0.4,
        right: 0.45,
        // While expanded on mobile, keep upward drag gently dampened so the swiped card
        // does not detach ahead of the bottom-to-top collapse wave.
        top: isDesktop ? 0.05 : isStackExpanded ? 0.14 : 0.55,
        bottom: !isDesktop && totalCount > 1 && !isStackExpanded ? 0.55 : 0.06,
      }}
      onDragStart={() => {
        didDragRef.current = true;
        setIsDragging(true);
      }}
      onDragEnd={(_, info) => {
        setIsDragging(false);
        const swipedHorizontally =
          Math.abs(info.offset.x) > 80 || Math.abs(info.velocity.x) > 460;
        const swipedDownOnMobile =
          !isDesktop && (info.offset.y > 28 || info.velocity.y > 260);
        const swipedUpOnMobile =
          !isDesktop && (info.offset.y < -28 || info.velocity.y < -260);

        if (swipedHorizontally) {
          onDismiss(toast.id);
        } else if (swipedDownOnMobile && totalCount > 1 && !isStackExpanded) {
          onExpandTouch();
        } else if (swipedUpOnMobile) {
          if (isStackExpanded && totalCount > 1) {
            onCollapseTouch();
          } else {
            onDismiss(toast.id);
          }
        }

        window.setTimeout(() => {
          didDragRef.current = false;
        }, 120);
      }}
      onClick={() => {
        if (didDragRef.current) return;
        if (!isStackExpanded && totalCount > 1 && isFront) {
          // On mobile/narrow viewports or coarse-pointer devices, tapping the front card fans out the pile
          const isCoarse =
            typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
          if (!isDesktop || isCoarse) {
            onExpandTouch();
          }
        }
      }}
      className={cn(
        "absolute inset-x-0 top-0 sm:top-auto sm:bottom-0 overflow-hidden rounded-xl sm:rounded-2xl px-3 py-2.5 sm:p-4 border transition-colors",
        "backdrop-blur-xl backdrop-saturate-150 transform-gpu select-none",
        "bg-white/95 text-slate-900 shadow-[0_12px_36px_rgba(0,0,0,0.12),0_2px_8px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.9)]",
        "dark:bg-zinc-900/95 dark:text-zinc-100 dark:shadow-[0_16px_40px_rgba(0,0,0,0.5),0_4px_12px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.12)]",
        isError
          ? "border-rose-300 dark:border-rose-500/45"
          : "border-slate-200/80 dark:border-white/10",
        !isStackExpanded && index >= COLLAPSED_DECK_DEPTH && "pointer-events-none",
        !isStackExpanded && !isFront && "pointer-events-none"
      )}
    >
      {/* Specular top-edge glass shine */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 dark:via-white/15 to-transparent pointer-events-none" />

      <div className="flex items-start gap-3">
        {/* Icon Capsule */}
        <div
          className={cn(
            "w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 border mt-0.5 transition-colors",
            isSuccess && "bg-emerald-500/15 border-emerald-500/25 text-emerald-600 dark:text-emerald-400",
            isWarning && "bg-amber-500/15 border-amber-500/25 text-amber-600 dark:text-amber-400",
            isError && "bg-rose-500/15 border-rose-500/25 text-rose-600 dark:text-rose-400",
            !isSuccess && !isWarning && !isError && "bg-sky-500/15 border-sky-500/25 text-sky-600 dark:text-sky-400"
          )}
        >
          {isSuccess && <CheckCircle2 className="w-4 h-4" />}
          {isWarning && <AlertTriangle className="w-4 h-4" />}
          {isError && <AlertCircle className="w-4 h-4" />}
          {!isSuccess && !isWarning && !isError && <Info className="w-4 h-4" />}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 pr-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h4 className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-zinc-100 tracking-tight leading-snug truncate">
                {toast.title}
              </h4>
              {repeatCount > 1 && (
                <motion.span
                  key={repeatCount}
                  initial={shouldReduceMotion ? false : { scale: 0.75, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 24 }}
                  className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[10px] font-mono font-bold tabular-nums leading-none shrink-0"
                  title={`Repeated ${repeatCount} times`}
                >
                  x{repeatCount}
                </motion.span>
              )}
            </div>
            {!isError && !isGroupPaused && !isStackExpanded && isFront && totalCount > 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onExpandTouch();
                }}
                aria-label={`Show ${totalCount - 1} more notifications`}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-slate-200/80 dark:border-zinc-700 text-[10px] font-mono font-semibold tabular-nums text-slate-700 dark:text-zinc-200 shrink-0 cursor-pointer transition-colors"
              >
                <span>+{totalCount - 1}</span>
                <ChevronDown className={cn("w-2.5 h-2.5", isDesktop && "rotate-180")} />
              </button>
            ) : (
              <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-zinc-500 shrink-0">
                {isError
                  ? "Action needed"
                  : isGroupPaused
                  ? "Paused"
                  : toast.timestamp}
              </span>
            )}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-zinc-300 mt-0.5 leading-relaxed break-words font-sans">
            {toast.message}
          </p>

          {/* Action Button if provided */}
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toast.onAction?.();
                onDismiss(toast.id);
              }}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 text-slate-900 dark:text-white cursor-pointer transition-colors border border-black/10 dark:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-zinc-500"
            >
              <span>{toast.actionLabel}</span>
            </button>
          )}
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss(toast.id);
          }}
          aria-label="Dismiss notification"
          title="Dismiss notification"
          className="text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200 p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-zinc-500"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Subtle phone-style pull-down grabber bar when notifications are stacked on mobile */}
      {!isStackExpanded && isFront && totalCount > 1 && (
        <div
          aria-hidden="true"
          className="sm:hidden flex justify-center pt-1.5 -mb-0.5 pointer-events-none"
        >
          <span className="w-8 h-1 rounded-full bg-slate-300/80 dark:bg-zinc-600/80" />
        </div>
      )}

      {/* Auto-dismiss countdown progress track (omitted for sticky error toasts) */}
      {!isError && !shouldReduceMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[2px] bg-slate-200/50 dark:bg-white/5 overflow-hidden"
        >
          <motion.div
            animate={{ scaleX: progress }}
            transition={{ duration: 0.05, ease: "linear" }}
            className={cn(
              "h-full w-full origin-left",
              isSuccess && "bg-emerald-500/70 dark:bg-emerald-400/70",
              isWarning && "bg-amber-500/70 dark:bg-amber-400/70",
              !isSuccess && !isWarning && "bg-sky-500/70 dark:bg-sky-400/70"
            )}
          />
        </div>
      )}
    </motion.div>
  );
}
