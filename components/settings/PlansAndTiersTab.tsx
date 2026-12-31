"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Lock,
  SlidersHorizontal,
  FlaskConical,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  APP_MODES,
  FEATURE_GROUPS,
  PLAN_TIERS,
  TIER_FEATURE_MATRIX,
  getAppModeMeta,
  type AppMode,
  type CellAccess,
  type FeatureReadiness,
  type PlanTierId,
} from "@/lib/tiers";

function AccessBadge({ access, compact = false }: { access: CellAccess; compact?: boolean }) {
  if (access.state === "included") {
    return (
      <div className={cn("flex flex-col items-center gap-0.5", compact && "items-end")}>
        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium">
          <Check className="w-3.5 h-3.5 shrink-0" />
          {compact && <span>Included</span>}
        </span>
        {access.note && (
          <span className="text-[10px] text-slate-500 dark:text-zinc-400 leading-tight text-center">
            {access.note}
          </span>
        )}
      </div>
    );
  }

  if (access.state === "limited") {
    return (
      <div className={cn("flex flex-col items-center gap-0.5", compact && "items-end")}>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[10px] font-medium whitespace-nowrap">
          <SlidersHorizontal className="w-2.5 h-2.5 shrink-0" />
          <span>{access.note ?? "Limited"}</span>
        </span>
      </div>
    );
  }

  if (access.state === "demo") {
    return (
      <div className={cn("flex flex-col items-center gap-0.5", compact && "items-end")}>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/25 text-sky-700 dark:text-sky-300 text-[10px] font-medium whitespace-nowrap">
          <FlaskConical className="w-2.5 h-2.5 shrink-0" />
          <span>{access.note ?? "Demo"}</span>
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col items-center gap-0.5", compact && "items-end")}>
      <span className="inline-flex items-center gap-1 text-slate-400 dark:text-zinc-500 text-[11px]">
        <Lock className="w-3 h-3 shrink-0" />
        {compact && <span>Locked</span>}
      </span>
      {access.note && (
        <span className="text-[10px] text-slate-400 dark:text-zinc-500 leading-tight text-center">
          {access.note}
        </span>
      )}
    </div>
  );
}

function ReadinessPill({ readiness }: { readiness: FeatureReadiness }) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0 whitespace-nowrap",
        readiness === "live" &&
          "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400",
        readiness === "partial" &&
          "bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300",
        readiness === "planned" &&
          "bg-slate-500/10 border-slate-400/25 text-slate-600 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400"
      )}
    >
      {readiness === "live" ? "Live" : readiness === "partial" ? "Partial" : "Planned"}
    </span>
  );
}

