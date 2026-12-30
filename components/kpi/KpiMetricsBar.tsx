"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import {
  ShieldCheck,
  AlertCircle,
  Clock,
  CheckCircle2,
  Lock,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { cn } from "@/lib/utils";
import { CountUp } from "@/components/ui/CountUp";
import { AsciiSkeleton } from "@/components/ui/AsciiReveal";
import { FilterType } from "@/types/compliance";

const emptySubscribe = () => () => {};

interface PortfolioMixDatum {
  label: string;
  compliant: number;
  expiring: number;
  hold: number;
  total: number;
}

interface PortfolioMixTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: PortfolioMixDatum }>;
  isDarkMode: boolean;
}

function PortfolioMixTooltip({ active, payload, isDarkMode }: PortfolioMixTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;
  const pct = (val: number) => (d.total > 0 ? ((val / d.total) * 100).toFixed(1) : "0.0");

  return (
    <div
      className={cn(
        "rounded-lg border shadow-xl p-2.5 min-w-[210px] text-xs font-sans pointer-events-none select-none backdrop-blur-md",
        isDarkMode
          ? "bg-neutral-950/95 border-neutral-800 text-zinc-100 shadow-black/80"
          : "bg-white/95 border-slate-200 text-slate-900 shadow-slate-300/50"
      )}
    >
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-slate-200/80 dark:border-neutral-800/80">
        <span className="font-semibold text-xs">Portfolio Distribution</span>
        <span className="font-mono font-bold tabular-nums text-[11px] text-slate-500 dark:text-zinc-400">
          {d.total} total
        </span>
      </div>
      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            Compliant
          </span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            {d.compliant} ({pct(d.compliant)}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
            Expiring ≤ 30d
          </span>
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            {d.expiring} ({pct(d.expiring)}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            Payment Hold
          </span>
          <span className="font-semibold text-rose-600 dark:text-rose-400">
            {d.hold} ({pct(d.hold)}%)
          </span>
        </div>
      </div>
    </div>
  );
}

export interface KpiMetricsBarProps {
  activeCount: number;
  needsAttentionCount: number;
  holdCount: number;
  expiringCount: number;
  compliantCount: number;
  compliantPercentage: number;
  filter: FilterType;
  onFilterChange: (filter: FilterType) => void;
  isLoading?: boolean;
  isDarkMode?: boolean;
}

export function KpiMetricsBar({
  activeCount,
  needsAttentionCount,
  holdCount,
  expiringCount,
  compliantCount,
  compliantPercentage,
  filter,
  onFilterChange,
  isLoading = false,
  isDarkMode = false,
}: KpiMetricsBarProps) {
  const isChartClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const mixData = useMemo<PortfolioMixDatum[]>(
    () => [
      {
        label: "Portfolio",
        compliant: compliantCount,
        expiring: expiringCount,
        hold: holdCount,
        total: Math.max(activeCount, compliantCount + expiringCount + holdCount),
      },
    ],
    [activeCount, compliantCount, expiringCount, holdCount]
  );

  return (
    <section aria-label="Key Performance Metrics" className="glass-box relative z-20 overflow-visible mb-6">
      <div
        className={cn(
          "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/40 dark:divide-zinc-800/60 rounded-t-[19px] overflow-hidden",
          (!isChartClient || isLoading || activeCount === 0) && "rounded-b-[19px]"
        )}
      >
        {/* 1. All Vendors */}
        <button
          onClick={() => onFilterChange("ALL")}
          className={cn(
            "p-4 text-left transition-all cursor-pointer group relative flex flex-col justify-between",
            filter === "ALL"
              ? "bg-black/[0.04] dark:bg-white/[0.06]"
              : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-400">
              All Vendors
            </span>
            <ShieldCheck
              className={cn(
                "w-3.5 h-3.5",
                filter === "ALL" ? "text-slate-900 dark:text-white" : "text-slate-400 dark:text-zinc-500"
              )}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2 min-h-[32px]">
            {isLoading ? (
              <AsciiSkeleton variant="braille" lines={1} widths={["64px"]} />
            ) : (
              <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-100 transition-opacity duration-300">
                <CountUp value={activeCount} />
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
            Total tracked accounts
          </p>
          {filter === "ALL" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 dark:bg-white" />
          )}
        </button>

        {/* 2. Needs Attention (Rose/Red accent) */}
        <button
          onClick={() => onFilterChange("ACTION")}
          className={cn(
            "p-4 text-left transition-all cursor-pointer group relative flex flex-col justify-between",
            filter === "ACTION"
              ? "bg-rose-50/60 dark:bg-rose-950/20"
              : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400 font-semibold">
              Needs Attention
            </span>
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 min-h-[32px]">
            {isLoading ? (
              <AsciiSkeleton variant="braille" lines={1} widths={["64px"]} />
            ) : (
              <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 transition-opacity duration-300">
                <CountUp value={needsAttentionCount} />
              </span>
            )}
          </div>
          <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-1 truncate">
            {holdCount} on hold · {expiringCount} expiring
          </p>
          {filter === "ACTION" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-rose-600 dark:bg-rose-500" />
          )}
        </button>

        {/* 3. Payment Freeze (Lock - Orange/Amber) */}
        <button
          onClick={() => onFilterChange("HOLD")}
          className={cn(
            "p-4 text-left transition-all cursor-pointer group relative flex flex-col justify-between",
            filter === "HOLD"
              ? "bg-amber-50/60 dark:bg-amber-950/20"
              : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
              Payment Freeze
            </span>
            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 min-h-[32px]">
            {isLoading ? (
              <AsciiSkeleton variant="braille" lines={1} widths={["64px"]} />
            ) : (
              <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 transition-opacity duration-300">
                <CountUp value={holdCount} />
              </span>
            )}
          </div>
          <p className="text-[11px] text-amber-600/80 dark:text-amber-400/80 mt-1 truncate">
            Disbursements locked
          </p>
          {filter === "HOLD" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-600 dark:bg-amber-500" />
          )}
        </button>

        {/* 4. Expiring ≤ 30 Days (Yellow/Amber) */}
        <button
          onClick={() => onFilterChange("EXPIRING")}
          className={cn(
            "p-4 text-left transition-all cursor-pointer group relative flex flex-col justify-between",
            filter === "EXPIRING"
              ? "bg-yellow-50/60 dark:bg-yellow-950/20"
              : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-yellow-600 dark:text-yellow-400 font-semibold">
              Expiring ≤ 30d
            </span>
            <Clock className="w-3.5 h-3.5 text-yellow-600 dark:text-yellow-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 min-h-[32px]">
            {isLoading ? (
              <AsciiSkeleton variant="braille" lines={1} widths={["64px"]} />
            ) : (
              <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-yellow-600 dark:text-yellow-400 transition-opacity duration-300">
                <CountUp value={expiringCount} />
              </span>
            )}
          </div>
          <p className="text-[11px] text-yellow-600/80 dark:text-yellow-400/80 mt-1 truncate">
            Renewal notices queued
          </p>
          {filter === "EXPIRING" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-yellow-600 dark:bg-yellow-500" />
          )}
        </button>

        {/* 5. Verified Compliant (Emerald Green) */}
        <button
          onClick={() => onFilterChange("COMPLIANT")}
          className={cn(
            "p-4 text-left transition-all cursor-pointer group relative flex flex-col justify-between col-span-2 sm:col-span-1",
            filter === "COMPLIANT"
              ? "bg-emerald-50/60 dark:bg-emerald-950/20"
              : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold">
              Verified Compliant
            </span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 min-h-[32px]">
            {isLoading ? (
              <AsciiSkeleton variant="braille" lines={1} widths={["80px"]} />
            ) : (
              <div className="flex items-baseline gap-1.5 transition-opacity duration-300">
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  <CountUp value={compliantCount} />
                </span>
                <span className="text-xs font-mono font-medium text-emerald-600/80 dark:text-emerald-400/80">
                  (<CountUp value={compliantPercentage} suffix="%" />)
                </span>
              </div>
            )}
          </div>
          <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-1 truncate">
            Approved for payment
          </p>
          {filter === "COMPLIANT" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-600 dark:bg-emerald-500" />
          )}
        </button>
      </div>

      {/* Slim Interactive Recharts Portfolio Mix Strip with Hover/Touch Tooltip */}
      {isChartClient && !isLoading && activeCount > 0 && (
        <div
          className="px-4 py-2 border-t border-slate-200/70 dark:border-zinc-800/70 bg-slate-50/50 dark:bg-zinc-950/40 flex items-center gap-3 rounded-b-[19px]"
          aria-label="Portfolio compliance distribution bar"
        >
          <span className="hidden sm:inline text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500 shrink-0">
            Mix
          </span>
          <div className="flex-1 h-4 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mixData}
                layout="vertical"
                margin={{ top: 4, right: 0, left: 0, bottom: 4 }}
              >
                <XAxis type="number" domain={[0, mixData[0].total]} hide />
                <YAxis type="category" dataKey="label" hide />
                <Tooltip
                  cursor={false}
                  wrapperStyle={{ outline: "none", zIndex: 40 }}
                  content={(props) => (
                    <PortfolioMixTooltip
                      active={props.active}
                      payload={props.payload as unknown as Array<{ payload: PortfolioMixDatum }>}
                      isDarkMode={isDarkMode}
                    />
                  )}
                />
                <Bar
                  dataKey="compliant"
                  stackId="mix"
                  fill="#10b981"
                  radius={[4, 0, 0, 4]}
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={() => onFilterChange("COMPLIANT")}
                />
                <Bar
                  dataKey="expiring"
                  stackId="mix"
                  fill="#f59e0b"
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={() => onFilterChange("EXPIRING")}
                />
                <Bar
                  dataKey="hold"
                  stackId="mix"
                  fill="#f43f5e"
                  radius={[0, 4, 4, 0]}
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={() => onFilterChange("HOLD")}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 shrink-0">
            {compliantPercentage.toFixed(1)}% clear
          </span>
        </div>
      )}
    </section>
  );
}

