"use client";

import React, { useState, useMemo, useSyncExternalStore, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Info,
  Calendar,
  Layers,
  Percent,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface ComplianceTrendDataPoint {
  month: string;
  shortMonth: string;
  complianceRate: number;
  auditedVendors: number;
  compliantCount: number;
  holdsCount: number;
  expiringCount: number;
  isCurrent?: boolean;
}

interface ComplianceTrendChartProps {
  currentComplianceRate: number;
  currentTotalVendors: number;
  currentCompliantCount: number;
  currentHoldCount: number;
  currentExpiringCount: number;
  isDarkMode: boolean;
}

// 6-Month historical baseline data leading to the current active audit period (Oct 2026)
const HISTORICAL_BASE: Omit<ComplianceTrendDataPoint, "isCurrent">[] = [
  {
    month: "May 2026",
    shortMonth: "May",
    complianceRate: 87.2,
    auditedVendors: 138,
    compliantCount: 120,
    holdsCount: 12,
    expiringCount: 6,
  },
  {
    month: "Jun 2026",
    shortMonth: "Jun",
    complianceRate: 89.1,
    auditedVendors: 140,
    compliantCount: 125,
    holdsCount: 9,
    expiringCount: 9,
  },
  {
    month: "Jul 2026",
    shortMonth: "Jul",
    complianceRate: 91.5,
    auditedVendors: 142,
    compliantCount: 130,
    holdsCount: 7,
    expiringCount: 7,
  },
  {
    month: "Aug 2026",
    shortMonth: "Aug",
    complianceRate: 90.1,
    auditedVendors: 145,
    compliantCount: 131,
    holdsCount: 8,
    expiringCount: 10,
  },
  {
    month: "Sep 2026",
    shortMonth: "Sep",
    complianceRate: 92.4,
    auditedVendors: 146,
    compliantCount: 135,
    holdsCount: 6,
    expiringCount: 8,
  },
];

const TARGET_SLA_PERCENTAGE = 90.0;

// Hydration-safe client-detection hook using React 19 recommended useSyncExternalStore
const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

// Module-level custom tooltip component (prevents recreating components during render)
interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ComplianceTrendDataPoint }>;
  isDarkMode: boolean;
  touchDismissed?: boolean;
}