export function PlansAndTiersTab() {
  const [previewMode, setPreviewMode] = useState<AppMode>("enterprise");
  const [viewMode, setViewMode] = useState<"audit" | "client">("audit");
  const activeModeMeta = getAppModeMeta(previewMode);
  const activeTierId: PlanTierId = activeModeMeta.mapsToTier;

  const groupedRows = useMemo(
    () =>
      FEATURE_GROUPS.map((group) => ({
        group,
        rows: TIER_FEATURE_MATRIX.filter((row) => row.group === group),
      })),
    []
  );

  const readinessSummary = useMemo(() => {
    let live = 0;
    let partial = 0;
    let planned = 0;
    for (const row of TIER_FEATURE_MATRIX) {
      if (row.readiness === "live") live++;
      else if (row.readiness === "partial") partial++;
      else planned++;
    }
    return { live, partial, planned };
  }, []);

  const handleSelectTierCard = (tierId: PlanTierId) => {
    setPreviewMode(tierId);
  };

  return (
    <div className="space-y-5">
      {/* Compact Header Label (< 1024px) */}
      <div className="lg:hidden space-y-1">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
          Plans & Tiers
        </h4>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Mock preview of module entitlements across Taldra deployment modes.
        </p>
      </div>

      {/* Preview Notice & Mode Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-[#121318] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[10px] font-semibold shrink-0">
              <Info className="w-3 h-3" />
              Mock Preview
            </span>
            <span className="text-xs text-slate-600 dark:text-zinc-400 truncate">
              No locks are enforced yet — previewing <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">{previewMode}</span>
            </span>
          </div>

          {/* Client View vs Build Audit Switcher */}
          <div
            role="group"
            aria-label="Tier matrix detail view"
            className="inline-flex items-center p-0.5 rounded-full bg-white dark:bg-[#17181f] border border-slate-200 dark:border-zinc-800 shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode("client")}
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                viewMode === "client"
                  ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
              )}
            >
              Client View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("audit")}
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                viewMode === "audit"
                  ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
              )}
            >
              Build Audit
            </button>
          </div>
        </div>

        {/* AppMode Pills */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {APP_MODES.map((mode) => {
              const isActive = mode.id === previewMode;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPreviewMode(mode.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-mono font-medium border transition-colors cursor-pointer whitespace-nowrap",
                    isActive
                      ? "bg-slate-900 text-white border-slate-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold"
                      : "bg-white dark:bg-[#17181f] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 hover:text-slate-900 dark:hover:text-zinc-100"
                  )}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            {activeModeMeta.description}{" "}
            {viewMode === "audit" && (
              <span className="font-mono text-slate-600 dark:text-zinc-300">
                ({readinessSummary.live} live, {readinessSummary.partial} partial, {readinessSummary.planned} planned)
              </span>
            )}
          </p>
        </div>
      </div>

      {/* 4-Tier Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {PLAN_TIERS.map((tier) => {
          const isSelected = tier.id === activeTierId;
          const includedCount = TIER_FEATURE_MATRIX.filter(
            (r) => r.access[tier.id].state === "included"
          ).length;

          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => handleSelectTierCard(tier.id)}
              className={cn(
                "text-left rounded-2xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3",
                isSelected
                  ? "bg-white dark:bg-[#1f2029] border-slate-900 dark:border-zinc-100 ring-1 ring-slate-900/15 dark:ring-zinc-100/20 shadow-sm"
                  : "bg-white/70 dark:bg-[#16171d] border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700"
              )}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                      {tier.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {tier.subtitle}
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 shrink-0">
                      Active
                    </span>
                  ) : tier.badge ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 shrink-0">
                      {tier.badge}
                    </span>
                  ) : null}
                </div>

                <div className="text-xl font-bold tracking-tight font-mono tabular-nums text-slate-900 dark:text-white">
                  {tier.priceLabel}
                </div>

                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-400">
                  {tier.description}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-200/70 dark:border-zinc-800/80 flex items-center justify-between text-[11px]">
                <span className="text-slate-500 dark:text-zinc-400">Full modules</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-zinc-100">
                  {includedCount} / {TIER_FEATURE_MATRIX.length}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Desktop Comparison Matrix */}
      <div className="hidden md:block rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121318] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#16171d]">
                <th className="py-3 px-4 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 w-[38%]">
                  Feature / Module
                </th>
                {PLAN_TIERS.map((tier) => {
                  const isColActive = tier.id === activeTierId;
                  return (
                    <th
                      key={tier.id}
                      className={cn(
                        "py-3 px-3 text-center w-[15.5%] transition-colors",
                        isColActive && "bg-slate-900/5 dark:bg-white/5"
                      )}
                    >
                      <div className="font-mono text-[11px] font-bold text-slate-900 dark:text-zinc-100">
                        {tier.name}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {tier.priceLabel}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {groupedRows.map(({ group, rows }) => (
                <React.Fragment key={group}>
                  <tr className="border-y border-slate-200/80 dark:border-zinc-800/80 bg-slate-100/60 dark:bg-[#17181f]">
                    <td
                      colSpan={5}
                      className="py-1.5 px-4 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400"
                    >
                      {group}
                    </td>
                  </tr>
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0 border-slate-200/60 dark:border-zinc-800/60 hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-2.5 px-4 align-top">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-medium text-slate-900 dark:text-zinc-100">
                            {row.feature}
                          </span>
                          {viewMode === "audit" && (
                            <ReadinessPill readiness={row.readiness} />
                          )}
                        </div>
                        {viewMode === "audit" && (
                          <div className="mt-0.5 space-y-0.5">
                            <div className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 truncate">
                              {row.surface}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                              {row.readinessNote}
                            </div>
                          </div>
                        )}
                      </td>
                      {PLAN_TIERS.map((tier) => {
                        const isColActive = tier.id === activeTierId;
                        return (
                          <td
                            key={tier.id}
                            className={cn(
                              "py-2.5 px-2.5 align-middle text-center transition-colors",
                              isColActive && "bg-slate-900/5 dark:bg-white/5"
                            )}
                          >
                            <AccessBadge access={row.access[tier.id]} />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Stacked Feature List (for active preview tier) */}
      <div className="md:hidden space-y-3">
        {groupedRows.map(({ group, rows }) => (
          <div
            key={group}
            className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121318] overflow-hidden"
          >
            <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-zinc-800/80 bg-slate-50 dark:bg-[#16171d] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {group}
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-zinc-800/60">
              {rows.map((row) => (
                <div
                  key={row.id}
                  className="px-3.5 py-2.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-slate-900 dark:text-zinc-100">
                        {row.feature}
                      </span>
                      {viewMode === "audit" && (
                        <ReadinessPill readiness={row.readiness} />
                      )}
                    </div>
                    {viewMode === "audit" && (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                        {row.readinessNote}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 pt-0.5">
                    <AccessBadge access={row.access[activeTierId]} compact />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Footer Note */}
      <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
        Prepared for future <span className="font-mono">lib/tiers.ts</span> entitlement gating across client deployments. Changing the preview mode above only highlights tiers locally and does not disable any app features.
      </p>
    </div>
  );
}
