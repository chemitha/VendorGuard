"use client";

import React, { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  animate,
  AnimatePresence,
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  type PanInfo,
} from "motion/react";
import { cn } from "@/lib/utils";

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  /** Desktop centered-modal max-width class (e.g. "sm:max-w-lg", "sm:max-w-2xl"). */
  maxWidthClass?: string;
  /** Layer z-index class for stacked dialogs (e.g. "z-50", "z-60", "z-70", "z-75"). */
  zIndexClass?: string;
  /** Extra classes merged onto the modal/sheet surface container. */
  surfaceClassName?: string;
  /** Extra classes merged onto the backdrop overlay. */
  backdropClassName?: string;
  /** Show the mobile pull-down grabber bar. */
  showGrabber?: boolean;
  /** Overlay the grabber bar above edge-to-edge header artwork. */
  overlayGrabber?: boolean;
  /** Disable pull-down gesture on mobile (e.g. when a nested modal is open). */
  disableDrag?: boolean;
  /** Custom desktop modal height class. Defaults to "max-h-[92dvh] sm:max-h-[90vh]". */
  heightClassName?: string;
  onExitComplete?: () => void;
  onDragEnter?: React.DragEventHandler<HTMLDivElement>;
  onDragOver?: React.DragEventHandler<HTMLDivElement>;
  onDragLeave?: React.DragEventHandler<HTMLDivElement>;
  onDrop?: React.DragEventHandler<HTMLDivElement>;
  children: ReactNode;
}

const SKIRT_HEIGHT = 84;

// Shared sheet history stack so closing one BottomSheet while opening another
// never triggers a stale async `window.history.back()` popstate that immediately closes the new sheet.
interface SheetStackEntry {
  id: number;
  onClose: () => void;
}

let nextSheetId = 1;
const activeSheetStack: SheetStackEntry[] = [];
let hasSheetHistoryGuard = false;
let pendingProgrammaticBacks = 0;
let popstateListenerAttached = false;

function ensureSheetPopstateListener() {
  if (popstateListenerAttached || typeof window === "undefined") return;
  popstateListenerAttached = true;
  window.addEventListener("popstate", () => {
    if (pendingProgrammaticBacks > 0) {
      pendingProgrammaticBacks -= 1;
      return;
    }
    if (activeSheetStack.length === 0) {
      hasSheetHistoryGuard = false;
      return;
    }
    const top = activeSheetStack.pop()!;
    hasSheetHistoryGuard = false;
    if (activeSheetStack.length > 0) {
      window.history.pushState({ ...(window.history.state ?? {}), __bottomSheet: true }, "");
      hasSheetHistoryGuard = true;
    }
    top.onClose();
  });
}

function registerSheetInStack(onClose: () => void): number {
  const id = nextSheetId++;
  activeSheetStack.push({ id, onClose });
  if (typeof window !== "undefined") {
    ensureSheetPopstateListener();
    if (!hasSheetHistoryGuard) {
      window.history.pushState({ ...(window.history.state ?? {}), __bottomSheet: true }, "");
      hasSheetHistoryGuard = true;
    }
  }
  return id;
}

function unregisterSheetFromStack(id: number) {
  const idx = activeSheetStack.findIndex((entry) => entry.id === id);
  if (idx !== -1) {
    activeSheetStack.splice(idx, 1);
  }
  // Defer history.back() so a sibling BottomSheet opening in the same commit can claim the guard
  queueMicrotask(() => {
    if (activeSheetStack.length === 0 && hasSheetHistoryGuard && typeof window !== "undefined") {
      hasSheetHistoryGuard = false;
      pendingProgrammaticBacks += 1;
      window.history.back();
    }
  });
}

/**
 * Responsive dialog primitive:
 * - Mobile (< 640px): slide-up bottom sheet with grabber & pull-down-to-close.
 * - Desktop (>= 640px): centered modal with smooth scale/fade transition.
 */
