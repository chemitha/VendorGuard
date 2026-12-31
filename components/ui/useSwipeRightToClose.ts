"use client";

import { useEffect, useRef, useState } from "react";
import {
  animate,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
  type PanInfo,
} from "motion/react";

export interface UseSwipeRightToCloseOptions {
  /** Callback fired once the slide-out animation completes. */
  onClose: () => void;
  /** Current open state so swipe offset stays pinned off-screen during exit animations and resets on reopen. */
  isOpen?: boolean;
  /** Viewport max-width breakpoint where swipe-right is enabled (default 1024px). */
  maxBreakpointPx?: number;
  /** Disable gesture temporarily (e.g. when a nested dialog is open). */
  disabled?: boolean;
  /** Distance (px) needed to dismiss. */
  thresholdPx?: number;
  /** Velocity (px/s) needed to dismiss. */
  velocityThreshold?: number;
}

/**
 * Adds smooth horizontal slide-right-to-close gesture support for mobile drawers
 * and full-screen panels while protecting form controls and horizontal scrollers.
 */
export function useSwipeRightToClose({
  onClose,
  isOpen,
  maxBreakpointPx = 1024,
  disabled = false,
  thresholdPx = 88,
  velocityThreshold = 340,
}: UseSwipeRightToCloseOptions) {
  const x = useMotionValue(0);
  const shouldReduceMotion = useReducedMotion();
  const onCloseRef = useRef(onClose);
  const isOpenRef = useRef(isOpen);
  const isDismissingRef = useRef(false);
  const activeAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const dismissRunIdRef = useRef(0);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    startedInLeftEdge: boolean;
    lockedAxis: "x" | "y" | null;
    blocked: boolean;
  } | null>(null);

  const [isSwipeEnabled, setIsSwipeEnabled] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < maxBreakpointPx : false
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(`(max-width: ${maxBreakpointPx - 1}px)`);
    const update = () => setIsSwipeEnabled(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [maxBreakpointPx]);

  useEffect(() => {
    return () => {
      dismissRunIdRef.current += 1;
      activeAnimRef.current?.stop();
    };
  }, []);

  // Reset x offset only when opening / becoming interactive again.
  // Never snap back to 0 while a swipe-dismiss exit animation is finishing,
  // otherwise the drawer flashes back on screen before AnimatePresence exits.
  useEffect(() => {
    if (isOpen === true || (isOpen === undefined && !disabled)) {
      dismissRunIdRef.current += 1;
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
      isDismissingRef.current = false;
      x.set(0);
    } else if (!isDismissingRef.current && !disabled) {
      x.set(0);
    }
  }, [isOpen, disabled, x]);

  const springBackToZero = () => {
    activeAnimRef.current?.stop();
    activeAnimRef.current = animate(x, 0, {
      type: "spring",
      stiffness: 420,
      damping: 36,
    });
  };

  const triggerDismissAnimation = () => {
    isDismissingRef.current = true;
    const runId = ++dismissRunIdRef.current;
    const exitW = typeof window !== "undefined" ? window.innerWidth : 420;

    const finalizeDismiss = () => {
      if (dismissRunIdRef.current !== runId) return;
      onCloseRef.current();
      // If the caller intercepted close (e.g. unsaved changes confirmation dialog),
      // bring the panel smoothly back into view so it is not stuck off-screen.
      window.setTimeout(() => {
        if (dismissRunIdRef.current === runId && isOpenRef.current === true) {
          isDismissingRef.current = false;
          springBackToZero();
        }
      }, 60);
    };

    if (shouldReduceMotion) {
      finalizeDismiss();
      return;
    }

    activeAnimRef.current?.stop();
    const controls = animate(x, exitW, {
      duration: 0.2,
      ease: [0.32, 0.72, 0, 1],
    });
    activeAnimRef.current = controls;
    void controls.then(finalizeDismiss);
  };

  const shouldBlockTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(
      target.closest(
        'input, textarea, select, [contenteditable="true"], [data-no-swipe-close="true"], .overflow-x-auto'
      )
    );
  };

  const swipeTouchHandlers = {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      if (!isSwipeEnabled || disabled || isDismissingRef.current) return;
      const touch = e.touches[0];
      if (!touch) return;
      const targetBlocked = shouldBlockTarget(e.target);
      const startedInLeftEdge = touch.clientX <= 44;
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        startedInLeftEdge,
        lockedAxis: null,
        blocked: targetBlocked && !startedInLeftEdge,
      };
    },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => {
      const session = touchStartRef.current;
      if (!session || session.blocked || !isSwipeEnabled || disabled || isDismissingRef.current) {
        return;
      }
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - session.x;
      const dy = touch.clientY - session.y;

      if (!session.lockedAxis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // Require a clear rightward drag (dx > 0 and noticeably more horizontal than vertical)
        if (dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          session.lockedAxis = "x";
        } else {
          session.lockedAxis = "y";
          session.blocked = true;
          return;
        }
      }

      if (session.lockedAxis === "x") {
        activeAnimRef.current?.stop();
        x.set(Math.max(0, dx));
      }
    },
    onTouchEnd: (e: React.TouchEvent<HTMLElement>) => {
      const session = touchStartRef.current;
      touchStartRef.current = null;
      if (!session || session.lockedAxis !== "x" || isDismissingRef.current) return;
      const currentX = x.get();
      const endTouch = e.changedTouches[0];
      const finalDx = endTouch ? Math.max(0, endTouch.clientX - session.x) : currentX;

      if (finalDx >= thresholdPx || currentX >= thresholdPx) {
        triggerDismissAnimation();
      } else {
        springBackToZero();
      }
    },
    onTouchCancel: () => {
      touchStartRef.current = null;
      if (!isDismissingRef.current) {
        springBackToZero();
      }
    },
  };

  // Optional Framer drag-end helper if a caller uses motion drag="x"
  const handleSwipeDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (!isSwipeEnabled || disabled || isDismissingRef.current) return;
    if (info.offset.x > thresholdPx || info.velocity.x > velocityThreshold) {
      triggerDismissAnimation();
    } else {
      springBackToZero();
    }
  };

  return {
    x,
    isSwipeEnabled,
    swipeTouchHandlers,
    handleSwipeDragEnd,
  };
}
