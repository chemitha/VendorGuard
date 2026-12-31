"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
} from "motion/react";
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
const PEEK_SCALE_STEP = 0.048;

// Progressive spring friction per stack depth so every card reacts simultaneously
// under your finger while deeper cards trail smoothly with softer inertia.
const DEPTH_SPRINGS = [
  { stiffness: 520, damping: 38, mass: 0.65 },
  { stiffness: 450, damping: 35, mass: 0.76 },
  { stiffness: 365, damping: 32, mass: 0.88 },
  { stiffness: 295, damping: 29, mass: 1.02 },
  { stiffness: 235, damping: 27, mass: 1.16 },
] as const;

function rubberBand(distance: number, maxStretch = 52): number {
  if (distance === 0) return 0;
  const abs = Math.abs(distance);
  return Math.sign(distance) * Math.min(maxStretch, Math.pow(abs, 0.74) * 4.4);
}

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
  return Math.min(
    MAX_TOAST_DURATION_MS,
    Math.max(MIN_TOAST_DURATION_MS, DEFAULT_TOAST_DURATION_MS + extraChars * 55)
  );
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

interface VerticalDragState {
  startSpread: number;
  spanPx: number;
  hasMoved: boolean;
}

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
  const [isGestureActive, setIsGestureActive] = useState(false);
  const [scrimCooldown, setScrimCooldown] = useState(false);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const shouldReduceMotion = useReducedMotion();

  const hasMultiple = stackToasts.length > 1;
  const isExpanded = isHovered || isFocusWithin || (isTouchExpanded && hasMultiple);
  const isGroupPaused = isHovered || isFocusWithin || isTouchExpanded || isGestureActive;
  const isScrimInteractive = isExpanded || scrimCooldown;

  // Single continuous MotionValue driving every card + container height + action pills in lockstep.
  // 0 = collapsed stacked deck, 1 = expanded queue.
  const spread = useMotionValue(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrimTimerRef = useRef<number | null>(null);
  const activeSpreadAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const lastDrivenTargetRef = useRef<number>(0);
  const dragStateRef = useRef<VerticalDragState | null>(null);

  // Sync MotionValue for container height interpolation without stale array useTransform subscriptions
  const collapsedHeightRef = useRef(0);
  const expandedHeightRef = useRef(0);
  const activeHeightAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const containerHeightMv = useMotionValue(0);
  const spanMv = useMotionValue(160);

  // Collapse touch expansion once stack drops back to 0 or 1
  useEffect(() => {
    if (stackToasts.length <= 1 && isTouchExpanded) {
      const id = window.setTimeout(() => setIsTouchExpanded(false), 0);
      return () => window.clearTimeout(id);
    }
  }, [stackToasts.length, isTouchExpanded]);

  const handleMeasureHeight = useCallback((id: string, height: number) => {
    setHeights((prev) => {
      if (prev[id] && Math.abs(prev[id] - height) < 1) return prev;
      return { ...prev, [id]: height };
    });
  }, []);

  // Precompute vertical offsets (latest ALWAYS stays anchored at y=0 so cards never cross over):
  // - Desktop: latest at bottom (y=0), older cards fan upward.
  // - Mobile: latest at top (y=0), older cards unfold straight downward.
  const offsets = useMemo(() => {
    const map: Record<string, number> = {};
    let running = 0;
    for (let i = 0; i < stackToasts.length; i++) {
      const t = stackToasts[i];
      map[t.id] = running;
      running += (heights[t.id] ?? 76) + STACK_GAP_PX;
    }
    return {
      map,
      totalHeight: Math.max(0, running - STACK_GAP_PX),
    };
  }, [stackToasts, heights]);

  const frontHeight = stackToasts[0] ? heights[stackToasts[0].id] ?? 76 : 0;
  const peekDepth = Math.min(Math.max(0, stackToasts.length - 1), COLLAPSED_DECK_DEPTH - 1);
  const collapsedHeight = stackToasts.length > 0 ? frontHeight + peekDepth * PEEK_OFFSET_PX : 0;
  const expandedHeight = stackToasts.length > 0 ? Math.max(frontHeight, offsets.totalHeight) : 0;
  const gestureSpanPx = Math.max(120, Math.min(280, Math.max(0, expandedHeight - collapsedHeight) || 140));

  const computeContainerHeight = useCallback(
    (s: number, collapsed: number, expanded: number) => {
      if (expanded <= 0) return 0;
      if (s <= 0) {
        return Math.max(0, collapsed + rubberBand(s * 90, 26) * 0.45);
      }
      if (s >= 1) {
        return expanded + rubberBand((s - 1) * 90, 34) * 0.55;
      }
      return collapsed + (expanded - collapsed) * s;
    },
    []
  );

  // Keep container height (and mobile Show less / Clear all buttons) synchronized with spread & stack size changes
  useEffect(() => {
    return spread.on("change", (s) => {
      activeHeightAnimRef.current?.stop();
      activeHeightAnimRef.current = null;
      containerHeightMv.set(
        computeContainerHeight(s, collapsedHeightRef.current, expandedHeightRef.current)
      );
    });
  }, [spread, containerHeightMv, computeContainerHeight]);

  useLayoutEffect(() => {
    collapsedHeightRef.current = collapsedHeight;
    expandedHeightRef.current = expandedHeight;
    spanMv.set(gestureSpanPx);

    const target = computeContainerHeight(spread.get(), collapsedHeight, expandedHeight);
    activeHeightAnimRef.current?.stop();
    activeHeightAnimRef.current = null;

    if (
      expandedHeight <= 0 ||
      containerHeightMv.get() === 0 ||
      shouldReduceMotion ||
      dragStateRef.current ||
      activeSpreadAnimRef.current
    ) {
      containerHeightMv.set(target);
      return;
    }

    if (Math.abs(containerHeightMv.get() - target) < 0.5) {
      containerHeightMv.set(target);
      return;
    }

    activeHeightAnimRef.current = animate(containerHeightMv, target, {
      type: "spring",
      stiffness: 390,
      damping: 36,
      mass: 0.85,
      onComplete: () => {
        activeHeightAnimRef.current = null;
      },
    });
  }, [
    collapsedHeight,
    expandedHeight,
    gestureSpanPx,
    spanMv,
    spread,
    containerHeightMv,
    computeContainerHeight,
    shouldReduceMotion,
  ]);

  // Cross-fade collapsed/expanded mobile controls & backdrop dim on the exact same continuous spread curve
  const collapsedPillOpacity = useTransform(spread, [0, 0.35], [1, 0]);
  const collapsedPillY = useTransform(spread, [0, 0.35], [0, -6]);
  const expandedPillOpacity = useTransform(spread, [0.45, 1], [0, 1]);
  const expandedPillY = useTransform(spread, [0.45, 1], [-6, 0]);
  const scrimOpacity = useTransform(spread, [0, 1], [0, 1]);

  const animateSpreadTo = useCallback(
    (target: 0 | 1, velocityNormalized = 0) => {
      activeSpreadAnimRef.current?.stop();
      lastDrivenTargetRef.current = target;
      if (shouldReduceMotion) {
        spread.jump(target);
        activeSpreadAnimRef.current = null;
        return;
      }
      activeSpreadAnimRef.current = animate(spread, target, {
        type: "spring",
        stiffness: target === 1 ? 370 : 410,
        damping: target === 1 ? 34 : 38,
        mass: 0.88,
        velocity: velocityNormalized,
        onComplete: () => {
          activeSpreadAnimRef.current = null;
        },
      });
    },
    [spread, shouldReduceMotion]
  );

  // Drive spread when expanded changes programmatically (hover, focus, tap, button, or stack shrinking)
  useEffect(() => {
    const next = isExpanded ? 1 : 0;
    if (dragStateRef.current) return;
    if (lastDrivenTargetRef.current === next) return;
    animateSpreadTo(next, 0);
  }, [isExpanded, animateSpreadTo]);

  useEffect(() => {
    return () => {
      activeSpreadAnimRef.current?.stop();
      activeHeightAnimRef.current?.stop();
      if (scrimTimerRef.current !== null) {
        window.clearTimeout(scrimTimerRef.current);
      }
    };
  }, []);

  // Continuous vertical scrubbing handlers shared by every mobile card in the queue
  const handleVerticalDragStart = useCallback(() => {
    activeSpreadAnimRef.current?.stop();
    activeSpreadAnimRef.current = null;
    dragStateRef.current = {
      startSpread: Math.max(0, Math.min(1, spread.get())),
      spanPx: spanMv.get(),
      hasMoved: true,
    };
    setIsGestureActive(true);
  }, [spread, spanMv]);

  const handleVerticalDragMove = useCallback(
    (dy: number) => {
      const state = dragStateRef.current;
      if (!state) return;
      const raw = state.startSpread + dy / state.spanPx;
      // Allow slight negative/positive overscroll for tactile rubber-band feel
      if (raw < 0) {
        if (!hasMultiple) {
          spread.set(raw);
        } else {
          spread.set(Math.max(-0.65, raw));
        }
      } else if (raw > 1) {
        spread.set(Math.min(1.55, raw));
      } else {
        spread.set(raw);
      }
    },
    [spread, hasMultiple]
  );

  const startScrimCooldown = useCallback(() => {
    setScrimCooldown(true);
    if (scrimTimerRef.current !== null) {
      window.clearTimeout(scrimTimerRef.current);
    }
    scrimTimerRef.current = window.setTimeout(() => {
      scrimTimerRef.current = null;
      setScrimCooldown(false);
    }, 340);
  }, []);

  const handleVerticalDragEnd = useCallback(
    (dy: number, vy: number, cardId: string, cardIndex: number) => {
      const state = dragStateRef.current;
      dragStateRef.current = null;
      setIsGestureActive(false);

      if (!state) return;
      const current = spread.get();
      const velNormalized = vy / state.spanPx;

      // Single card or swiping up cleanly from collapsed front card dismisses the front toast
      if (
        state.startSpread < 0.15 &&
        cardIndex === 0 &&
        (dy < -36 || vy < -320)
      ) {
        onDismiss(cardId);
        animateSpreadTo(0, 0);
        setIsTouchExpanded(false);
        return;
      }

      if (!hasMultiple) {
        animateSpreadTo(0, velNormalized);
        return;
      }

      // Apple-style velocity projection decides open vs closed smoothly
      const projected = current + velNormalized * 0.16;
      const target: 0 | 1 =
        state.startSpread >= 0.5
          ? projected < 0.58
            ? 0
            : 1
          : projected > 0.36
          ? 1
          : 0;

      if (target === 0) {
        if (state.startSpread >= 0.5) {
          startScrimCooldown();
        }
        if (
          typeof document !== "undefined" &&
          document.activeElement instanceof HTMLElement &&
          containerRef.current?.contains(document.activeElement)
        ) {
          document.activeElement.blur();
        }
        setIsFocusWithin(false);
      }

      animateSpreadTo(target, velNormalized);
      setIsTouchExpanded(target === 1);
    },
    [spread, hasMultiple, animateSpreadTo, onDismiss, startScrimCooldown]
  );

  const handleExpandTouch = useCallback(() => {
    if (!hasMultiple) return;
    animateSpreadTo(1, 0);
    setIsTouchExpanded(true);
  }, [hasMultiple, animateSpreadTo]);

  const handleCollapseTouch = useCallback(() => {
    if (isExpanded || isTouchExpanded) {
      startScrimCooldown();
    }
    if (
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement &&
      containerRef.current?.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
    setIsFocusWithin(false);
    setIsHovered(false);
    animateSpreadTo(0, 0);
    setIsTouchExpanded(false);
  }, [animateSpreadTo, isExpanded, isTouchExpanded, startScrimCooldown]);

  const handleScrimPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (isExpanded || isTouchExpanded) {
        handleCollapseTouch();
      }
    },
    [handleCollapseTouch, isExpanded, isTouchExpanded]
  );

  const handleScrimBlock = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (isExpanded || isTouchExpanded) {
        handleCollapseTouch();
      }
    },
    [handleCollapseTouch, isExpanded, isTouchExpanded]
  );

  const handleScrimTouchBlock = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      e.stopPropagation();
    },
    []
  );

  const handleContainerEmptyPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isDesktop || !isExpanded) return;
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      e.stopPropagation();
      handleCollapseTouch();
    },
    [isDesktop, isExpanded, handleCollapseTouch]
  );

  const handleClearAll = useCallback(() => {
    startScrimCooldown();
    setIsFocusWithin(false);
    animateSpreadTo(0, 0);
    setIsTouchExpanded(false);
    if (onDismissAll) {
      onDismissAll();
    } else {
      stackToasts.forEach((t) => onDismiss(t.id));
    }
  }, [animateSpreadTo, onDismissAll, onDismiss, stackToasts, startScrimCooldown]);

  return (
    <>
      {/* Subtle mobile backdrop dim synced live to drag spread; blocks all taps/clicks to content underneath */}
      {hasMultiple && (
        <motion.div
          aria-hidden="true"
          onPointerDown={handleScrimPointerDown}
          onMouseDown={handleScrimBlock}
          onTouchStart={handleScrimTouchBlock}
          onTouchEnd={handleScrimTouchBlock}
          onClick={handleScrimBlock}
          style={{ opacity: scrimOpacity }}
          className={cn(
            "fixed inset-0 z-[69] bg-slate-950/20 dark:bg-black/45 backdrop-blur-[2px] sm:hidden touch-none select-none",
            isScrimInteractive ? "pointer-events-auto" : "pointer-events-none"
          )}
        />
      )}
      <div
        ref={containerRef}
        aria-live="polite"
        aria-label="Notifications"
        onPointerDown={handleContainerEmptyPointerDown}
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
      <motion.div
        className="relative w-full"
        style={{ height: containerHeightMv }}
        onPointerDown={handleContainerEmptyPointerDown}
      >
        <AnimatePresence initial={false}>
          {stackToasts.map((toast, index) => (
            <ToastItem
              key={toast.id}
              toast={toast}
              index={index}
              spread={spread}
              spanMv={spanMv}
              expandedOffset={offsets.map[toast.id] ?? 0}
              isDesktop={isDesktop}
              isFront={index === 0}
              isStackExpanded={isExpanded}
              isGroupPaused={isGroupPaused}
              totalCount={stackToasts.length}
              shouldReduceMotion={Boolean(shouldReduceMotion)}
              onDismiss={onDismiss}
              onMeasureHeight={handleMeasureHeight}
              onVerticalDragStart={handleVerticalDragStart}
              onVerticalDragMove={handleVerticalDragMove}
              onVerticalDragEnd={handleVerticalDragEnd}
              onExpandTouch={handleExpandTouch}
            />
          ))}
        </AnimatePresence>
      </motion.div>

      {/* Mobile controls locked to the exact same continuous spread MotionValue */}
      {hasMultiple && (
        <div
          className="relative h-8 mt-2 sm:hidden"
          onPointerDown={handleContainerEmptyPointerDown}
        >
          <motion.div
            style={{ opacity: collapsedPillOpacity, y: collapsedPillY }}
            onPointerDown={handleContainerEmptyPointerDown}
            className={cn(
              "absolute inset-0 flex items-center justify-center",
              isExpanded ? "pointer-events-none" : "pointer-events-auto"
            )}
          >
            <button
              type="button"
              onClick={handleExpandTouch}
              aria-expanded={false}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium bg-white/80 dark:bg-zinc-900/80 text-slate-700 dark:text-zinc-200 border border-slate-900/10 dark:border-white/15 shadow-md cursor-pointer backdrop-blur-xl backdrop-saturate-150 active:scale-95 transition-transform"
            >
              <span>View all {stackToasts.length} notifications</span>
              <ChevronDown className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
            </button>
          </motion.div>

          <motion.div
            style={{ opacity: expandedPillOpacity, y: expandedPillY }}
            onPointerDown={handleContainerEmptyPointerDown}
            className={cn(
              "absolute inset-0 flex items-center justify-center gap-2",
              isExpanded ? "pointer-events-auto" : "pointer-events-none"
            )}
          >
            <button
              type="button"
              onClick={handleCollapseTouch}
              aria-expanded={true}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium bg-white/80 dark:bg-zinc-900/80 text-slate-700 dark:text-zinc-200 border border-slate-900/10 dark:border-white/15 shadow-md cursor-pointer backdrop-blur-xl backdrop-saturate-150 active:scale-95 transition-transform"
            >
              <ChevronDown className="w-3 h-3 rotate-180 text-slate-500 dark:text-zinc-400" />
              <span>Show less</span>
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-md cursor-pointer active:scale-95 transition-transform"
            >
              <span>Clear all</span>
            </button>
          </motion.div>
        </div>
      )}
    </div>
    </>
  );
}

