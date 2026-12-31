import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Layers,
  X,
  RotateCcw,
  Clock,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ShieldCheck,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { useSwipeRightToClose } from "@/components/ui/useSwipeRightToClose";
import { Vendor } from "@/types/compliance";
import { SmartDropdown, DropdownOption } from "@/components/ui/SmartDropdown";
import { HoldConfirmButton } from "@/components/ui/HoldConfirmButton";

export interface SimulatorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vendors: Vendor[];
  onRecalculateVendors: () => void;
  onSimulateLapse: (vendorId: string) => void;
  onSimulateCure: (vendorId: string) => void;
  onCertifyW9?: (vendorId: string) => void;
  onAdvanceDays: (days: number) => void;
  onResetToProduction: () => void;
  isDarkMode?: boolean;
}

export function SimulatorDrawer({
  isOpen,
  onClose,
  vendors,
  onRecalculateVendors,
  onSimulateLapse,
  onSimulateCure,
  onCertifyW9,
  onAdvanceDays,
  onResetToProduction,
  isDarkMode = false,
}: SimulatorDrawerProps) {
  const [selectedVendorId, setSelectedVendorId] = useState<string>(
    vendors[0]?.id || ""
  );
  const [daysOffset, setDaysOffset] = useState<number>(0);

  // Close SimulatorDrawer on Escape key
  useEscapeLayer(isOpen, onClose, 50);

  const { x: swipeX, swipeTouchHandlers } = useSwipeRightToClose({
    onClose,
    isOpen,
    maxBreakpointPx: 1024,
    disabled: !isOpen,
  });

  const currentVendor =
    vendors.find((v) => v.id === selectedVendorId) || vendors[0];

  const coiDoc = currentVendor?.documents?.find((d) => d.type === "COI");
  const w9Doc = currentVendor?.documents?.find((d) => d.type === "W9");

  const isHold = currentVendor?.paymentStatus === "HOLD";
  const isCompliant =
    currentVendor?.complianceStatus === "COMPLIANT" ||
    currentVendor?.complianceStatus === "VERIFIED";

  const handleAdvance = (days: number) => {
    setDaysOffset((prev) => prev + days);
    onAdvanceDays(days);
  };

  const handleResetClock = () => {
    setDaysOffset(0);
    onRecalculateVendors();
  };

  const getSimulatedDateString = (offset: number) => {
    const base = new Date("2026-10-15T12:00:00Z");
    base.setDate(base.getDate() + offset);
    return base.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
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
            className="relative z-10 w-full max-w-lg h-full flex justify-end"
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 200, damping: 25, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "relative w-full h-full flex flex-col shadow-2xl overflow-hidden transition-colors duration-200",
                isDarkMode ? "bg-[#16171d] text-zinc-100 border-l border-zinc-800" : "bg-white text-slate-900 border-l border-slate-200"
              )}
            >
        {/* 1. Sticky Header with Simulated Audit Clock */}
        <div
          className={cn(
            "sticky top-0 z-20 p-3.5 sm:p-5 border-b flex items-center justify-between gap-3 backdrop-blur-md transition-colors duration-200",
            isDarkMode
              ? "bg-[#16171d]/95 border-zinc-800/80 text-zinc-100"
              : "bg-white/95 border-slate-200 text-slate-900"
          )}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-800 dark:text-zinc-100 shadow-2xs shrink-0">
              <Layers className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h3 className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-zinc-100 truncate">
                  Sandbox Compliance Simulator
                </h3>
                <span className="text-[9px] sm:text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700/80 shrink-0">
                  State Machine
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                Audit Clock:{" "}
                <span className={daysOffset > 0 ? "text-amber-600 dark:text-amber-400 font-bold" : "text-slate-800 dark:text-zinc-200 font-semibold"}>
                  {getSimulatedDateString(daysOffset)}
                  {daysOffset > 0 && ` (+${daysOffset}d)`}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors shrink-0"
            title="Close Drawer [Esc]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Interactive Body */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Target Vendor Picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-semibold">
                Select Target Account
              </label>
              <span className="text-[11px] font-mono text-slate-400 dark:text-zinc-500">
                {vendors.length} active accounts
              </span>
            </div>
            <SmartDropdown<string>
              value={selectedVendorId}
              onChange={(val) => setSelectedVendorId(val)}
              options={vendors.map((v) => ({
                value: v.id,
                label: `${v.name} [${v.complianceStatus} · ${v.paymentStatus}]`,
              }))}
              searchable={true}
              searchPlaceholder="Search vendor or status..."
              isDarkMode={isDarkMode}
              fullWidth={true}
              defaultPlacement="down"
              ariaLabel="Select target account"
              buttonClassName={cn(
                "w-full p-2.5 rounded-xl text-xs font-mono transition-colors",
                isDarkMode
                  ? "border-zinc-700/80 bg-zinc-900 text-zinc-100 hover:bg-zinc-800"
                  : "bg-white border-slate-300 text-slate-800 hover:bg-slate-50"
              )}
            />
          </div>

          {/* Real-time System State Card (Nielsen's Heuristic #1) */}
          {currentVendor && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#121318]/70 border border-slate-200 dark:border-zinc-800/80 space-y-3 font-mono">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800/60 pb-2.5">
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
                  Observed Account State
                </span>
                <span className="text-slate-900 dark:text-zinc-100 font-semibold text-xs">
                  {currentVendor.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 block uppercase font-medium">
                    Compliance Status
                  </span>
                  <span
                    className={cn(
                      "font-bold block mt-0.5",
                      isCompliant && "text-emerald-600 dark:text-emerald-400",
                      currentVendor.complianceStatus === "EXPIRING_SOON" && "text-amber-600 dark:text-amber-400",
                      (currentVendor.complianceStatus === "EXPIRED" ||
                        currentVendor.complianceStatus === "INCOMPLETE" ||
                        currentVendor.complianceStatus === "ACTION_REQUIRED") &&
                        "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {currentVendor.complianceStatus}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 block uppercase font-medium">
                    Payment Hold Logic
                  </span>
                  <span
                    className={cn(
                      "font-bold block mt-0.5",
                      isHold ? "text-rose-600 dark:text-rose-400 font-bold" : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {isHold ? "HOLD (Locked)" : "ACTIVE (Clear)"}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 block uppercase font-medium">
                    COI Coverage &amp; Expiry
                  </span>
                  <span className="text-slate-800 dark:text-zinc-200 font-semibold block mt-0.5 truncate">
                    {coiDoc?.extractedData?.coverageLabel || "$2M GL"} ·{" "}
                    {coiDoc?.extractedData?.expirationDate || "N/A"}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 block uppercase font-medium">
                    Form W-9 / TIN
                  </span>
                  <span className="text-slate-800 dark:text-zinc-200 font-semibold block mt-0.5">
                    {w9Doc?.extractedData?.taxIdOrEin
                      ? `Verified (${w9Doc.extractedData.taxIdOrEin})`
                      : "Missing W-9"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Underwriting Transitions with Clear Explanatory Subtext (Option 1 Microcopy) */}
          <div className="space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-semibold block">
              Underwriting State Transitions
            </span>

            {/* Transition 1: Renew & Lift Hold */}
            <button
              type="button"
              onClick={() => currentVendor && onSimulateCure(currentVendor.id)}
              className="w-full p-3.5 rounded-2xl bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-300 dark:bg-zinc-900/80 dark:hover:bg-zinc-800/80 dark:border-emerald-500/40 text-left cursor-pointer transition-all hover:border-emerald-400 dark:hover:border-emerald-500/60 group shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
                    Renew &amp; Lift Payment Hold
                  </span>
                </div>
                <span className="chip-ok text-[10px] font-mono py-0.5 px-2">
                  Verified
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-2 leading-relaxed">
                Ingests renewed $2M COI. Status updates to verified compliant and unfreezes disbursements.
              </p>
            </button>

            {/* Transition 2: Lapse Policy & Freeze Payments */}
            <button
              type="button"
              onClick={() => currentVendor && onSimulateLapse(currentVendor.id)}
              className="w-full p-3.5 rounded-2xl bg-rose-50/70 hover:bg-rose-100/70 border border-rose-300 dark:bg-zinc-900/80 dark:hover:bg-zinc-800/80 dark:border-rose-500/40 text-left cursor-pointer transition-all hover:border-rose-400 dark:hover:border-rose-500/60 group shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-rose-500/10 dark:bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-600 dark:text-rose-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100 group-hover:text-rose-700 dark:group-hover:text-rose-300 transition-colors">
                    Lapse Policy &amp; Freeze Payments
                  </span>
                </div>
                <span className="chip-danger text-[10px] font-mono py-0.5 px-2">
                  Auto Hold
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-2 leading-relaxed">
                Simulates policy expiration on active vendor. Flags violation and freezes payments automatically.
              </p>
            </button>

            {/* Transition 3: Certify Form W-9 Tax ID */}
            <button
              type="button"
              onClick={() => currentVendor && onCertifyW9 && onCertifyW9(currentVendor.id)}
              className="w-full p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200 dark:bg-zinc-900/80 dark:hover:bg-zinc-800/80 dark:border-zinc-700/80 text-left cursor-pointer transition-all hover:border-slate-300 dark:hover:border-zinc-500 group shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-slate-200/70 dark:bg-white/10 border border-slate-300/80 dark:border-white/20 flex items-center justify-center text-slate-700 dark:text-zinc-200">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100 group-hover:text-slate-950 dark:group-hover:text-white transition-colors">
                    Certify Form W-9 Tax ID
                  </span>
                </div>
                <span className="chip-ok text-[10px] font-mono py-0.5 px-2">
                  W-9 Cleared
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-2 leading-relaxed">
                Submits verified IRS Tax Identification Number. Clears administrative tax block.
              </p>
            </button>
          </div>

          {/* Simulated Audit Time Travel with Consequences Explained */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-zinc-800/60">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-semibold block">
                Simulated Audit Time Travel
              </span>
              {daysOffset > 0 && (
                <button
                  type="button"
                  onClick={handleResetClock}
                  className="text-[11px] font-mono text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer underline"
                >
                  Reset to Oct 15
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Advance 30 Days */}
              <button
                type="button"
                onClick={() => handleAdvance(30)}
                className="p-3 rounded-2xl bg-amber-50/70 hover:bg-amber-100/70 border border-amber-300 dark:bg-zinc-900/80 dark:hover:bg-zinc-800 dark:border-zinc-800 text-left cursor-pointer transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold text-xs">
                  <Clock className="w-3.5 h-3.5" />
                  <span>+30 Days (Notice)</span>
                </div>
                <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-1 leading-normal">
                  Advances audit date. Moves accounts into the ≤30d renewal notice queue.
                </p>
              </button>

              {/* Advance 60 Days */}
              <button
                type="button"
                onClick={() => handleAdvance(60)}
                className="p-3 rounded-2xl bg-rose-50/70 hover:bg-rose-100/70 border border-rose-300 dark:bg-zinc-900/80 dark:hover:bg-zinc-800 dark:border-zinc-800 text-left cursor-pointer transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-400 font-semibold text-xs">
                  <Clock className="w-3.5 h-3.5" />
                  <span>+60 Days (Lapse)</span>
                </div>
                <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-1 leading-normal">
                  Advances audit date past policies. Enforces systematic payment freezes.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* 3. Footer with "Reset to Production" Safety Latch */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-zinc-800/60 flex items-center justify-between bg-slate-50/60 dark:bg-white/[0.02]">
          {/* Reset to Production Safety Latch (1.2s Hold to Confirm) */}
          <HoldConfirmButton
            onConfirm={() => {
              onResetToProduction();
              setDaysOffset(0);
              onClose();
            }}
            holdDurationMs={1200}
            tone="rose"
            icon={<RotateCcw className="w-3.5 h-3.5 shrink-0" />}
            label="Reset to Production"
            holdingLabel="Keep holding..."
            confirmedLabel="Restored"
            title="Reset all vendors and audit clock to initial production benchmark"
            className="pill-btn pill-btn-glass text-xs flex items-center gap-1.5 text-rose-700 dark:text-rose-300 hover:text-rose-800 dark:hover:text-rose-200 border-rose-300 dark:border-rose-500/30"
          />

          {/* Done (Keep Changes) */}
          <button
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
