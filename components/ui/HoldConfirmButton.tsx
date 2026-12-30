"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export interface HoldConfirmButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onConfirm: () => void;
  holdDurationMs?: number;
  variant?: "fill" | "ring";
  tone?: "rose" | "amber" | "neutral";
  icon?: React.ReactNode;
  label?: string;
  holdingLabel?: string;
  confirmedLabel?: string;
  labelClassName?: string;
  fillClassName?: string;
}

const TONE_FILL: Record<NonNullable<HoldConfirmButtonProps["tone"]>, string> = {
  rose: "bg-rose-500/25 dark:bg-rose-500/35",
  amber: "bg-amber-500/25 dark:bg-amber-500/35",
  neutral: "bg-slate-900/15 dark:bg-white/20",
};

const TONE_RING_STROKE: Record<NonNullable<HoldConfirmButtonProps["tone"]>, string> = {
  rose: "text-rose-600 dark:text-rose-400",
  amber: "text-amber-600 dark:text-amber-400",
  neutral: "text-slate-800 dark:text-zinc-200",
};

/**
 * Tactile press-and-hold confirmation button preventing accidental destructive,
 * reset, or bulk-hold triggers. Supports mouse, touch, and Space/Enter keyboard hold.
 */
export function HoldConfirmButton({
  onConfirm,
  holdDurationMs = 1200,
  variant = "fill",
  tone = "rose",
  icon,
  label,
  holdingLabel = "Hold...",
  confirmedLabel,
  labelClassName,
  fillClassName,
  className,
  disabled,
  title,
  "aria-label": ariaLabel,
  type = "button",
  ...rest
}: HoldConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const shouldReduceMotion = useReducedMotion();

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

    const step = (now: number) => {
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

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [disabled, isConfirmed, holdDurationMs, stopLoop]);

  useEffect(() => {
    const handleWindowBlur = () => cancelHold();
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      window.removeEventListener("blur", handleWindowBlur);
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
        // Triggering is exclusively gated by hold completion
        e.preventDefault();
        e.stopPropagation();
      }}
      className={cn(
        "relative overflow-hidden select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60",
        isHolding && !shouldReduceMotion && "scale-[0.98]",
        "transition-transform duration-100",
        className
      )}
      {...rest}
    >
      {/* Fill variant progress sweep */}
      {variant === "fill" && (isHolding || progress > 0) && (
        <motion.span
          aria-hidden="true"
          animate={
            shouldReduceMotion
              ? { opacity: isHolding ? 1 : 0, scaleX: 1 }
              : { opacity: 1, scaleX: progress }
          }
          transition={{ duration: 0 }}
          className={cn(
            "pointer-events-none absolute inset-0 origin-left",
            fillClassName || TONE_FILL[tone]
          )}
        />
      )}

      {/* Ring variant progress halo for compact icon-only controls */}
      {variant === "ring" && isHolding && (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className={cn(
            "pointer-events-none absolute inset-0 w-full h-full -rotate-90",
            TONE_RING_STROKE[tone]
          )}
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
            strokeDashoffset={
              shouldReduceMotion ? 0 : ringCircumference * (1 - progress)
            }
          />
        </svg>
      )}

      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {isConfirmed ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.5] shrink-0" />
        ) : (
          icon
        )}
        {displayLabel !== undefined && (
          <span className={labelClassName}>{displayLabel}</span>
        )}
      </span>
    </button>
  );
}
