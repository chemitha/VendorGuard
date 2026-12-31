"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Bell,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Trash2,
  History,
  ShieldCheck,
  ArrowUpRight,
  Clock,
} from "lucide-react";
import { cn, formatRelativeTimestamp, formatFullDateTime } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { useSwipeRightToClose } from "@/components/ui/useSwipeRightToClose";
import { AppNotification, AuditLog, Vendor } from "@/types/compliance";
import { HoldConfirmButton } from "@/components/ui/HoldConfirmButton";

export interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  vendors?: Vendor[];
  onClearAll: () => void;
  onDismiss: (id: string) => void;
  onInspectVendor?: (vendorId: string) => void;
  isDarkMode?: boolean;
}

interface GlobalAuditEntry {
  vendorId: string;
  vendorName: string;
  log: AuditLog;
  sortMs: number;
}

function getAuditSeverityMeta(log: AuditLog) {
  const sev = log.severity;
  if (sev === "CRITICAL") {
    return {
      label: "ERROR",
      badgeClass:
        "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
      cardClass:
        "bg-rose-50/40 border-rose-200/80 dark:bg-rose-950/15 dark:border-rose-900/40",
      Icon: AlertCircle,
      iconClass: "text-rose-600 dark:text-rose-400",
    };
  }
  if (sev === "WARN") {
    return {
      label: "WARNING",
      badgeClass:
        "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
      cardClass:
        "bg-amber-50/40 border-amber-200/80 dark:bg-amber-950/15 dark:border-amber-900/40",
      Icon: AlertTriangle,
      iconClass: "text-amber-600 dark:text-amber-400",
    };
  }
  if (
    sev === "SUCCESS" ||
    /released|certified|verified|clear|renewed/i.test(log.event)
  ) {
    return {
      label: "SUCCESS",
      badgeClass:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
      cardClass:
        "bg-emerald-50/35 border-emerald-200/80 dark:bg-emerald-950/15 dark:border-emerald-900/40",
      Icon: CheckCircle2,
      iconClass: "text-emerald-600 dark:text-emerald-400",
    };
  }
  return {
    label: "INFO",
    badgeClass:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
    cardClass:
      "bg-slate-50/80 border-slate-200 dark:bg-zinc-900/70 dark:border-zinc-800",
    Icon: Info,
    iconClass: "text-slate-500 dark:text-zinc-400",
  };
}

