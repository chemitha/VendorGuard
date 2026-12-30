"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Eye, Mail, Lock, Unlock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Vendor, Document } from "@/types/compliance";
import { AsciiSkeleton } from "@/components/ui/AsciiReveal";

export interface VendorMobileCardsProps {
  vendors: Vendor[];
  isLoading: boolean;
  selectedVendorIds: Set<string>;
  onToggleSelectRow: (vendorId: string) => void;
  onSelectVendor: (vendor: Vendor) => void;
  onViewDoc: (vendor: Vendor, doc: Document) => void;
  onOpenNotice: (vendor: Vendor, docType: string) => void;
  onToggleHold: (vendorId: string) => void;
  filterKey?: string;
  isDarkMode?: boolean;
}

export function VendorMobileCards({
  vendors,
  isLoading,
  selectedVendorIds,
  onToggleSelectRow,
  onSelectVendor,
  onViewDoc,
  onOpenNotice,
  onToggleHold,
  filterKey = "ALL",
  isDarkMode = false,
}: VendorMobileCardsProps) {
  const shouldReduceMotion = useReducedMotion();
  const getCOIDoc = (v: Vendor) => v.documents.find((d) => d.type === "COI");
  const getW9Doc = (v: Vendor) => v.documents.find((d) => d.type === "W9");

  if (isLoading) {
    return (
      <div className="md:hidden divide-y divide-zinc-800/40 p-3 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={`mob-sk-${i}`} className="pt-3 first:pt-0 space-y-2">
            <AsciiSkeleton lines={1} widths={["75%"]} variant="braille" />
            <AsciiSkeleton lines={2} widths={["50%", "90%"]} variant="braille" />
          </div>
        ))}
      </div>
    );
  }

  if (vendors.length === 0) {
    return (
      <div className="md:hidden py-12 text-center text-zinc-500 text-xs font-mono">
        No vendors found matching the current filter.
      </div>
    );
  }

  return (
    <div className="md:hidden divide-y divide-zinc-800/30 dark:divide-zinc-800/50">
      {vendors.map((v, rowIdx) => {
        const w9 = getW9Doc(v);
        const coi = getCOIDoc(v);
        const isSelected = selectedVendorIds.has(v.id);
        const isHold = v.paymentStatus === "HOLD";
        const isExpiring = v.complianceStatus === "EXPIRING_SOON";
        const w9Defect =
          !w9 ||
          w9.status === "INCOMPLETE" ||
          w9.status === "ACTION_REQUIRED" ||
          !w9.extractedData?.taxIdOrEin ||
          w9.extractedData?.isSigned === false;
        const coiDefect =
          !coi ||
          coi.status === "EXPIRED" ||
          coi.status === "INCOMPLETE" ||
          coi.status === "ACTION_REQUIRED";

        const noticeLabel =
          w9Defect && !coiDefect
            ? "Request W-9"
            : isExpiring && !isHold
            ? "Send Notice"
            : "Draft Notice";
        const noticeDocType = w9Defect
          ? "IRS Form W-9"
          : "ACORD 25 Certificate of Insurance";

        return (
          <div
            key={`mob-${v.id}`}
            onClick={() => onSelectVendor(v)}
            className={cn(
              "p-3.5 space-y-2 transition-colors cursor-pointer",
              isSelected && "bg-black/[0.03] dark:bg-white/[0.04]",
              isHold && "bg-red-50/20 dark:bg-red-950/10"
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleSelectRow(v.id)}
                  className="rounded border-zinc-700 text-zinc-100 focus:ring-0 cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <h4 className="font-semibold text-xs text-slate-900 dark:text-zinc-100 truncate">
                    {v.name}
                  </h4>
                  <p className="text-[11px] font-mono text-zinc-400 truncate">
                    {v.contactEmail}
                  </p>
                </div>
              </div>
              <motion.span
                key={`${filterKey}-${v.complianceStatus}`}
                initial={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 4, scale: 0.94 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: shouldReduceMotion ? 0.12 : 0.24,
                  delay: shouldReduceMotion ? 0 : Math.min(rowIdx * 0.02, 0.14),
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={cn(
                  "shrink-0 inline-flex items-center justify-center",
                  (v.complianceStatus === "COMPLIANT" || v.complianceStatus === "VERIFIED") && "chip-ok",
                  v.complianceStatus === "EXPIRING_SOON" && "chip-warn",
                  (v.complianceStatus === "EXPIRED" ||
                    v.complianceStatus === "INCOMPLETE" ||
                    v.complianceStatus === "ACTION_REQUIRED") &&
                    "chip-danger"
                )}
              >
                {v.complianceStatus}
              </motion.span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1">
              <div>
                <span className="text-zinc-500 block text-[10px]">COI Coverage</span>
                {coi ? (
                  <span className="font-semibold text-slate-700 dark:text-zinc-300">
                    {coi.extractedData?.coverageLabel || "$2M GL"}
                  </span>
                ) : (
                  <span className="text-rose-500 font-semibold">Missing</span>
                )}
              </div>
              <div>
                <span className="text-zinc-500 block text-[10px]">Payment Status</span>
                <span className={isHold ? "text-rose-500 font-bold" : "text-emerald-500"}>
                  {v.paymentTerms} {isHold && "(HOLD)"}
                </span>
              </div>
            </div>

            <div
              onClick={(e) => e.stopPropagation()}
              className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-slate-200/80 dark:border-zinc-800/40"
            >
              {coi && (
                <button
                  type="button"
                  onClick={() => onViewDoc(v, coi)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-zinc-800/80 dark:hover:bg-zinc-700 dark:text-zinc-200 flex items-center gap-1 border border-slate-200 dark:border-zinc-700/60 transition-colors shadow-2xs cursor-pointer"
                >
                  <Eye className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                  <span>Inspect</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenNotice(v, noticeDocType)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 border transition-colors shadow-2xs cursor-pointer",
                  isHold || coiDefect || w9Defect
                    ? "border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
                    : isExpiring
                    ? "border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-zinc-800/80 dark:hover:bg-zinc-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700/60"
                )}
              >
                <Mail className="w-3 h-3 shrink-0" />
                <span>{noticeLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleHold(v.id)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-zinc-800/80 dark:hover:bg-zinc-700 dark:text-zinc-200 flex items-center gap-1 border border-slate-200 dark:border-zinc-700/60 transition-colors shadow-2xs cursor-pointer"
              >
                {isHold ? (
                  <Unlock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Lock className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                )}
                <span>{isHold ? "Release" : "Hold"}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

