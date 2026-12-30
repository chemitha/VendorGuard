"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Check, Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type ActionButtonStatus = "idle" | "loading" | "success" | "error";

export interface ActionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => unknown | Promise<unknown>;
  icon?: React.ReactNode;
  label: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  /** Controlled status override when parent manages async state (e.g. webhooks/saves) */
  status?: ActionButtonStatus;
  /** Minimum spinner duration for fast synchronous actions so feedback reads clearly */
  minLoadingMs?: number;
  /** How long the checkmark or error state stays visible before returning to idle */
  feedbackDurationMs?: number;
  /** Responsive class applied to the label span */
  labelClassName?: string;
}

export function ActionButton({
  onClick,
  icon,
  label,
  loadingLabel,
  successLabel,
  errorLabel,
  status: controlledStatus,
  minLoadingMs = 280,
  feedbackDurationMs = 1500,
  labelClassName,
  className,
  disabled,
  type = "button",
  ...rest
}: ActionButtonProps) {
  const [internalStatus, setInternalStatus] = useState<ActionButtonStatus>("idle");
  const isMountedRef = useRef(true);
  const resetTimerRef = useRef<number | null>(null);
  const shouldReduceMotion = useReducedMotion();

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
      if (result === false) {
        setInternalStatus("error");
      } else {
        setInternalStatus("success");
      }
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
      className={cn(
        "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-zinc-500",
        status === "success" && "text-emerald-700 dark:text-emerald-400",
        status === "error" && "text-rose-700 dark:text-rose-400",
        className
      )}
      {...rest}
    >
      <span className="relative inline-flex w-3.5 h-3.5 items-center justify-center shrink-0">
        <AnimatePresence mode="wait" initial={false}>
          {status === "loading" ? (
            <motion.span
              key="loading"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.14 }}
              className="inline-flex items-center justify-center"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            </motion.span>
          ) : status === "success" ? (
            <motion.span
              key="success"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.65 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.65 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center justify-center text-emerald-600 dark:text-emerald-400"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </motion.span>
          ) : status === "error" ? (
            <motion.span
              key="error"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.65 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.65 }}
              transition={{ duration: 0.16 }}
              className="inline-flex items-center justify-center text-rose-600 dark:text-rose-400"
            >
              <AlertCircle className="w-3.5 h-3.5" />
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.14 }}
              className="inline-flex items-center justify-center"
            >
              {icon}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span className={labelClassName}>{currentLabel}</span>
    </button>
  );
}