export function NotificationDrawer({
  isOpen,
  onClose,
  notifications,
  vendors = [],
  onClearAll,
  onDismiss,
  onInspectVendor,
  isDarkMode = false,
}: NotificationDrawerProps) {
  const [activeTab, setActiveTab] = useState<"alerts" | "audit">("alerts");

  // Close NotificationDrawer on Escape key
  useEscapeLayer(isOpen, onClose, 50);

  const { x: swipeX, swipeTouchHandlers } = useSwipeRightToClose({
    onClose,
    isOpen,
    maxBreakpointPx: 1024,
    disabled: !isOpen,
  });

  // Aggregate the 25 most recent compliance audit trail entries across all vendors
  const auditEntries = useMemo<GlobalAuditEntry[]>(() => {
    const flattened: GlobalAuditEntry[] = [];
    for (const v of vendors) {
      for (const log of v.auditLogs || []) {
        const parsed = Date.parse(log.timestamp);
        flattened.push({
          vendorId: v.id,
          vendorName: v.name,
          log,
          sortMs: Number.isNaN(parsed) ? 0 : parsed,
        });
      }
    }
    flattened.sort((a, b) => b.sortMs - a.sortMs);
    return flattened.slice(0, 25);
  }, [vendors]);

  const handleInspect = (vendorId: string) => {
    if (onInspectVendor) {
      onInspectVendor(vendorId);
    } else {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end overflow-hidden">
          {/* Backdrop Overlay - Click to close */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35 dark:bg-black/55 backdrop-blur-[1px] cursor-default"
          />

          {/* Drawer Panel - Smooth Slide Animation + Mobile Swipe-Right to Close */}
          <motion.div
            style={{ x: swipeX }}
            {...swipeTouchHandlers}
            className="relative z-10 w-full max-w-md h-full flex justify-end"
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 200, damping: 25, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "relative w-full h-full flex flex-col shadow-2xl overflow-hidden transition-colors duration-200",
                isDarkMode
                  ? "bg-[#16171d] text-zinc-100 border-l border-zinc-800"
                  : "bg-white text-slate-900 border-l border-slate-200"
              )}
            >
            {/* Header + Tabbed Notification Center Switcher */}
            <div className="sticky top-0 z-20 border-b border-slate-200 dark:border-zinc-800/80 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md">
              <div className="p-3.5 sm:px-5 sm:pt-4 sm:pb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-800 dark:text-zinc-200 shadow-2xs shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-zinc-100 truncate">
                      Notification Center
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                      {notifications.length} live {notifications.length === 1 ? "alert" : "alerts"} ·{" "}
                      {auditEntries.length} audit entries
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                  title="Close Drawer [Esc]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Segmented Tabs: Alerts (N) | Audit Logs (25) */}
              <div className="px-3.5 sm:px-5 pb-3">
                <div
                  className="pill-segmented grid grid-cols-2 w-full"
                  role="tablist"
                  aria-label="Notification Center Views"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "alerts"}
                    onClick={() => setActiveTab("alerts")}
                    className={cn(
                      "pill-segment-item flex items-center justify-center gap-1.5 text-xs py-1.5",
                      activeTab === "alerts" && "active"
                    )}
                  >
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                    <span>Alerts</span>
                    <span
                      className={cn(
                        "text-[10px] font-mono px-1.5 py-0.2 rounded-full leading-tight",
                        activeTab === "alerts"
                          ? "bg-white/15 text-white dark:bg-black/15 dark:text-zinc-950"
                          : "bg-slate-200/80 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
                      )}
                    >
                      {notifications.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "audit"}
                    onClick={() => setActiveTab("audit")}
                    className={cn(
                      "pill-segment-item flex items-center justify-center gap-1.5 text-xs py-1.5",
                      activeTab === "audit" && "active"
                    )}
                  >
                    <History className="w-3.5 h-3.5 shrink-0" />
                    <span>Audit Logs</span>
                    <span
                      className={cn(
                        "text-[10px] font-mono px-1.5 py-0.2 rounded-full leading-tight",
                        activeTab === "audit"
                          ? "bg-white/15 text-white dark:bg-black/15 dark:text-zinc-950"
                          : "bg-slate-200/80 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
                      )}
                    >
                      {auditEntries.length}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto flex-1 text-xs">
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === "alerts" ? (
                  <motion.div
                    key="tab-alerts"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="space-y-2.5"
                  >
                    {notifications.length === 0 ? (
                      <div className="py-16 text-center space-y-1.5">
                        <p className="text-slate-500 dark:text-zinc-400 font-medium text-xs">
                          No unread session alerts
                        </p>
                        <p className="text-slate-400 dark:text-zinc-500 font-mono text-[11px]">
                          Switch to Audit Logs to inspect historical compliance events.
                        </p>
                      </div>
                    ) : (
                      notifications.map((n, idx) => (
                        <div
                          key={`${n.id || "notif"}-${idx}`}
                          className={cn(
                            "p-3 rounded-xl border transition-all flex items-start gap-3 shadow-2xs",
                            n.type === "error" &&
                              "bg-rose-50/80 border-rose-200 text-rose-900 dark:bg-rose-950/20 dark:border-rose-900/40 dark:text-rose-200",
                            n.type === "warning" &&
                              "bg-amber-50/80 border-amber-200 text-amber-900 dark:bg-amber-950/20 dark:border-amber-900/40 dark:text-amber-200",
                            n.type === "success" &&
                              "bg-emerald-50/80 border-emerald-200 text-emerald-900 dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-200",
                            n.type === "info" &&
                              "bg-slate-50 border-slate-200 text-slate-800 dark:bg-zinc-900/80 dark:border-zinc-800 dark:text-zinc-200"
                          )}
                        >
                          <div className="mt-0.5 shrink-0">
                            {n.type === "error" && (
                              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                            )}
                            {n.type === "warning" && (
                              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            )}
                            {n.type === "success" && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            )}
                            {n.type === "info" && (
                              <Info className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="font-semibold text-xs text-slate-900 dark:text-zinc-100 truncate">
                                {n.title}
                              </h4>
                              <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 shrink-0">
                                {n.timestamp}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                            {(n.actionLabel && n.onAction) || n.vendorId ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (n.onAction) {
                                    n.onAction();
                                    onDismiss(n.id);
                                    onClose();
                                  } else if (n.vendorId) {
                                    handleInspect(n.vendorId);
                                  }
                                }}
                                className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-900 hover:bg-black text-white dark:bg-white/10 dark:hover:bg-white/20 dark:text-white cursor-pointer transition-colors shadow-2xs"
                              >
                                <span>{n.actionLabel || "Inspect Ledger"}</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDismiss(n.id)}
                            className="text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 p-1 cursor-pointer shrink-0 transition-colors"
                            title="Dismiss alert"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="tab-audit"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between px-0.5 pb-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-semibold">
                        Compliance Audit Trail
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
                        Latest {auditEntries.length} events
                      </span>
                    </div>

                    {auditEntries.length === 0 ? (
                      <div className="py-16 text-center text-slate-400 dark:text-zinc-500 font-mono">
                        No audit trail entries recorded yet.
                      </div>
                    ) : (
                      auditEntries.map((entry, idx) => {
                        const meta = getAuditSeverityMeta(entry.log);
                        const SevIcon = meta.Icon;
                        const relTime = formatRelativeTimestamp(entry.log.timestamp);
                        const fullTime = formatFullDateTime(entry.log.timestamp);

                        return (
                          <div
                            key={`${entry.vendorId}-${entry.log.id}-${idx}`}
                            className={cn(
                              "p-3 rounded-xl border transition-colors shadow-2xs space-y-2",
                              meta.cardClass
                            )}
                          >
                            {/* Top Row: Vendor Name + Severity Badge */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <SevIcon className={cn("w-3.5 h-3.5 shrink-0", meta.iconClass)} />
                                <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100 truncate">
                                  {entry.vendorName}
                                </span>
                              </div>
                              <span
                                className={cn(
                                  "text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full border uppercase tracking-wide shrink-0",
                                  meta.badgeClass
                                )}
                              >
                                {meta.label}
                              </span>
                            </div>

                            {/* Event Title + Description */}
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-medium text-[11px] text-slate-800 dark:text-zinc-200 truncate">
                                  {entry.log.event}
                                </p>
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 dark:text-zinc-500 shrink-0"
                                  title={fullTime || entry.log.timestamp}
                                >
                                  <Clock className="w-2.5 h-2.5 opacity-75" />
                                  <span>{relTime}</span>
                                </span>
                              </div>
                              {entry.log.detail && (
                                <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                                  {entry.log.detail}
                                </p>
                              )}
                            </div>

                            {/* Bottom Row: Actor + Inspect Ledger Action */}
                            <div className="pt-1.5 border-t border-slate-200/70 dark:border-zinc-800/70 flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                                {entry.log.actor}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleInspect(entry.vendorId)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800 hover:text-black dark:text-zinc-200 dark:hover:text-white cursor-pointer transition-colors shrink-0 group/inspect"
                              >
                                <span>Inspect Ledger</span>
                                <ArrowUpRight className="w-3 h-3 text-slate-500 dark:text-zinc-400 group-hover/inspect:translate-x-0.5 group-hover/inspect:-translate-y-0.5 transition-transform" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-zinc-800/60 flex items-center justify-between bg-slate-50/60 dark:bg-white/[0.02]">
              {activeTab === "alerts" ? (
                <HoldConfirmButton
                  onConfirm={onClearAll}
                  holdDurationMs={1200}
                  tone="rose"
                  disabled={notifications.length === 0}
                  icon={<Trash2 className="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0" />}
                  label="Clear Alerts"
                  holdingLabel="Hold to clear..."
                  confirmedLabel="Cleared"
                  title="Clear all active compliance alerts"
                  className="pill-btn pill-btn-glass text-xs disabled:opacity-40"
                />
              ) : (
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Immutable compliance trail</span>
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                className="pill-btn pill-btn-solid text-xs font-semibold"
              >
                Done
              </button>
            </div>
            </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