interface ToastItemProps {
  toast: AppNotification;
  index: number;
  spread: MotionValue<number>;
  spanMv: MotionValue<number>;
  expandedOffset: number;
  isDesktop: boolean;
  isFront: boolean;
  isStackExpanded: boolean;
  isGroupPaused: boolean;
  totalCount: number;
  shouldReduceMotion: boolean;
  onDismiss: (id: string) => void;
  onMeasureHeight: (id: string, height: number) => void;
  onVerticalDragStart: () => void;
  onVerticalDragMove: (dy: number) => void;
  onVerticalDragEnd: (dy: number, vy: number, cardId: string, cardIndex: number) => void;
  onExpandTouch: () => void;
}

function ToastItem({
  toast,
  index,
  spread,
  spanMv,
  expandedOffset,
  isDesktop,
  isFront,
  isStackExpanded,
  isGroupPaused,
  totalCount,
  shouldReduceMotion,
  onDismiss,
  onMeasureHeight,
  onVerticalDragStart,
  onVerticalDragMove,
  onVerticalDragEnd,
  onExpandTouch,
}: ToastItemProps) {
  const isSuccess = toast.type === "success";
  const isWarning = toast.type === "warning";
  const isError = toast.type === "error";

  const rootRef = useRef<HTMLDivElement | null>(null);
  const repeatCount = toast.repeatCount ?? 1;
  const durationMs = useMemo(
    () => computeToastDurationMs(toast.title, toast.message, toast.durationMs),
    [toast.title, toast.message, toast.durationMs]
  );

  // Per-card progress/dismiss timer kept purely in refs (zero per-frame React re-renders)
  const remainingRef = useRef<number>(durationMs);
  const startedAtRef = useRef<number>(0);
  const lastResetTokenRef = useRef<number>(toast.lastUpdatedAt ?? 0);
  const isDismissingOutRef = useRef(false);
  const [isDraggingCard, setIsDraggingCard] = useState(false);

  const isPaused = isGroupPaused || isDraggingCard || (!isFront && !isStackExpanded);

  // Each depth listens to the SAME live `spread` value with progressively softer spring physics.
  // Result: every card moves simultaneously on frame 1 with distinct friction.
  const springConfig = DEPTH_SPRINGS[Math.min(index, DEPTH_SPRINGS.length - 1)];
  const springSpread = useSpring(spread, springConfig);
  const localSpread = shouldReduceMotion || index === 0 ? spread : springSpread;

  // Explicit MotionValues driven BOTH by live `spread` scrubbing and by index/offset promotions
  // (avoids stale useTransform array subscriptions when cards shift from index 2 -> 1 -> 0).
  const initialDir = isDesktop ? -1 : 1;
  const queueY = useMotionValue(
    Math.min(index, COLLAPSED_DECK_DEPTH - 1) * PEEK_OFFSET_PX * initialDir
  );
  const queueScale = useMotionValue(
    Math.max(0.84, 1 - Math.min(index, COLLAPSED_DECK_DEPTH) * PEEK_SCALE_STEP)
  );
  const queueOpacity = useMotionValue(
    index >= COLLAPSED_DECK_DEPTH ? 0 : Math.max(0.56, 1 - index * 0.16)
  );

  const promoAnimsRef = useRef<AnimationPlaybackControls[]>([]);

  useEffect(() => {
    const dir = isDesktop ? -1 : 1;

    const computePose = (s: number) => {
      const span = spanMv.get();
      const clamped = Math.max(0, Math.min(1, s));

      const collapsedY = Math.min(index, COLLAPSED_DECK_DEPTH - 1) * PEEK_OFFSET_PX * dir;
      const targetExpandedY = expandedOffset * dir;
      let y = collapsedY + (targetExpandedY - collapsedY) * clamped;

      // Rubber-band tug when over-pulling upward on collapsed stack
      if (s < 0) {
        const pull = rubberBand(s * span * 0.9, 54);
        const weight = index === 0 ? 1 : Math.max(0.18, 0.58 / (index + 0.5));
        y += pull * weight;
      } else if (s > 1) {
        // Subtle accordion stretch when over-pulling downward past fully expanded
        const stretch = rubberBand((s - 1) * span * 0.65, 44);
        const weight = index === 0 ? 0.08 : 0.14 + index * 0.16;
        y += stretch * weight * dir;
      }

      const collapsedScale = Math.max(
        0.84,
        1 - Math.min(index, COLLAPSED_DECK_DEPTH) * PEEK_SCALE_STEP
      );
      const scale = collapsedScale + (1 - collapsedScale) * clamped;

      const collapsedOpacity =
        index >= COLLAPSED_DECK_DEPTH ? 0 : Math.max(0.56, 1 - index * 0.16);
      const opacity =
        index >= COLLAPSED_DECK_DEPTH
          ? Math.max(0, Math.min(1, (clamped - 0.12) / 0.55))
          : collapsedOpacity + (1 - collapsedOpacity) * clamped;

      return { y, scale, opacity };
    };

    const stopPromos = () => {
      if (promoAnimsRef.current.length > 0) {
        promoAnimsRef.current.forEach((a) => a.stop());
        promoAnimsRef.current = [];
      }
    };

    const applyImmediate = (s: number) => {
      stopPromos();
      const p = computePose(s);
      queueY.set(p.y);
      queueScale.set(p.scale);
      queueOpacity.set(p.opacity);
    };

    // Smoothly spring to the new slot whenever index/offset changes (e.g. card ahead dismissed)
    stopPromos();
    const target = computePose(localSpread.get());
    if (shouldReduceMotion) {
      queueY.jump(target.y);
      queueScale.jump(target.scale);
      queueOpacity.jump(target.opacity);
    } else {
      const spring = { type: "spring" as const, stiffness: 420, damping: 36, mass: 0.85 };
      const anims: AnimationPlaybackControls[] = [];
      if (Math.abs(queueY.get() - target.y) > 0.25) {
        anims.push(animate(queueY, target.y, spring));
      } else {
        queueY.set(target.y);
      }
      if (Math.abs(queueScale.get() - target.scale) > 0.002) {
        anims.push(animate(queueScale, target.scale, spring));
      } else {
        queueScale.set(target.scale);
      }
      if (Math.abs(queueOpacity.get() - target.opacity) > 0.005) {
        anims.push(animate(queueOpacity, target.opacity, spring));
      } else {
        queueOpacity.set(target.opacity);
      }
      promoAnimsRef.current = anims;
    }

    const unsubscribe = localSpread.on("change", applyImmediate);
    return () => {
      unsubscribe();
      stopPromos();
    };
  }, [
    localSpread,
    index,
    expandedOffset,
    isDesktop,
    spanMv,
    shouldReduceMotion,
    queueY,
    queueScale,
    queueOpacity,
  ]);

  // Independent horizontal swipe-to-dismiss MotionValues
  const cardX = useMotionValue(0);
  const cardRotate = useTransform(cardX, [-260, 0, 260], [-3.2, 0, 3.2]);
  const cardDragOpacity = useTransform(cardX, (x) => {
    const abs = Math.abs(x);
    return Math.max(0, 1 - abs / 320);
  });

  // Pointer gesture tracking (direction lock + smoothed velocity)
  const pointerRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastT: number;
    vx: number;
    vy: number;
    axis: "pending" | "x" | "y";
    didDrag: boolean;
  } | null>(null);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isDismissingOutRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // Only allow dragging front card when collapsed, or any card when expanded
      if (!isFront && !isStackExpanded) return;
      // Keep buttons/links clickable without starting a gesture drag
      if ((e.target as HTMLElement).closest("button, a, input, textarea, select")) {
        return;
      }

      const now = performance.now();
      pointerRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: now,
        vx: 0,
        vy: 0,
        axis: "pending",
        didDrag: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [isFront, isStackExpanded]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const p = pointerRef.current;
      if (!p || p.pointerId !== e.pointerId) return;

      const now = performance.now();
      const dt = Math.max(4, now - p.lastT);
      const instVx = ((e.clientX - p.lastX) / dt) * 1000;
      const instVy = ((e.clientY - p.lastY) / dt) * 1000;
      // Exponential moving average for smooth, twitch-free release velocity
      p.vx = p.vx * 0.45 + instVx * 0.55;
      p.vy = p.vy * 0.45 + instVy * 0.55;
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      p.lastT = now;

      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;

      if (p.axis === "pending") {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.1) {
          p.axis = "x";
          p.didDrag = true;
          setIsDraggingCard(true);
        } else if (!isDesktop) {
          p.axis = "y";
          p.didDrag = true;
          setIsDraggingCard(true);
          onVerticalDragStart();
        } else {
          // On desktop, vertical scroll passes through normally
          pointerRef.current = null;
          return;
        }
      }

      if (p.axis === "x") {
        cardX.set(dx);
      } else if (p.axis === "y") {
        onVerticalDragMove(dy);
      }
    },
    [isDesktop, cardX, onVerticalDragStart, onVerticalDragMove]
  );

  const finishPointer = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
      const p = pointerRef.current;
      if (!p || p.pointerId !== e.pointerId) return;
      pointerRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;
      const { vx, vy, axis, didDrag } = p;

      setIsDraggingCard(false);

      if (axis === "x") {
        const shouldDismiss =
          !cancelled && (Math.abs(dx) > 78 || Math.abs(vx) > 420);
        if (shouldDismiss) {
          isDismissingOutRef.current = true;
          const dir = dx !== 0 ? Math.sign(dx) : Math.sign(vx) || 1;
          const offscreen =
            typeof window !== "undefined" ? Math.min(460, window.innerWidth * 0.96) : 380;
          if (shouldReduceMotion) {
            onDismiss(toast.id);
          } else {
            const controls = animate(cardX, dir * offscreen, {
              type: "tween",
              duration: 0.18,
              ease: [0.32, 0, 0.67, 0],
            });
            void controls.then(() => onDismiss(toast.id));
          }
        } else {
          animate(cardX, 0, {
            type: "spring",
            stiffness: 480,
            damping: 36,
            velocity: vx,
          });
        }
        return;
      }

      if (axis === "y") {
        onVerticalDragEnd(cancelled ? 0 : dy, cancelled ? 0 : vy, toast.id, index);
        return;
      }

      // Clean tap (no drag): expand stacked deck on mobile / coarse-pointer devices
      if (!cancelled && !didDrag && !isStackExpanded && totalCount > 1 && isFront) {
        const isCoarse =
          typeof window !== "undefined" &&
          window.matchMedia("(pointer: coarse)").matches;
        if (!isDesktop || isCoarse) {
          onExpandTouch();
        }
      }
    },
    [
      cardX,
      index,
      isDesktop,
      isFront,
      isStackExpanded,
      onDismiss,
      onExpandTouch,
      onVerticalDragEnd,
      shouldReduceMotion,
      toast.id,
      totalCount,
    ]
  );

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

  // Reset remaining countdown when a duplicate toast increments repeatCount
  useEffect(() => {
    const token = toast.lastUpdatedAt ?? 0;
    if (token !== lastResetTokenRef.current) {
      lastResetTokenRef.current = token;
      remainingRef.current = durationMs;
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

    return () => {
      window.clearTimeout(timer);
      if (startedAtRef.current > 0) {
        const elapsed = performance.now() - startedAtRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
        startedAtRef.current = 0;
      }
    };
  }, [isError, isPaused, toast.id, toast.lastUpdatedAt, onDismiss, durationMs]);

  return (
    <motion.div
      ref={rootRef}
      style={{
        y: queueY,
        scale: queueScale,
        opacity: queueOpacity,
        zIndex: MAX_VISIBLE_TOASTS - index,
        transformOrigin: isDesktop ? "bottom center" : "top center",
      }}
      exit={
        shouldReduceMotion
          ? { opacity: 0, transition: { duration: 0.12 } }
          : { opacity: 0, transition: { duration: 0.18, ease: [0.32, 0, 0.67, 0] } }
      }
      className={cn(
        "absolute inset-x-0 top-0 sm:top-auto sm:bottom-0 will-change-transform",
        !isStackExpanded && !isFront && "pointer-events-none"
      )}
    >
      <motion.div
        role={isError ? "alert" : "status"}
        aria-live={isError ? "assertive" : "polite"}
        initial={
          shouldReduceMotion
            ? { opacity: 0, y: 0, scale: 1 }
            : { opacity: 0, y: isDesktop ? 22 : -18, scale: 0.96 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={
          shouldReduceMotion
            ? { duration: 0.12 }
            : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }
        }
        style={{
          x: cardX,
          rotate: shouldReduceMotion ? 0 : cardRotate,
          opacity: cardDragOpacity,
          touchAction: isDesktop ? "pan-y" : "none",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        className={cn(
          "relative overflow-hidden rounded-2xl px-3.5 py-2.5 sm:p-4 border select-none will-change-transform",
          "backdrop-blur-2xl backdrop-saturate-150",
          "bg-white/80 text-slate-900 shadow-[0_14px_40px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.85)]",
          "dark:bg-zinc-900/80 dark:text-zinc-100 dark:shadow-[0_18px_48px_rgba(0,0,0,0.55),0_4px_12px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.14)]",
          isError
            ? "border-rose-400/70 dark:border-rose-500/50"
            : "border-slate-900/10 dark:border-white/15"
        )}
      >
        {/* Specular top-edge glass highlight */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 dark:via-white/25 to-transparent pointer-events-none" />

        <div className="flex items-start gap-3">
          {/* Icon Capsule */}
          <div
            className={cn(
              "w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 border mt-0.5",
              isSuccess &&
                "bg-emerald-500/15 border-emerald-500/25 text-emerald-600 dark:text-emerald-400",
              isWarning &&
                "bg-amber-500/15 border-amber-500/25 text-amber-600 dark:text-amber-400",
              isError &&
                "bg-rose-500/15 border-rose-500/25 text-rose-600 dark:text-rose-400",
              !isSuccess &&
                !isWarning &&
                !isError &&
                "bg-sky-500/15 border-sky-500/25 text-sky-600 dark:text-sky-400"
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
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/15 border border-slate-900/10 dark:border-white/15 text-[10px] font-mono font-semibold tabular-nums text-slate-700 dark:text-zinc-200 shrink-0 cursor-pointer transition-colors"
                >
                  <span>+{totalCount - 1}</span>
                  <ChevronDown className={cn("w-2.5 h-2.5", isDesktop && "rotate-180")} />
                </button>
              ) : (
                <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 shrink-0">
                  {isError
                    ? "Action needed"
                    : isGroupPaused
                    ? "Paused"
                    : toast.timestamp}
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-700 dark:text-zinc-300 mt-0.5 leading-relaxed break-words font-sans">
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
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/15 text-slate-900 dark:text-white cursor-pointer transition-colors border border-slate-900/10 dark:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-zinc-500"
              >
                <span>{toast.actionLabel}</span>
              </button>
            )}
          </div>

          {/* Close Button (always visible on desktop and on sticky errors; hidden for auto-dismissing mobile cards) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss(toast.id);
            }}
            aria-label="Dismiss notification"
            title="Dismiss notification"
            className={cn(
              "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 p-1.5 rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-zinc-500",
              !isError && "hidden sm:inline-flex"
            )}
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
            <span className="w-8 h-1 rounded-full bg-slate-400/60 dark:bg-zinc-500/70" />
          </div>
        )}

        {/* GPU-only auto-dismiss countdown track (desktop only for cleaner iOS-style mobile banners) */}
        {!isError && !shouldReduceMotion && (
          <div
            aria-hidden="true"
            className="hidden sm:block absolute inset-x-0 bottom-0 h-[2px] bg-slate-900/5 dark:bg-white/5 overflow-hidden"
          >
            <div
              key={`${toast.id}-${toast.lastUpdatedAt ?? 0}`}
              style={{
                animationName: "toast-countdown",
                animationDuration: `${durationMs}ms`,
                animationTimingFunction: "linear",
                animationFillMode: "forwards",
                animationPlayState: isPaused ? "paused" : "running",
              }}
              className={cn(
                "h-full w-full origin-left",
                isSuccess && "bg-emerald-500/75 dark:bg-emerald-400/75",
                isWarning && "bg-amber-500/75 dark:bg-amber-400/75",
                !isSuccess && !isWarning && "bg-sky-500/75 dark:bg-sky-400/75"
              )}
            />
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