function TrendTooltip({ active, payload, isDarkMode, touchDismissed }: CustomTooltipProps) {
  if (touchDismissed || !active || !payload || payload.length === 0) return null;
  const data = payload[0].payload;
  const isTargetMet = data.complianceRate >= TARGET_SLA_PERCENTAGE;
  const slaDelta = Number((data.complianceRate - TARGET_SLA_PERCENTAGE).toFixed(1));
  const share = (count: number) =>
    data.auditedVendors > 0 ? Math.round((count / data.auditedVendors) * 100) : 0;

  return (
    <div
      className={cn(
        "p-2 sm:p-2.5 rounded-lg border shadow-xl text-xs font-sans min-w-[186px] max-w-[232px] sm:min-w-[224px] pointer-events-none select-none transition-all duration-150 backdrop-blur-md",
        isDarkMode
          ? "bg-neutral-950/95 border-neutral-800 text-zinc-100 shadow-black/80"
          : "bg-white/95 border-slate-200 text-slate-900 shadow-slate-300/50"
      )}
    >
      {/* Header: Month & Live Badge & Bold Rate */}
      <div className="flex items-center justify-between gap-1 pb-1.5 mb-1.5 border-b border-slate-200/80 dark:border-neutral-800/80">
        <div className="flex items-center gap-1 min-w-0">
          <Calendar className="w-3 h-3 text-slate-400 dark:text-neutral-500 shrink-0" />
          <span className="font-semibold text-xs text-slate-800 dark:text-zinc-100 truncate">
            {data.shortMonth || data.month}
          </span>
          {data.isCurrent && (
            <span className="text-[9px] font-mono font-bold px-1 py-0.2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 shrink-0">
              LIVE
            </span>
          )}
        </div>
        <span className="font-mono font-bold tabular-nums text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 shrink-0">
          {data.complianceRate}%
        </span>
      </div>

      {/* Compact Metrics Grid */}
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 font-mono text-[10px] sm:text-[11px] tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-neutral-400">Clear:</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            {data.compliantCount} ({share(data.compliantCount)}%)
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-neutral-400">Holds:</span>
          <span className={cn("font-semibold", data.holdsCount > 0 ? "text-rose-500 font-bold" : "text-slate-400")}>
            {data.holdsCount}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-neutral-400">Expiring:</span>
          <span className="font-semibold text-amber-500">
            {data.expiringCount}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-neutral-400">Total:</span>
          <span className="text-slate-700 dark:text-zinc-300 font-medium">
            {data.auditedVendors}
          </span>
        </div>
      </div>

      {/* Target Status Footnote */}
      <div className="mt-1.5 pt-1 border-t border-slate-100 dark:border-neutral-900 text-[9px] sm:text-[10px] font-mono tabular-nums flex items-center justify-between">
        <span className="text-slate-400 dark:text-neutral-500">Target {TARGET_SLA_PERCENTAGE}%</span>
        <span className={cn("font-medium", isTargetMet ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500")}>
          {isTargetMet ? `Met (+${slaDelta}%)` : `Gap (${slaDelta}%)`}
        </span>
      </div>
    </div>
  );
}

export const ComplianceTrendChart: React.FC<ComplianceTrendChartProps> = ({
  currentComplianceRate,
  currentTotalVendors,
  currentCompliantCount,
  currentHoldCount,
  currentExpiringCount,
  isDarkMode,
}) => {
  const isMounted = useIsClient();
  const [isExpanded, setIsExpanded] = useState(false);
  const [chartMode, setChartMode] = useState<"rate" | "breakdown">("rate");
  const [showTargetLine, setShowTargetLine] = useState(true);

  // Phone Hover Interaction: show tooltip on touch/scrub, close immediately on touchend
  const [touchDismissed, setTouchDismissed] = useState<boolean>(false);
  const touchTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleTouchStart = () => {
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    setTouchDismissed(false);
  };

  const handleTouchEnd = () => {
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    touchTimerRef.current = setTimeout(() => {
      setTouchDismissed(true);
    }, 100);
  };

  // Construct 6-month historical series merging static verified archive with dynamic live month
  const trendData: ComplianceTrendDataPoint[] = useMemo(() => {
    const liveRate =
      currentTotalVendors > 0
        ? Math.round((currentCompliantCount / currentTotalVendors) * 1000) / 10
        : currentComplianceRate;

    const currentMonthPoint: ComplianceTrendDataPoint = {
      month: "Oct 2026 (Live)",
      shortMonth: "Oct (Live)",
      complianceRate: liveRate,
      auditedVendors: currentTotalVendors,
      compliantCount: currentCompliantCount,
      holdsCount: currentHoldCount,
      expiringCount: currentExpiringCount,
      isCurrent: true,
    };

    return [...HISTORICAL_BASE, currentMonthPoint];
  }, [
    currentComplianceRate,
    currentTotalVendors,
    currentCompliantCount,
    currentHoldCount,
    currentExpiringCount,
  ]);

  // Metric aggregates
  const firstMonthRate = trendData[0]?.complianceRate ?? 87.2;
  const latestMonthRate = trendData[trendData.length - 1]?.complianceRate ?? 88.5;
  const deltaFromStart = Math.round((latestMonthRate - firstMonthRate) * 10) / 10;
  const averageRate =
    Math.round(
      (trendData.reduce((acc, curr) => acc + curr.complianceRate, 0) /
        trendData.length) *
        10
    ) / 10;
  const peakRate = Math.max(...trendData.map((d) => d.complianceRate));
  const isTargetAchieved = latestMonthRate >= TARGET_SLA_PERCENTAGE;

  return (
    <section
      aria-label="Historical Compliance Trend Analysis"
      className={cn(
        "glass-box overflow-hidden mb-3 sm:mb-6 transition-shadow duration-200 ease-in-out",
        !isExpanded && "shadow-xs"
      )}
    >
      {/* 1. Header Bar with Metrics Summary & View Controls */}
      <div className="p-3 sm:p-3.5">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Interactive Header Trigger (tap anywhere on mobile header to toggle) */}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <div
              className={cn(
                "w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center border shrink-0 transition-all duration-200 ease-in-out",
                "bg-emerald-50 border-emerald-200 text-emerald-700 group-hover:border-emerald-400 dark:bg-neutral-900 dark:border-neutral-800 dark:text-emerald-400 dark:group-hover:border-emerald-500/40"
              )}
            >
              <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-zinc-100 transition-colors duration-200 whitespace-nowrap">
                  Compliance Trend
                  <span className="hidden sm:inline"> Analysis</span>
                </h3>

                {/* Inline Delta Badge (compact, single line on mobile) */}
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold transition-all duration-200 shrink-0",
                    deltaFromStart >= 0
                      ? "bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-400"
                      : "bg-rose-50 border border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-400"
                  )}
                >
                  {deltaFromStart >= 0 ? "+" : ""}{deltaFromStart}%
                  <span className="hidden sm:inline text-[9px] font-normal opacity-80"> vs May</span>
                </span>

                {/* 6-Month Window: Hidden on mobile collapsed view to avoid multi-line wrap */}
                <span className="hidden sm:inline-block text-[10px] font-mono font-medium px-1.5 py-0.5 rounded border border-slate-200 dark:border-neutral-800 bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-400 shrink-0 whitespace-nowrap transition-colors duration-200">
                  6-Month Window
                </span>
              </div>

              {/* Subtitle: hidden when collapsed on mobile to keep vertical footprint minimal */}
              <p
                className={cn(
                  "text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 transition-colors duration-200 truncate",
                  !isExpanded ? "hidden sm:block" : "block"
                )}
              >
                Historical insurance & W-9 audit clearance across enterprise accounts
              </p>
            </div>
          </button>

          {/* Right Controls: Desktop KPI badges + Expand/Collapse trigger */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Desktop Mode Switcher (visible on desktop md+) */}
            <div className="hidden md:flex items-center rounded-lg border border-slate-200 dark:border-neutral-800 p-0.5 bg-slate-100 dark:bg-neutral-900 transition-colors duration-200">
              <button
                type="button"
                onClick={() => setChartMode("rate")}
                className={cn(
                  "px-2.5 py-1 text-[11px] font-medium rounded-md transition-all duration-200 ease-in-out cursor-pointer flex items-center gap-1",
                  chartMode === "rate"
                    ? "bg-white text-slate-900 dark:bg-neutral-950 dark:text-white shadow-2xs font-semibold"
                    : "text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <Percent className="w-3 h-3" />
                <span>Rate %</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode("breakdown")}
                className={cn(
                  "px-2.5 py-1 text-[11px] font-medium rounded-md transition-all duration-200 ease-in-out cursor-pointer flex items-center gap-1",
                  chartMode === "breakdown"
                    ? "bg-white text-slate-900 dark:bg-neutral-950 dark:text-white shadow-2xs font-semibold"
                    : "text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <Layers className="w-3 h-3" />
                <span>Volumes</span>
              </button>
            </div>

            {/* Expand / Collapse Button with Label */}
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              title={isExpanded ? "Collapse Trend Chart" : "Expand Trend Chart"}
              className="flex items-center gap-1 text-[11px] font-medium px-2 py-1 sm:px-2.5 sm:py-1 rounded-md border border-slate-200 dark:border-neutral-800 bg-white/70 dark:bg-neutral-900/70 text-slate-700 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0 transition-colors duration-200"
            >
              <span>{isExpanded ? "Hide" : "Trend"}</span>
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile controls when expanded (Rate % vs Volumes toggle in expanded header) */}
        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              key="trend-mobile-controls"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden md:hidden"
            >
              <div className="flex items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-slate-100 dark:border-neutral-800/80 text-xs">
                <span className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                  6-Month Window
                </span>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-neutral-800 p-0.5 bg-slate-100 dark:bg-neutral-900">
                  <button
                    type="button"
                    onClick={() => setChartMode("rate")}
                    className={cn(
                      "px-2 py-0.5 text-[10px] font-medium rounded transition-all cursor-pointer flex items-center gap-1",
                      chartMode === "rate"
                        ? "bg-white text-slate-900 dark:bg-neutral-950 dark:text-white font-semibold"
                        : "text-slate-500 dark:text-neutral-400"
                    )}
                  >
                    <Percent className="w-2.5 h-2.5" />
                    <span>Rate %</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("breakdown")}
                    className={cn(
                      "px-2 py-0.5 text-[10px] font-medium rounded transition-all cursor-pointer flex items-center gap-1",
                      chartMode === "breakdown"
                        ? "bg-white text-slate-900 dark:bg-neutral-950 dark:text-white font-semibold"
                        : "text-slate-500 dark:text-neutral-400"
                    )}
                  >
                    <Layers className="w-2.5 h-2.5" />
                    <span>Volumes</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 2. Collapsible Chart Canvas */}
      <motion.div
        initial={false}
        animate={{
          height: isExpanded ? "auto" : 0,
          opacity: isExpanded ? 1 : 0,
        }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        aria-hidden={!isExpanded}
        className={cn("overflow-hidden", !isExpanded && "pointer-events-none")}
      >
        <div className="border-t border-slate-200 dark:border-neutral-800 p-3.5 sm:p-5">
          {/* Chart Subtitle & Benchmark Target Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 text-xs">
            <div className="flex items-center gap-2 text-slate-500 dark:text-neutral-400 text-[11px]">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                {chartMode === "rate"
                  ? "Continuous compliance percentage tracked from May 2026 to October 2026 active ledger."
                  : "Audited account breakdown: Verified Compliant vs Payment Hold vs Expiring Policies."}
              </span>
            </div>

            {chartMode === "rate" && (
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  tabIndex={isExpanded ? 0 : -1}
                  onClick={() => setShowTargetLine(!showTargetLine)}
                  className={cn(
                    "text-[11px] font-mono px-2 py-0.5 rounded border transition-colors duration-200 ease-in-out cursor-pointer flex items-center gap-1.5",
                    showTargetLine
                      ? "bg-slate-100 border-slate-300 text-slate-800 dark:bg-neutral-900 dark:border-neutral-700 dark:text-zinc-200"
                      : "border-transparent text-slate-400 dark:text-neutral-600 hover:text-slate-600 dark:hover:text-neutral-400"
                  )}
                >
                  <span
                    className={cn(
                      "w-2 h-0.5 rounded-full transition-colors duration-200",
                      showTargetLine ? "bg-amber-500" : "bg-slate-400 dark:bg-neutral-600"
                    )}
                  />
                  <span>Target SLA (90%)</span>
                </button>
              </div>
            )}
          </div>

          {/* Recharts Container with SSR guard & Phone Hover Touch Handlers */}
          <div
            className="w-full h-48 sm:h-64 font-mono text-[11px] touch-pan-x"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onMouseEnter={() => setTouchDismissed(false)}
            onMouseMove={() => {
              if (touchDismissed) setTouchDismissed(false);
            }}
          >
            {isMounted ? (
              chartMode === "rate" ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={trendData}
                    margin={{ top: 12, right: 12, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="complianceGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={isDarkMode ? "#262626" : "#e2e8f0"}
                    />
                    <XAxis
                      dataKey="shortMonth"
                      tickLine={false}
                      axisLine={{ stroke: isDarkMode ? "#262626" : "#e2e8f0" }}
                      tick={{ fill: isDarkMode ? "#a3a3a3" : "#64748b", fontSize: 11 }}
                    />
                    <YAxis
                      domain={[80, 100]}
                      ticks={[80, 85, 90, 95, 100]}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `${val}%`}
                      tick={{ fill: isDarkMode ? "#a3a3a3" : "#64748b", fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{
                        stroke: isDarkMode ? "#52525b" : "#94a3b8",
                        strokeWidth: 1,
                        strokeDasharray: "3 3",
                      }}
                      wrapperStyle={{ outline: "none", zIndex: 30 }}
                      content={(props) => (
                        <TrendTooltip
                          active={props.active}
                          payload={props.payload as unknown as Array<{ payload: ComplianceTrendDataPoint }>}
                          isDarkMode={isDarkMode}
                          touchDismissed={touchDismissed}
                        />
                      )}
                    />
                    {showTargetLine && (
                      <ReferenceLine
                        y={TARGET_SLA_PERCENTAGE}
                        stroke="#f59e0b"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                        label={{
                          value: "90% SLA Target",
                          position: "insideTopRight",
                          fill: isDarkMode ? "#fbbf24" : "#d97706",
                          fontSize: 10,
                          fontWeight: 600,
                        }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="complianceRate"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#complianceGradient)"
                      animationDuration={400}
                      animationEasing="ease-out"
                      activeDot={{
                        r: 5,
                        stroke: isDarkMode ? "#000000" : "#ffffff",
                        strokeWidth: 2,
                        fill: "#10b981",
                      }}
                      dot={{
                        r: 3,
                        fill: "#10b981",
                        stroke: isDarkMode ? "#0a0a0a" : "#ffffff",
                        strokeWidth: 1.5,
                      }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={trendData}
                    margin={{ top: 12, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={isDarkMode ? "#262626" : "#e2e8f0"}
                    />
                    <XAxis
                      dataKey="shortMonth"
                      tickLine={false}
                      axisLine={{ stroke: isDarkMode ? "#262626" : "#e2e8f0" }}
                      tick={{ fill: isDarkMode ? "#a3a3a3" : "#64748b", fontSize: 11 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: isDarkMode ? "#a3a3a3" : "#64748b", fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{
                        fill: isDarkMode ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.05)",
                      }}
                      wrapperStyle={{ outline: "none", zIndex: 30 }}
                      content={(props) => (
                        <TrendTooltip
                          active={props.active}
                          payload={props.payload as unknown as Array<{ payload: ComplianceTrendDataPoint }>}
                          isDarkMode={isDarkMode}
                          touchDismissed={touchDismissed}
                        />
                      )}
                    />
                    <Bar
                      dataKey="compliantCount"
                      name="Verified Compliant"
                      stackId="a"
                      fill="#10b981"
                      radius={[0, 0, 0, 0]}
                      animationDuration={400}
                    />
                    <Bar
                      dataKey="expiringCount"
                      name="Expiring Soon"
                      stackId="a"
                      fill="#f59e0b"
                      radius={[0, 0, 0, 0]}
                      animationDuration={400}
                    />
                    <Bar
                      dataKey="holdsCount"
                      name="Payment Hold"
                      stackId="a"
                      fill="#ef4444"
                      radius={[3, 3, 0, 0]}
                      animationDuration={400}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 dark:text-neutral-500">
                <span>Rendering compliance telemetry...</span>
              </div>
            )}
          </div>

          {/* 3. Footer Audit Digest Details */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-neutral-900 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs transition-colors duration-200 ease-in-out">
            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-neutral-500 transition-colors duration-200">
                Peak Rate
              </span>
              <div className="font-mono font-bold text-slate-900 dark:text-zinc-100 transition-colors duration-200">
                {peakRate}% <span className="text-[10px] text-slate-400 dark:text-neutral-500 font-normal transition-colors duration-200">(Sep)</span>
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-neutral-500 transition-colors duration-200">
                6M Net Clearance
              </span>
              <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400 transition-colors duration-200">
                +{deltaFromStart}% <span className="text-[10px] text-slate-400 dark:text-neutral-500 font-normal transition-colors duration-200">(+13 accounts)</span>
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-neutral-500 transition-colors duration-200">
                Hold Resolution
              </span>
              <div className="font-mono font-bold text-slate-900 dark:text-zinc-100 transition-colors duration-200">
                1.8 days <span className="text-[10px] text-slate-400 dark:text-neutral-500 font-normal transition-colors duration-200">(Avg turnaround)</span>
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-neutral-500 transition-colors duration-200">
                Underwriter Audit
              </span>
              <div className="font-mono font-semibold text-slate-700 dark:text-neutral-300 flex items-center gap-1 transition-colors duration-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Verified Clean</span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
};

