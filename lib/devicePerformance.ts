"use client";

import { useState, useEffect, useCallback } from "react";

export type DeviceTier = "optimal" | "power-saver";

interface DevicePerformanceState {
  tier: DeviceTier;
  isLowGpu: boolean;
  fpsEstimate: number;
  isTransitioning: boolean;
}

let cachedTier: DeviceTier | null = null;
let cachedFps: number | null = null;

/**
 * Measure the performance level of the device using a non-blocking 5-frame micro-benchmark
 * combined with hardware heuristics (cores, memory, DPR, mobile UA).
 */
export function measureDeviceTier(onResult?: (tier: DeviceTier, fps: number) => void): void {
  if (typeof window === "undefined") {
    onResult?.("optimal", 60);
    return;
  }

  if (cachedTier !== null && cachedFps !== null) {
    onResult?.(cachedTier, cachedFps);
    return;
  }

  const isMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent
    ) || (window.innerWidth <= 768 && "ontouchstart" in window);

  const concurrency = navigator.hardwareConcurrency || 4;
  const deviceMemory = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8;

  // Baseline heuristic for low-power mobile GPUs
  const isBudgetHardware = isMobile && (concurrency <= 4 || deviceMemory <= 4);

  // Desktop PC: Always optimal tier to preserve full smoothness and clip mask transitions
  if (!isMobile) {
    cachedTier = "optimal";
    cachedFps = 60;
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-gpu-tier", "optimal");
    }
    onResult?.("optimal", 60);
    return;
  }

  // Mobile Micro-benchmark: sample consecutive frames after initial paint
  const frameDeltas: number[] = [];
  let lastTime = performance.now();
  let frameCount = 0;

  const sampleFrame = (now: number) => {
    const delta = now - lastTime;
    lastTime = now;
    if (frameCount > 0) {
      frameDeltas.push(delta);
    }
    frameCount++;

    if (frameCount < 6) {
      requestAnimationFrame(sampleFrame);
    } else {
      const avgDelta =
        frameDeltas.reduce((acc, val) => acc + val, 0) / (frameDeltas.length || 1);
      const measuredFps = Math.min(120, Math.max(15, Math.round(1000 / (avgDelta || 16.6))));

      // Only mobile devices with budget hardware or < 40fps get power-saver tier
      const determinedTier: DeviceTier =
        isBudgetHardware || avgDelta > 25 || measuredFps < 40 ? "power-saver" : "optimal";

      cachedTier = determinedTier;
      cachedFps = measuredFps;

      if (typeof document !== "undefined") {
        document.documentElement.setAttribute("data-gpu-tier", determinedTier);
      }

      onResult?.(determinedTier, measuredFps);
    }
  };

  // Give the browser 300ms to complete initial React mount before sampling frames
  setTimeout(() => {
    lastTime = performance.now();
    requestAnimationFrame(sampleFrame);
  }, 300);
}

/**
 * React hook to observe device performance tier and provide GPU acceleration flags
 */
export function useDevicePerformance() {
  const [state, setState] = useState<DevicePerformanceState>({
    tier: cachedTier || "optimal",
    isLowGpu: cachedTier === "power-saver",
    fpsEstimate: cachedFps || 60,
    isTransitioning: false,
  });

  useEffect(() => {
    measureDeviceTier((tier, fps) => {
      setState((prev) => ({
        ...prev,
        tier,
        isLowGpu: tier === "power-saver",
        fpsEstimate: fps,
      }));
    });
  }, []);

  const runWithTransitionOptimization = useCallback((action: () => void, durationMs = 350) => {
    setState((prev) => ({ ...prev, isTransitioning: true }));
    action();
    const timer = setTimeout(() => {
      setState((prev) => ({ ...prev, isTransitioning: false }));
    }, durationMs);
    return () => clearTimeout(timer);
  }, []);

  return {
    ...state,
    runWithTransitionOptimization,
  };
}

/**
 * Pre-baked hardware acceleration CSS style object
 */
export const gpuAcceleratedStyle = {
  transform: "translate3d(0, 0, 0)",
  backfaceVisibility: "hidden" as const,
  WebkitBackfaceVisibility: "hidden" as const,
  willChange: "transform" as const,
};