export function BottomSheet({
  open,
  onClose,
  ariaLabel,
  maxWidthClass = "sm:max-w-lg",
  zIndexClass = "z-50",
  surfaceClassName,
  backdropClassName,
  showGrabber = true,
  overlayGrabber = false,
  disableDrag = false,
  heightClassName = "max-h-[92dvh] sm:max-h-[90vh]",
  onExitComplete,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
}: BottomSheetProps) {
  const dragControls = useDragControls();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const overlayDownYRef = useRef<number>(0);
  const overlayDraggedRef = useRef<boolean>(false);
  const closingFromDragRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  const shouldReduceMotion = useReducedMotion();

  const y = useMotionValue(0);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 640px)").matches : true
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Unified slide-up open animation on mobile
  useLayoutEffect(() => {
    if (!open || isDesktop) {
      y.set(0);
      return;
    }
    closingFromDragRef.current = false;
    if (shouldReduceMotion) {
      y.set(0);
      return;
    }
    const startY = typeof window !== "undefined" ? window.innerHeight : 700;
    y.set(startY);
    const controls = animate(y, 0, {
      duration: 0.28,
      ease: [0.32, 0.72, 0, 1],
    });
    return () => controls.stop();
  }, [open, isDesktop, y, shouldReduceMotion]);

  // Register browser-back history guard and scroll lock while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";

    const sheetId = registerSheetInStack(() => onCloseRef.current());

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
      unregisterSheetFromStack(sheetId);
    };
  }, [open]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (disableDrag || isDesktop) return;
    if (info.offset.y > 65 || info.velocity.y > 280) {
      closingFromDragRef.current = true;
      const targetY = typeof window !== "undefined" ? window.innerHeight : 700;
      void animate(y, targetY, {
        duration: 0.2,
        ease: [0.32, 0.72, 0, 1],
      }).then(() => {
        onCloseRef.current();
      });
    } else {
      animate(y, 0, { type: "spring", stiffness: 420, damping: 34 });
    }
  };

  // Start drag from non-interactive areas, or from scrollable areas only when they don't overflow
  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDesktop || disableDrag) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, textarea, select, a, [role="button"], [contenteditable="true"], [data-no-sheet-drag="true"]'
      )
    ) {
      return;
    }
    const scrollable = target?.closest(".overflow-y-auto, .overflow-auto") as HTMLElement | null;
    if (!scrollable) {
      dragControls.start(e);
      return;
    }
    const hasOverflow = scrollable.scrollHeight > scrollable.clientHeight + 2;
    if (!hasOverflow) {
      dragControls.start(e);
    }
  };

  const exitY = typeof window !== "undefined" ? window.innerHeight : 700;

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={
            shouldReduceMotion
              ? { duration: 0.12 }
              : isDesktop
                ? { duration: 0.18 }
                : { duration: 0.22, ease: [0.32, 0.72, 0, 1] }
          }
          onPointerDown={(e) => {
            if (isDesktop || disableDrag || e.target !== e.currentTarget) return;
            overlayDownYRef.current = e.clientY;
            overlayDraggedRef.current = false;
            dragControls.start(e);
          }}
          onPointerMove={(e) => {
            if (isDesktop || disableDrag) return;
            if (Math.abs(e.clientY - overlayDownYRef.current) > 6) {
              overlayDraggedRef.current = true;
            }
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !overlayDraggedRef.current) {
              onClose();
            }
            overlayDraggedRef.current = false;
          }}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer?.types || []).includes("Files")) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "none";
            }
          }}
          onDrop={(e) => {
            if (Array.from(e.dataTransfer?.types || []).includes("Files")) {
              e.preventDefault();
            }
          }}
          className={cn(
            "fixed inset-0 !m-0 flex items-end sm:items-center justify-center sm:p-4 touch-none cursor-default",
            "bg-slate-950/35 dark:bg-black/60 backdrop-blur-[2px]",
            zIndexClass,
            backdropClassName
          )}
        >
          <motion.div
            ref={sheetRef}
            style={
              isDesktop
                ? { willChange: "transform, opacity" }
                : { y, willChange: "transform" }
            }
            initial={
              isDesktop
                ? shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 8 }
                : false
            }
            animate={
              isDesktop
                ? shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, y: 0 }
                : undefined
            }
            exit={
              isDesktop
                ? shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 8 }
                : shouldReduceMotion
                  ? { opacity: 0, transition: { duration: 0.12 } }
                  : {
                      y: exitY,
                      transition: {
                        duration: 0.22,
                        ease: [0.32, 0.72, 0, 1],
                      },
                    }
            }
            transition={
              isDesktop
                ? { duration: shouldReduceMotion ? 0.12 : 0.18, ease: [0.22, 1, 0.36, 1] }
                : undefined
            }
            drag={isDesktop || disableDrag ? false : "y"}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0.35, bottom: 0 }}
            transformTemplate={({ y: latestY }) => {
              if (isDesktop) return "none";
              const num =
                typeof latestY === "string" ? parseFloat(latestY) : Number(latestY ?? 0);
              if (!Number.isFinite(num)) return "translateY(0px)";
              if (num >= 0) return `translateY(${num}px)`;
              const pulled = -num;
              const damped = -SKIRT_HEIGHT * (pulled / (pulled + SKIRT_HEIGHT));
              return `translateY(${damped.toFixed(2)}px)`;
            }}
            onDragEnd={handleDragEnd}
            onPointerDown={handleSheetPointerDown}
            onClick={(e) => e.stopPropagation()}
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            className={cn(
              "relative w-full flex flex-col overflow-hidden shadow-2xl cursor-default touch-auto",
              "bg-white dark:bg-[#17181f] text-slate-900 dark:text-zinc-100",
              "border-t sm:border border-slate-200 dark:border-zinc-800",
              "rounded-t-[24px] sm:rounded-[20px]",
              heightClassName,
              "pb-[84px] -mb-[84px] sm:pb-0 sm:mb-0",
              maxWidthClass,
              surfaceClassName
            )}
          >
            {showGrabber && (
              <div
                onPointerDown={(e) => {
                  if (!isDesktop && !disableDrag) dragControls.start(e);
                }}
                title="Pull down to close"
                className={
                  overlayGrabber
                    ? "sm:hidden absolute top-0 inset-x-0 z-20 flex justify-center pt-2 pb-5 cursor-grab active:cursor-grabbing touch-none"
                    : "sm:hidden flex justify-center pt-2.5 pb-1.5 cursor-grab active:cursor-grabbing touch-none shrink-0"
                }
              >
                <div
                  className={cn(
                    "w-10 h-[5px] rounded-full",
                    overlayGrabber
                      ? "bg-white/90 shadow-xs"
                      : "bg-slate-300 dark:bg-zinc-600"
                  )}
                />
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
