"use client";

import { useEffect, useRef, useState, useCallback } from "react";

export interface UseTouchGesturesOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  targetRef: React.RefObject<HTMLDivElement | null>;
  zoomLevel: number;
  setZoomLevel: React.Dispatch<React.SetStateAction<number>>;
  minZoom?: number;
  maxZoom?: number;
  disabled?: boolean;
  isRotatedSideways?: boolean;
  sheetSize?: { width: number; height: number };
  onInteractionChange?: (isInteracting: boolean) => void;
  getFitZoom?: () => number | null;
  onZoomModeChange?: (isAutoFit: boolean) => void;
}

export interface UseTouchGesturesReturn {
  isInteracting: boolean;
  zoomToPoint: (clientX: number, clientY: number, targetZoom?: number) => void;
  handleDoubleClick: (e: React.MouseEvent<HTMLElement>) => void;
}

/**
 * Custom hook to attach native multi-touch gestures (point-anchored pinch-to-zoom,
 * coordinate-aware double-tap zooming, and GPU-accelerated panning) to a PDF viewer component.
 */
export function useTouchGestures({
  containerRef,
  targetRef,
  zoomLevel,
  setZoomLevel,
  minZoom = 50,
  maxZoom = 220,
  disabled = false,
  isRotatedSideways = false,
  sheetSize = { width: 672, height: 890 },
  onInteractionChange,
  getFitZoom,
  onZoomModeChange,
}: UseTouchGesturesOptions): UseTouchGesturesReturn {
  const [isInteracting, setIsInteractingState] = useState<boolean>(false);

  const setIsInteracting = useCallback(
    (interacting: boolean) => {
      setIsInteractingState(interacting);
      onInteractionChange?.(interacting);
    },
    [onInteractionChange]
  );

  const touchStateRef = useRef<{
    mode: "none" | "pinch" | "pan";
    startDist: number;
    startZoom: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    lastTapTime: number;
    lastTapX: number;
    lastTapY: number;
    pinchMidX: number;
    pinchMidY: number;
    pinchNormX: number;
    pinchNormY: number;
  }>({
    mode: "none",
    startDist: 0,
    startZoom: 100,
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    startScrollTop: 0,
    lastTapTime: 0,
    lastTapX: 0,
    lastTapY: 0,
    pinchMidX: 0,
    pinchMidY: 0,
    pinchNormX: 0.5,
    pinchNormY: 0.5,
  });

  /**
   * Helper to programmatically zoom into an exact screen coordinate (clientX, clientY),
   * smoothly centering that point on the document inside the scroll container.
   */
  const zoomToPoint = useCallback(
    (clientX: number, clientY: number, explicitTargetZoom?: number) => {
      const container = containerRef.current;
      const target = targetRef.current;
      if (!container || !target) return;

      const targetRect = target.getBoundingClientRect();

      // Compute normalized tap coordinates [0, 1] relative to the document
      let normX = 0.5;
      let normY = 0.5;
      if (targetRect.width > 0 && targetRect.height > 0) {
        normX = Math.max(0, Math.min(1, (clientX - targetRect.left) / targetRect.width));
        normY = Math.max(0, Math.min(1, (clientY - targetRect.top) / targetRect.height));
      }

      // Compute fit-to-viewport zoom (preferring caller's dynamic fit helper when available)
      const pad = container.clientWidth >= 640 ? 32 : 16;
      const availWidth = container.clientWidth - pad * 2;
      const targetW = isRotatedSideways ? sheetSize.height : sheetSize.width;
      const computedFit = getFitZoom?.();
      const fitZoom =
        computedFit ??
        (availWidth > 0 && targetW > 0 && availWidth < targetW
          ? Math.max(Math.floor((availWidth / targetW) * 100), minZoom)
          : 100);

      let nextZoom: number;
      let isZoomingIn = true;

      if (explicitTargetZoom !== undefined) {
        nextZoom = explicitTargetZoom;
        isZoomingIn = nextZoom > zoomLevel;
        onZoomModeChange?.(false);
      } else {
        if (zoomLevel <= Math.max(fitZoom, 100)) {
          nextZoom = 140;
          onZoomModeChange?.(false);
        } else if (zoomLevel < 155) {
          nextZoom = 180;
          onZoomModeChange?.(false);
        } else {
          nextZoom = fitZoom;
          isZoomingIn = false;
          onZoomModeChange?.(true);
        }
      }

      setZoomLevel(nextZoom);

      if (isZoomingIn) {
        const nextScale = nextZoom / 100;
        const newStageW = (isRotatedSideways ? sheetSize.height : sheetSize.width) * nextScale;
        const newStageH = (isRotatedSideways ? sheetSize.width : sheetSize.height) * nextScale;

        const targetContentX = pad + normX * newStageW;
        const targetContentY = pad + normY * newStageH;

        const targetScrollLeft = Math.max(0, targetContentX - container.clientWidth / 2);
        const targetScrollTop = Math.max(0, targetContentY - container.clientHeight / 2);

        setTimeout(() => {
          if (containerRef.current) {
            containerRef.current.scrollTo({
              left: targetScrollLeft,
              top: targetScrollTop,
              behavior: "smooth",
            });
          }
        }, 30);
      } else {
        // Zooming back to fit: reset scroll to center
        setTimeout(() => {
          if (containerRef.current) {
            containerRef.current.scrollTo({
              left: 0,
              top: 0,
              behavior: "smooth",
            });
          }
        }, 30);
      }
    },
    [
      containerRef,
      targetRef,
      zoomLevel,
      setZoomLevel,
      minZoom,
      isRotatedSideways,
      sheetSize,
      getFitZoom,
      onZoomModeChange,
    ]
  );

  /**
   * Desktop Mouse Double-Click Handler: smoothly zooms into the double-clicked document point
   */
  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (disabled) return;
      zoomToPoint(e.clientX, e.clientY);
    },
    [disabled, zoomToPoint]
  );

  // Attach native non-passive touch listeners to the scroll container
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const getDistance = (t1: Touch, t2: Touch) => {
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (disabled) return;

      const state = touchStateRef.current;

      if (e.touches.length === 2) {
        // Two fingers: initialize pinch-to-zoom anchored at touch midpoint
        if (e.cancelable) e.preventDefault();
        const dist = getDistance(e.touches[0], e.touches[1]);
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const target = targetRef.current;
        const targetRect = target?.getBoundingClientRect();

        state.mode = "pinch";
        state.startDist = dist;
        state.startZoom = zoomLevel;
        state.pinchMidX = midX;
        state.pinchMidY = midY;

        if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
          state.pinchNormX = Math.max(0, Math.min(1, (midX - targetRect.left) / targetRect.width));
          state.pinchNormY = Math.max(0, Math.min(1, (midY - targetRect.top) / targetRect.height));
        } else {
          state.pinchNormX = 0.5;
          state.pinchNormY = 0.5;
        }
        setIsInteracting(true);
      } else if (e.touches.length === 1) {
        // Single finger: handle double-tap detection and pan preparation
        const touch = e.touches[0];
        const now = Date.now();
        const timeDiff = now - state.lastTapTime;
        const distFromLastTap = Math.hypot(
          touch.clientX - state.lastTapX,
          touch.clientY - state.lastTapY
        );

        if (timeDiff > 0 && timeDiff < 340 && distFromLastTap < 45) {
          // Double-tap detected: zoom directly to the tapped coordinate
          if (e.cancelable) e.preventDefault();
          state.mode = "none";
          setIsInteracting(false);
          state.lastTapTime = 0;

          zoomToPoint(touch.clientX, touch.clientY);
          return;
        }

        state.lastTapTime = now;
        state.lastTapX = touch.clientX;
        state.lastTapY = touch.clientY;
        state.startX = touch.clientX;
        state.startY = touch.clientY;
        state.startScrollLeft = container.scrollLeft;
        state.startScrollTop = container.scrollTop;

        // Enable pan dragging if content overflows container or is zoomed past 100%
        const stageW = (isRotatedSideways ? sheetSize.height : sheetSize.width) * (zoomLevel / 100);
        const stageH = (isRotatedSideways ? sheetSize.width : sheetSize.height) * (zoomLevel / 100);
        if (zoomLevel > 100 || stageW > container.clientWidth || stageH > container.clientHeight) {
          state.mode = "pan";
        } else {
          state.mode = "none";
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const state = touchStateRef.current;

      if (e.touches.length === 2 && state.mode === "pinch") {
        if (e.cancelable) e.preventDefault();
        const dist = getDistance(e.touches[0], e.touches[1]);
        if (state.startDist > 0) {
          const ratio = dist / state.startDist;
          const targetZoom = Math.min(maxZoom, Math.max(minZoom, Math.round(state.startZoom * ratio)));
          onZoomModeChange?.(false);
          setZoomLevel(targetZoom);

          // Anchor scroll position continuously to the pinch midpoint
          const nextScale = targetZoom / 100;
          const newStageW = (isRotatedSideways ? sheetSize.height : sheetSize.width) * nextScale;
          const newStageH = (isRotatedSideways ? sheetSize.width : sheetSize.height) * nextScale;
          const pad = container.clientWidth >= 640 ? 32 : 16;
          const containerRect = container.getBoundingClientRect();
          const midViewportX = state.pinchMidX - containerRect.left;
          const midViewportY = state.pinchMidY - containerRect.top;

          const targetContentX = pad + state.pinchNormX * newStageW;
          const targetContentY = pad + state.pinchNormY * newStageH;

          container.scrollLeft = Math.max(0, targetContentX - midViewportX);
          container.scrollTop = Math.max(0, targetContentY - midViewportY);
        }
      } else if (e.touches.length === 1 && state.mode === "pan") {
        const touch = e.touches[0];
        const dx = touch.clientX - state.startX;
        const dy = touch.clientY - state.startY;

        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          container.scrollLeft = state.startScrollLeft - dx;
          container.scrollTop = state.startScrollTop - dy;
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const state = touchStateRef.current;
      if (e.touches.length < 2 && state.mode === "pinch") {
        state.mode = "none";
        setIsInteracting(false);
      }
      if (e.touches.length === 0) {
        state.mode = "none";
        setIsInteracting(false);
      }
    };

    container.addEventListener("touchstart", handleTouchStart, { passive: false });
    container.addEventListener("touchmove", handleTouchMove, { passive: false });
    container.addEventListener("touchend", handleTouchEnd);
    container.addEventListener("touchcancel", handleTouchEnd);

    return () => {
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [
    containerRef,
    targetRef,
    disabled,
    zoomLevel,
    setZoomLevel,
    minZoom,
    maxZoom,
    isRotatedSideways,
    sheetSize,
    zoomToPoint,
    setIsInteracting,
    onZoomModeChange,
  ]);

  return {
    isInteracting,
    zoomToPoint,
    handleDoubleClick,
  };
}
