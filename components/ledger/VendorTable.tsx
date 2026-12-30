"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  FileText,
  Mail,
  MoreHorizontal,
  Eye,
  Lock,
  Unlock,
  Copy,
  PanelRightOpen,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Vendor,
  Document,
  VendorSortConfig,
  VendorSortKey,
} from "@/types/compliance";
import { AsciiSkeleton } from "@/components/ui/AsciiReveal";
import { Tooltip } from "@/components/ui/Tooltip";

export interface VendorTableProps {
  vendors: Vendor[];
  isLoading: boolean;
  selectedVendorIds: Set<string>;
  sortConfig?: VendorSortConfig | null;
  onSortChange?: (key: VendorSortKey) => void;
  onToggleSelectAll: () => void;
  onToggleSelectRow: (vendorId: string) => void;
  onSelectVendor: (vendor: Vendor) => void;
  onViewDoc: (vendor: Vendor, doc: Document) => void;
  onOpenNotice: (vendor: Vendor, docType: string) => void;
  onToggleHold: (vendorId: string) => void;
  onNotify: (title: string, message: string, type?: "info" | "success" | "warning" | "error") => void;
  filterKey?: string;
  isDarkMode?: boolean;
}

export function VendorTable({
  vendors,
  isLoading,
  selectedVendorIds,
  sortConfig = null,
  onSortChange,
  onToggleSelectAll,
  onToggleSelectRow,
  onSelectVendor,
  onViewDoc,
  onOpenNotice,
  onToggleHold,
  onNotify,
  filterKey = "ALL",
  isDarkMode = false,
}: VendorTableProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeRowMenuId, setActiveRowMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeRowMenuId) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setActiveRowMenuId(null);
      }
    };
    window.addEventListener("mousedown", handleOutsideClick);
    return () => window.removeEventListener("mousedown", handleOutsideClick);
  }, [activeRowMenuId]);

  const getCOIDoc = (v: Vendor) => v.documents.find((d) => d.type === "COI");
  const getW9Doc = (v: Vendor) => v.documents.find((d) => d.type === "W9");

  const getRowActionConfig = (v: Vendor, w9?: Document, coi?: Document) => {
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

    if (w9Defect && !coiDefect) {
      return {
        kind: "notice" as const,
        label: "Request W-9",
        docType: "IRS Form W-9",
        tone: "danger" as const,
      };
    }
    if (
      isHold ||
      v.complianceStatus === "EXPIRED" ||
      v.complianceStatus === "ACTION_REQUIRED" ||
      v.complianceStatus === "INCOMPLETE"
    ) {
      return {
        kind: "notice" as const,
        label: "Draft Notice",
        docType: w9Defect ? "IRS Form W-9" : "ACORD 25 Certificate of Insurance",
        tone: "danger" as const,
      };
    }
    if (isExpiring) {
      return {
        kind: "notice" as const,
        label: "Send Notice",
        docType: "ACORD 25 Certificate of Insurance",
        tone: "warn" as const,
      };
    }
    return {
      kind: "inspect" as const,
      label: "Inspect",
      docType: "Compliance Verification",
      tone: "neutral" as const,
    };
  };

  const allSelected =
    vendors.length > 0 && vendors.every((v) => selectedVendorIds.has(v.id));

  const renderSortIndicator = (key: VendorSortKey) => {
    if (sortConfig?.key === key) {
      return sortConfig.direction === "asc" ? (
        <ArrowUp
          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
          aria-hidden="true"
        />
      ) : (
        <ArrowDown
          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
          aria-hidden="true"
        />
      );
    }
    return (
      <ArrowUpDown
        className="w-3 h-3 opacity-35 group-hover:opacity-85 transition-opacity shrink-0"
        aria-hidden="true"
      />
    );
  };

  const getAriaSort = (key: VendorSortKey): "ascending" | "descending" | "none" => {
    if (sortConfig?.key !== key) return "none";
    return sortConfig.direction === "asc" ? "ascending" : "descending";
  };

  return (
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-zinc-800/40 dark:border-zinc-800/60 bg-white/5 dark:bg-white/[0.02] text-slate-500 dark:text-zinc-400 font-mono">
            <th className="py-3 px-3 w-10 text-center">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onToggleSelectAll}
                className="rounded border-zinc-700 text-zinc-100 focus:ring-0 cursor-pointer"
              />
            </th>
            <th
              scope="col"
              aria-sort={getAriaSort("name")}
              className="py-3 px-3 min-w-[160px]"
            >
              <button
                type="button"
                onClick={() => onSortChange?.("name")}
                title="Sort by Vendor Name"
                className={cn(
                  "inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] transition-colors cursor-pointer select-none group rounded px-1 -mx-1 py-0.5",
                  sortConfig?.key === "name"
                    ? "text-slate-900 dark:text-zinc-100"
                    : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                )}
              >
                <span>Vendor Entity</span>
                {renderSortIndicator("name")}
              </button>
            </th>
            <th className="hidden lg:table-cell py-3 px-3 font-semibold uppercase tracking-wider text-[11px]">
              Contact
            </th>
            <th className="hidden sm:table-cell py-3 px-3 font-semibold uppercase tracking-wider text-[11px]">
              Form W-9 / TIN
            </th>
            <th
              scope="col"
              aria-sort={getAriaSort("expirationDate")}
              className="py-3 px-3"
            >
              <button
                type="button"
                onClick={() => onSortChange?.("expirationDate")}
                title="Sort by COI Expiration Date"
                className={cn(
                  "inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] transition-colors cursor-pointer select-none group rounded px-1 -mx-1 py-0.5",
                  sortConfig?.key === "expirationDate"
                    ? "text-slate-900 dark:text-zinc-100"
                    : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                )}
              >
                <span>COI / Expiration</span>
                {renderSortIndicator("expirationDate")}
              </button>
            </th>
            <th className="py-3 px-3 text-right font-semibold uppercase tracking-wider text-[11px]">
              Terms
            </th>
            <th
              scope="col"
              aria-sort={getAriaSort("complianceStatus")}
              className="py-3 px-3 text-center"
            >
              <button
                type="button"
                onClick={() => onSortChange?.("complianceStatus")}
                title="Sort by Compliance Status"
                className={cn(
                  "inline-flex items-center justify-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] transition-colors cursor-pointer select-none group rounded px-1 -mx-1 py-0.5",
                  sortConfig?.key === "complianceStatus"
                    ? "text-slate-900 dark:text-zinc-100"
                    : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                )}
              >
                <span>Compliance</span>
                {renderSortIndicator("complianceStatus")}
              </button>
            </th>
            <th className="py-3 px-3 text-right font-semibold uppercase tracking-wider text-[11px] min-w-[144px]">
              Actions
            </th>
          </tr>
          {/* Progress Bar when loading */}
          {isLoading && (
            <tr>
              <th colSpan={8} className="p-0 border-0 h-0.5 overflow-hidden relative">
                <div className="w-full h-0.5 bg-zinc-800 overflow-hidden relative">
                  <div className="h-full w-full bg-zinc-200 animate-indeterminate rounded-full" />
                </div>
              </th>
            </tr>
          )}
        </thead>
        <tbody className="divide-y divide-zinc-800/30 dark:divide-zinc-800/50">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <tr
                key={`skeleton-${i}`}
                className="h-[46px] border-b border-zinc-800/30 dark:border-zinc-800/50"
              >
                <td className="py-2.5 px-3 text-center">
                  <AsciiSkeleton lines={1} widths={["16px"]} variant="braille" seed={i * 7 + 1} />
                </td>
                <td className="py-2.5 px-3">
                  <AsciiSkeleton lines={1} widths={["140px"]} variant="braille" seed={i * 7 + 2} />
                </td>
                <td className="hidden lg:table-cell py-2.5 px-3">
                  <AsciiSkeleton lines={1} widths={["120px"]} variant="braille" seed={i * 7 + 3} />
                </td>
                <td className="hidden sm:table-cell py-2.5 px-3">
                  <AsciiSkeleton lines={1} widths={["90px"]} variant="braille" seed={i * 7 + 4} />
                </td>
                <td className="py-2.5 px-3">
                  <AsciiSkeleton lines={1} widths={["130px"]} variant="braille" seed={i * 7 + 5} />
                </td>
                <td className="py-2.5 px-3 text-right">
                  <AsciiSkeleton lines={1} widths={["60px"]} variant="braille" seed={i * 7 + 6} />
                </td>
                <td className="py-2.5 px-3 text-center">
                  <AsciiSkeleton lines={1} widths={["80px"]} variant="braille" seed={i * 7 + 7} />
                </td>
                <td className="py-2.5 px-3 text-right">
                  <AsciiSkeleton lines={1} widths={["100px"]} variant="braille" seed={i * 7 + 8} />
                </td>
              </tr>
            ))
          ) : vendors.length === 0 ? (
            <tr>
              <td colSpan={8} className="py-12 text-center text-zinc-500 text-xs font-mono">
                No vendors found matching the current filter.
              </td>
            </tr>
          ) : (
            vendors.map((v, rowIdx) => {
              const w9 = getW9Doc(v);
              const coi = getCOIDoc(v);
              const isSelected = selectedVendorIds.has(v.id);
              const isHold = v.paymentStatus === "HOLD";
              const actionCfg = getRowActionConfig(v, w9, coi);

              return (
                <tr
                  key={v.id}
                  onClick={() => onSelectVendor(v)}
                  className={cn(
                    "transition-colors group cursor-pointer",
                    isSelected
                      ? "bg-black/[0.03] dark:bg-white/[0.04]"
                      : "hover:bg-black/[0.02] dark:hover:bg-white/[0.025]",
                    isHold && "bg-red-50/25 hover:bg-red-50/45 dark:bg-red-950/10 dark:hover:bg-red-950/20"
                  )}
                  title={`Click anywhere on row to inspect ${v.name} dossier`}
                >
                  {/* Checkbox */}
                  <td
                    className="py-2.5 px-3 text-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelectRow(v.id)}
                      className="rounded border-zinc-700 text-zinc-100 focus:ring-0 cursor-pointer"
                    />
                  </td>

                  {/* Vendor Name */}
                  <td className="py-2.5 px-3 font-semibold text-[13px] text-slate-900 dark:text-zinc-100">
                    <span className="transition-colors group-hover:underline">
                      {v.name}
                    </span>
                    <div className="lg:hidden text-[11px] font-mono text-zinc-400 truncate max-w-[160px]">
                      {v.contactEmail}
                    </div>
                  </td>

                  {/* Primary Contact */}
                  <td className="hidden lg:table-cell py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-zinc-400 truncate max-w-[180px]">
                    {v.contactEmail}
                  </td>

                  {/* Form W-9 Status */}
                  <td className="hidden sm:table-cell py-2.5 px-3">
                    {w9 ? (
                      <div className="font-mono text-[11px] flex items-center gap-1.5 text-slate-700 dark:text-zinc-300">
                        <FileText className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                        <span
                          className={
                            !w9.extractedData?.taxIdOrEin
                              ? "text-rose-500 font-medium"
                              : undefined
                          }
                        >
                          {w9.extractedData?.taxIdOrEin || "Missing TIN"}
                        </span>
                      </div>
                    ) : (
                      <span className="text-amber-500 font-mono text-[11px] font-medium">
                        Missing W-9
                      </span>
                    )}
                  </td>

                  {/* COI Coverage */}
                  <td className="py-2.5 px-3">
                    {coi ? (
                      <div className="font-mono text-[11px] text-slate-700 dark:text-zinc-300">
                        <div className="font-semibold">
                          {coi.extractedData?.coverageLabel || "$2,000,000 GL"}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Exp: {coi.extractedData?.expirationDate || "2027-10-15"}
                        </div>
                      </div>
                    ) : (
                      <span className="text-rose-500 font-mono text-[11px] font-medium">
                        Missing COI
                      </span>
                    )}
                  </td>

                  {/* Payment Terms */}
                  <td className="py-2.5 px-3 text-right font-mono text-[11px] text-slate-600 dark:text-zinc-400">
                    <div>{v.paymentTerms}</div>
                    {isHold && (
                      <span className="text-[10px] text-rose-500 font-bold block">
                        HOLD
                      </span>
                    )}
                  </td>

                  {/* Compliance Badge with subtle filter-change entry animation */}
                  <td className="py-2.5 px-3 text-center">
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
                        delay: shouldReduceMotion ? 0 : Math.min(rowIdx * 0.018, 0.14),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={cn(
                        "inline-flex items-center justify-center",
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
                  </td>

                  {/* 3 Critical Always-Visible Icon Actions + Overflow Menu */}
                  <td
                    className="py-2.5 px-3 text-right relative"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      ref={activeRowMenuId === v.id ? menuContainerRef : undefined}
                      className="inline-flex items-center justify-end gap-1"
                    >
                      {/* 1. Inspect (COI scan or Vendor Dossier) */}
                      <Tooltip content={coi ? "Inspect COI scan" : "Open vendor dossier"}>
                        <button
                          type="button"
                          onClick={() => {
                            if (coi) {
                              onViewDoc(v, coi);
                            } else {
                              onSelectVendor(v);
                            }
                          }}
                          aria-label={coi ? `Inspect ${v.name} COI scan` : `Open ${v.name} dossier`}
                          className="w-7 h-7 rounded-full inline-flex items-center justify-center border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-zinc-800 cursor-pointer transition-colors shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </Tooltip>

                      {/* 2. Notice / Draft Notice / Request W-9 */}
                      <Tooltip
                        content={`${actionCfg.kind === "notice" ? actionCfg.label : "Send Notice"} (${v.contactEmail})`}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenNotice(v, actionCfg.docType)}
                          aria-label={`${actionCfg.kind === "notice" ? actionCfg.label : "Send Notice"} for ${v.name}`}
                          className={cn(
                            "w-7 h-7 rounded-full inline-flex items-center justify-center border cursor-pointer transition-colors shrink-0",
                            actionCfg.kind === "notice" && actionCfg.tone === "danger" &&
                              "border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60",
                            actionCfg.kind === "notice" && actionCfg.tone === "warn" &&
                              "border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-950/60",
                            actionCfg.kind !== "notice" &&
                              "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-zinc-800"
                          )}
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                      </Tooltip>

                      {/* 3. Hold / Release */}
                      <Tooltip content={isHold ? "Release payment hold" : "Place on payment hold"}>
                        <button
                          type="button"
                          onClick={() => onToggleHold(v.id)}
                          aria-label={isHold ? `Release payment hold for ${v.name}` : `Place ${v.name} on payment hold`}
                          className={cn(
                            "w-7 h-7 rounded-full inline-flex items-center justify-center border cursor-pointer transition-colors shrink-0",
                            isHold
                              ? "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/60"
                              : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 hover:border-rose-200 hover:text-rose-600 hover:bg-rose-50 dark:hover:border-rose-900/60 dark:hover:text-rose-400 dark:hover:bg-rose-950/40"
                          )}
                        >
                          {isHold ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </Tooltip>

                      {/* Overflow Menu for secondary actions */}
                      <Tooltip content="More actions" align="end">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveRowMenuId(activeRowMenuId === v.id ? null : v.id)
                          }
                          aria-label={`More actions for ${v.name}`}
                          className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-slate-200/80 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </Tooltip>

                      {/* Popover Overflow Menu */}
                      <AnimatePresence>
                        {activeRowMenuId === v.id && (
                          <motion.div
                            key={`row-menu-${v.id}`}
                            initial={{ opacity: 0, scale: 0.97, y: -4 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.97, y: -4 }}
                            transition={{ duration: 0.14, ease: "easeOut" }}
                            className="absolute right-3 top-9 z-30 w-48 origin-top-right rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 shadow-xl py-1 text-left text-xs font-medium text-slate-800 dark:text-zinc-200"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveRowMenuId(null);
                                onSelectVendor(v);
                              }}
                              className="w-full px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <PanelRightOpen className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                              <span>Open Vendor Dossier</span>
                            </button>

                            {w9 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveRowMenuId(null);
                                  onViewDoc(v, w9);
                                }}
                                className="w-full px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                <span>Inspect Form W-9</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setActiveRowMenuId(null);
                                if (navigator.clipboard) {
                                  navigator.clipboard.writeText(v.contactEmail).catch(() => {});
                                }
                                onNotify("Copied", `Copied ${v.contactEmail} to clipboard`, "info");
                              }}
                              className="w-full px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer border-t border-slate-200 dark:border-zinc-800 transition-colors"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                              <span>Copy Email</span>
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

