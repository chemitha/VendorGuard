"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Lock,
  Unlock,
  Mail,
  FileText,
  FileCheck2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  FileSearch,
  Building2,
  Pencil,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { useSwipeRightToClose } from "@/components/ui/useSwipeRightToClose";
import { SmartDropdown, DropdownOption } from "@/components/ui/SmartDropdown";
import { ActionButton } from "@/components/ui/ActionButton";
import { Vendor, Document } from "@/types/compliance";
import {
  evaluateVendorCompliance,
  resolveVendorNoticeDocType,
  BENCHMARK_DATE,
} from "@/lib/complianceEngine";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateAndNormalizePaymentTerms(raw: string): {
  valid: boolean;
  normalized: string;
  error: string | null;
} {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return { valid: false, normalized: "", error: "Enter a payment term (e.g. Net 14 or 2/10 Net 30)." };
  }

  const lower = trimmed.toLowerCase();
  if (lower === "due on receipt") {
    return { valid: true, normalized: "Due on Receipt", error: null };
  }
  if (lower === "cod") {
    return { valid: true, normalized: "COD", error: null };
  }
  if (lower === "prepaid") {
    return { valid: true, normalized: "Prepaid", error: null };
  }

  // Net <days> (accepts "Net 14", "net50", "NeT-67")
  const netMatch = trimmed.match(/^net[\s-]*(\d{1,3})$/i);
  if (netMatch) {
    const days = parseInt(netMatch[1], 10);
    if (days < 1 || days > 365) {
      return { valid: false, normalized: "", error: "Net days must be between 1 and 365." };
    }
    return { valid: true, normalized: `Net ${days}`, error: null };
  }

  // <discount>/<days> Net <days> (e.g. "2/10 Net 30", "1.5/15 net45")
  const discountMatch = trimmed.match(
    /^(\d{1,2}(?:\.\d{1,2})?)\s*\/\s*(\d{1,3})[\s-]+net[\s-]*(\d{1,3})$/i
  );
  if (discountMatch) {
    const pct = parseFloat(discountMatch[1]);
    const discDays = parseInt(discountMatch[2], 10);
    const netDays = parseInt(discountMatch[3], 10);
    if (pct <= 0 || pct > 25) {
      return { valid: false, normalized: "", error: "Discount % must be between 0.1 and 25." };
    }
    if (discDays < 1 || netDays < 1 || netDays > 365) {
      return { valid: false, normalized: "", error: "Term days must be between 1 and 365." };
    }
    if (discDays >= netDays) {
      return {
        valid: false,
        normalized: "",
        error: "Discount days must be less than Net days (e.g. 2/10 Net 30).",
      };
    }
    return {
      valid: true,
      normalized: `${pct}/${discDays} Net ${netDays}`,
      error: null,
    };
  }

  return {
    valid: false,
    normalized: "",
    error: 'Invalid format. Use "Net 14", "2/10 Net 30", or "Due on Receipt".',
  };
}

export interface VendorDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: Vendor | null;
  companyName?: string;
  onInspectDoc: (vendor: Vendor, doc: Document) => void;
  onOpenNotice: (vendor: Vendor, docType: string) => void;
  onToggleHold: (vendorId: string) => void;
  onUpdateVendor?: (
    vendorId: string,
    updates: { name: string; contactEmail: string; paymentTerms: string }
  ) => void;
  onNotify?: (
    title: string,
    message: string,
    type?: "success" | "warning" | "error" | "info"
  ) => void;
  isDarkMode?: boolean;
  suppressEscape?: boolean;
}

export function VendorDetailDrawer({
  isOpen,
  onClose,
  vendor,
  companyName = "Acme Logistics Inc.",
  onInspectDoc,
  onOpenNotice,
  onToggleHold,
  onUpdateVendor,
  onNotify,
  isDarkMode = false,
  suppressEscape = false,
}: VendorDetailDrawerProps) {
  const [copiedTin, setCopiedTin] = useState(false);
  const [cachedVendor, setCachedVendor] = useState<Vendor | null>(vendor);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editTerms, setEditTerms] = useState("Net 30");
  const [isCustomTerms, setIsCustomTerms] = useState(false);

  const PRESET_TERMS = ["Due on Receipt", "Net 7", "Net 15", "Net 30", "Net 45", "Net 60", "Net 90"];
  const termOptions: DropdownOption<string>[] = [
    ...PRESET_TERMS.map((t) => ({ value: t, label: t })),
    { value: "__CUSTOM__", label: "Custom..." },
  ];

  if (vendor && vendor !== cachedVendor) {
    setCachedVendor(vendor);
  }

  const activeVendor = vendor || cachedVendor;
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevVendorId, setPrevVendorId] = useState<string | undefined>(activeVendor?.id);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) {
      setIsEditing(false);
    }
  }

  if (activeVendor?.id !== prevVendorId) {
    setPrevVendorId(activeVendor?.id);
    if (activeVendor) {
      const currentTerms = activeVendor.paymentTerms || "Net 30";
      setEditName(activeVendor.name);
      setEditEmail(activeVendor.contactEmail);
      setEditTerms(currentTerms);
      setIsCustomTerms(!PRESET_TERMS.includes(currentTerms));
      setIsEditing(false);
    }
  }

  // Close drawer on Escape (or exit edit mode first)
  useEscapeLayer(
    isOpen && !suppressEscape,
    () => {
      if (isEditing) {
        setIsEditing(false);
        if (activeVendor) {
          setEditName(activeVendor.name);
          setEditEmail(activeVendor.contactEmail);
          setEditTerms(activeVendor.paymentTerms || "Net 30");
        }
        return;
      }
      onClose();
    },
    50
  );

  const { x: swipeX, swipeTouchHandlers } = useSwipeRightToClose({
    onClose,
    isOpen,
    maxBreakpointPx: 1024,
    disabled: !isOpen || suppressEscape || isEditing,
  });

  const coi = activeVendor?.documents.find((d) => d.type === "COI");
  const w9 = activeVendor?.documents.find((d) => d.type === "W9");
  const isHold = activeVendor?.paymentStatus === "HOLD";
  const isExpiring = activeVendor?.complianceStatus === "EXPIRING_SOON";
  const isCompliant =
    !isHold &&
    (activeVendor?.complianceStatus === "COMPLIANT" ||
      activeVendor?.complianceStatus === "VERIFIED");

  const evalRes = activeVendor
    ? evaluateVendorCompliance(activeVendor as any, undefined, BENCHMARK_DATE)
    : { holdReasons: [] as string[] };

  // Compute human-readable findings matching active status
  const activeReasons: string[] = [...evalRes.holdReasons];
  if (isHold && activeReasons.length === 0) {
    activeReasons.push("Manual payment freeze applied by Finance Controller.");
  }

  const w9MissingOrDefective =
    !w9 ||
    w9.status === "INCOMPLETE" ||
    w9.status === "ACTION_REQUIRED" ||
    !w9.extractedData?.taxIdOrEin ||
    w9.extractedData?.isSigned === false;

  const defaultNoticeTarget = activeVendor
    ? resolveVendorNoticeDocType(activeVendor)
    : "ACORD 25 Certificate of Insurance";

  const tinValue = w9?.extractedData?.taxIdOrEin || "";

  const handleCopyTin = async () => {
    if (!tinValue || !activeVendor) return;
    try {
      await navigator.clipboard.writeText(tinValue);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedTin(true);
    if (onNotify) {
      onNotify("TIN Copied", `Copied masked TIN ${tinValue} for ${activeVendor.name}`, "info");
    }
    setTimeout(() => setCopiedTin(false), 1800);
  };

  const termsValidation = isCustomTerms
    ? validateAndNormalizePaymentTerms(editTerms)
    : { valid: true, normalized: editTerms, error: null };

  const isEmailValid = EMAIL_REGEX.test(editEmail.trim());
  const effectiveTerms = termsValidation.normalized;
  const hasChanges =
    Boolean(activeVendor) &&
    (editName.trim() !== activeVendor!.name ||
      editEmail.trim() !== activeVendor!.contactEmail ||
      effectiveTerms !== (activeVendor!.paymentTerms || "Net 30"));

  return (
    <AnimatePresence
      onExitComplete={() => {
        if (!isOpen) setCachedVendor(null);
      }}
    >
      {isOpen && activeVendor && (
        <div className="fixed inset-0 z-50 flex justify-end overflow-hidden">
          {/* Backdrop (keeps ledger visible behind the right slide-out drawer) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35 dark:bg-black/55 backdrop-blur-[1px] cursor-default"
          />

          {/* Slide-Out Drawer Surface (outer wrapper carries swipe-right offset so enter/exit x animations never conflict) */}
          <motion.div
            style={{ x: swipeX }}
            {...swipeTouchHandlers}
            className="relative z-10 w-full max-w-lg h-full flex justify-end"
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 220, damping: 26, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Vendor compliance dossier for ${activeVendor.name}`}
              className={cn(
                "drawer-surface relative w-full h-full flex flex-col overflow-hidden",
                isDarkMode ? "bg-[#16171d] text-zinc-100" : "bg-white text-slate-900"
              )}
            >
            {/* Header */}
            <div className="sticky top-0 z-20 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-200 dark:border-zinc-800/80 flex items-start justify-between gap-3 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0 shadow-2xs mt-0.5">
                  <Building2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500 font-semibold truncate">
                    {companyName} · Compliance Ledger
                  </p>
                  <h2 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-zinc-100 truncate mt-0.5">
                    {activeVendor.name}
                  </h2>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    {activeVendor.contactEmail}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onUpdateVendor && !isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      const currentTerms = activeVendor.paymentTerms || "Net 30";
                      setEditName(activeVendor.name);
                      setEditEmail(activeVendor.contactEmail);
                      setEditTerms(currentTerms);
                      setIsCustomTerms(!PRESET_TERMS.includes(currentTerms));
                      setIsEditing(true);
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                    title="Edit vendor contact & terms"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                  title="Close Dossier [Esc]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
              {/* Inline Audited Profile Editor */}
              {isEditing && onUpdateVendor && (
                <div className="p-3.5 sm:p-4 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50/90 dark:bg-zinc-900/70 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-zinc-300 font-semibold">
                      Edit Vendor Profile (Audited)
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
                      COI / W-9 fields remain locked
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 mb-1">
                        Vendor Name
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#121318] border border-slate-300 dark:border-zinc-700 text-xs text-slate-900 dark:text-zinc-100 outline-none focus:border-slate-500 dark:focus:border-zinc-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 mb-1">
                          Contact Email
                        </label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className={cn(
                            "w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#121318] border text-xs font-mono text-slate-900 dark:text-zinc-100 outline-none transition-colors",
                            editEmail.trim() && !isEmailValid
                              ? "border-rose-400 dark:border-rose-500/80 focus:border-rose-500"
                              : "border-slate-300 dark:border-zinc-700 focus:border-slate-500 dark:focus:border-zinc-500"
                          )}
                        />
                        {editEmail.trim() && !isEmailValid && (
                          <p className="text-[10px] font-mono text-rose-600 dark:text-rose-400 mt-1">
                            Enter a valid email address.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 mb-1">
                          Payment Terms
                        </label>
                        <SmartDropdown<string>
                          value={isCustomTerms ? "__CUSTOM__" : editTerms}
                          onChange={(val) => {
                            if (val === "__CUSTOM__") {
                              setIsCustomTerms(true);
                              if (PRESET_TERMS.includes(editTerms)) {
                                setEditTerms("");
                              }
                            } else {
                              setIsCustomTerms(false);
                              setEditTerms(val);
                            }
                          }}
                          options={termOptions}
                          isDarkMode={isDarkMode}
                          fullWidth
                          ariaLabel="Select payment terms"
                          buttonClassName="py-1.5 px-3 bg-white dark:bg-[#121318] border-slate-300 dark:border-zinc-700"
                        />
                        {isCustomTerms && (
                          <div className="mt-1.5 space-y-1">
                            <input
                              type="text"
                              maxLength={24}
                              value={editTerms}
                              onChange={(e) => {
                                const filtered = e.target.value.replace(/[^a-zA-Z0-9\s./-]/g, "");
                                setEditTerms(filtered);
                              }}
                              placeholder="e.g. 2/10 Net 30 or Net 14"
                              className={cn(
                                "w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#121318] border text-xs font-mono text-slate-900 dark:text-zinc-100 outline-none transition-colors",
                                editTerms.trim() && !termsValidation.valid
                                  ? "border-rose-400 dark:border-rose-500/80 focus:border-rose-500"
                                  : "border-slate-300 dark:border-zinc-700 focus:border-slate-500 dark:focus:border-zinc-500"
                              )}
                            />
                            {termsValidation.error ? (
                              <p className="text-[10px] font-mono text-rose-600 dark:text-rose-400 leading-snug">
                                {termsValidation.error}
                              </p>
                            ) : (
                              termsValidation.normalized !== editTerms.trim() && (
                                <p className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                                  Will save as: {termsValidation.normalized}
                                </p>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const currentTerms = activeVendor.paymentTerms || "Net 30";
                        setIsEditing(false);
                        setEditName(activeVendor.name);
                        setEditEmail(activeVendor.contactEmail);
                        setEditTerms(currentTerms);
                        setIsCustomTerms(!PRESET_TERMS.includes(currentTerms));
                      }}
                      className="pill-btn pill-btn-glass text-xs py-1.5 px-3"
                    >
                      Cancel
                    </button>
                    <ActionButton
                      disabled={
                        !editName.trim() ||
                        !isEmailValid ||
                        !termsValidation.valid ||
                        !hasChanges
                      }
                      onClick={async () => {
                        onUpdateVendor(activeVendor.id, {
                          name: editName.trim(),
                          contactEmail: editEmail.trim(),
                          paymentTerms: effectiveTerms,
                        });
                        await new Promise((r) => window.setTimeout(r, 340));
                        setIsEditing(false);
                      }}
                      label="Save Changes"
                      loadingLabel="Saving..."
                      successLabel="Saved"
                      className="pill-btn pill-btn-solid text-xs py-1.5 px-3.5 font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              )}
              {/* 1. Payment Processing Authorization Summary Card */}
              <div
                className={cn(
                  "p-3.5 sm:p-4 rounded-xl border space-y-2.5 transition-colors",
                  isHold
                    ? "bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50"
                    : isExpiring
                    ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50"
                    : "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50"
                )}
              >
                <div className="flex items-start sm:items-center justify-between gap-2.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-semibold leading-snug min-w-0">
                    Payment Processing Authorization
                  </span>
                  <span
                    className={cn(
                      "whitespace-nowrap shrink-0",
                      isCompliant && "chip-ok",
                      isExpiring && !isHold && "chip-warn",
                      isHold && "chip-danger"
                    )}
                  >
                    {isHold ? "PAYMENT HOLD" : isExpiring ? "EXPIRING SOON" : "APPROVED"}
                  </span>
                </div>

                {isHold ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-rose-800 dark:text-rose-200">
                      <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>Disbursements Frozen · {activeVendor.paymentTerms}</span>
                    </div>
                    {activeReasons.length > 0 && (
                      <ul className="space-y-1 pl-5 list-disc text-[11px] font-mono text-rose-700 dark:text-rose-300">
                        {activeReasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : isExpiring ? (
                  <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
                    <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        Active ({activeVendor.paymentTerms}) · Renewal Required Soon
                      </p>
                      <p className="text-[11px] font-mono text-amber-700/90 dark:text-amber-300/90">
                        COI expires within 30-day statutory notice window.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        Cleared for Payment ({activeVendor.paymentTerms})
                      </p>
                      <p className="text-[11px] font-mono text-emerald-700/90 dark:text-emerald-300/90">
                        Insurance limits and IRS W-9 tax records verified.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Section Label */}
              <div className="flex items-start sm:items-center justify-between gap-3 pt-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-semibold leading-snug min-w-0">
                  Extracted Documents &amp; Policy Metadata
                </span>
                <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 whitespace-nowrap shrink-0">
                  {activeVendor.documents.length} file{activeVendor.documents.length === 1 ? "" : "s"} on record
                </span>
              </div>

              {/* 2. COI Compliance Form Card */}
              <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/80 dark:bg-[#121318]/70 border border-slate-200 dark:border-zinc-800/80 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                      <FileCheck2 className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          COI Compliance Form
                        </span>
                        <span
                          className={cn(
                            "shrink-0",
                            coi && (coi.status === "VERIFIED" || coi.status === "COMPLIANT") && "chip-ok",
                            coi && coi.status === "EXPIRING_SOON" && "chip-warn",
                            (!coi ||
                              coi.status === "EXPIRED" ||
                              coi.status === "INCOMPLETE" ||
                              coi.status === "ACTION_REQUIRED") &&
                              "chip-danger"
                          )}
                        >
                          {coi ? coi.status : "MISSING"}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {coi ? coi.fileName : "No ACORD 25 COI uploaded"}
                      </p>
                    </div>
                  </div>

                  {coi && (
                    <button
                      type="button"
                      onClick={() => onInspectDoc(activeVendor, coi)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                    >
                      <FileSearch className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                      <span>Inspect PDF</span>
                    </button>
                  )}
                </div>

                {coi ? (
                  <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 space-y-1.5 font-mono text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">Coverage Limit:</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {coi.extractedData?.coverageLabel || "$1,000,000 GL"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">Expiration Date:</span>
                      <span
                        className={cn(
                          "font-semibold",
                          coi.status === "EXPIRED"
                            ? "text-rose-600 dark:text-rose-400"
                            : coi.status === "EXPIRING_SOON"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-900 dark:text-zinc-100"
                        )}
                      >
                        {coi.extractedData?.expirationDate || "N/A"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">Signature Valid:</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>{coi.extractedData?.isSigned === false ? "Missing" : "Yes"}</span>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-[11px] font-mono text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                    <span>ACORD 25 certificate not yet on file.</span>
                    <button
                      type="button"
                      onClick={() => onOpenNotice(activeVendor, "ACORD 25 Certificate of Insurance")}
                      className="underline font-semibold cursor-pointer shrink-0"
                    >
                      Request COI
                    </button>
                  </div>
                )}

                {coi &&
                  coi.extractedData?.missingFields &&
                  coi.extractedData.missingFields.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 space-y-1">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>Audit Findings</span>
                      </span>
                      {coi.extractedData.missingFields.map((finding, idx) => (
                        <p
                          key={idx}
                          className="text-[11px] font-mono text-rose-700 dark:text-rose-300 leading-snug"
                        >
                          • {finding}
                        </p>
                      ))}
                    </div>
                  )}
              </div>

              {/* 3. W-9 Compliance Form Card */}
              <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/80 dark:bg-[#121318]/70 border border-slate-200 dark:border-zinc-800/80 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          W-9 Compliance Form
                        </span>
                        <span
                          className={cn(
                            "shrink-0",
                            w9 && !w9MissingOrDefective ? "chip-ok" : "chip-danger"
                          )}
                        >
                          {w9 ? (w9MissingOrDefective ? "INCOMPLETE" : "VERIFIED") : "MISSING"}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {w9 ? w9.fileName : "IRS Form W-9 not submitted"}
                      </p>
                    </div>
                  </div>

                  {w9 && (
                    <button
                      type="button"
                      onClick={() => onInspectDoc(activeVendor, w9)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                    >
                      <FileSearch className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                      <span>Inspect PDF</span>
                    </button>
                  )}
                </div>

                {w9 ? (
                  <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 space-y-1.5 font-mono text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">Tax ID / EIN:</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "font-semibold",
                            tinValue
                              ? "text-slate-900 dark:text-zinc-100"
                              : "text-rose-600 dark:text-rose-400"
                          )}
                        >
                          {tinValue || "Missing TIN"}
                        </span>
                        {tinValue && (
                          <button
                            type="button"
                            onClick={handleCopyTin}
                            className="p-1 rounded border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
                            title="Copy Tax ID"
                          >
                            {copiedTin ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">
                        Certification Signed:
                      </span>
                      <span
                        className={cn(
                          "font-semibold flex items-center gap-1",
                          w9.extractedData?.isSigned === false
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        {w9.extractedData?.isSigned === false ? (
                          <>
                            <AlertCircle className="w-3 h-3" />
                            <span>Unsigned / Missing</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Signed &amp; Dated</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-[11px] font-mono text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                    <span>IRS Form W-9 missing from vendor profile.</span>
                    <button
                      type="button"
                      onClick={() => onOpenNotice(activeVendor, "IRS Form W-9")}
                      className="underline font-semibold cursor-pointer shrink-0"
                    >
                      Request W-9
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-zinc-800/80 bg-slate-50/70 dark:bg-white/[0.02] grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleHold(activeVendor.id)}
                className={cn(
                  "pill-btn justify-center whitespace-nowrap text-xs font-semibold border transition-colors",
                  isHold
                    ? "bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/30 border-emerald-500/30"
                    : "bg-rose-500/10 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 dark:hover:bg-rose-500/30 border-rose-500/30"
                )}
              >
                {isHold ? <Unlock className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
                <span>{isHold ? "Release Hold" : "Place on Hold"}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="pill-btn pill-btn-glass justify-center whitespace-nowrap text-xs font-medium sm:ml-auto"
              >
                Close
              </button>

              <button
                type="button"
                onClick={() => onOpenNotice(activeVendor, defaultNoticeTarget)}
                className="pill-btn pill-btn-solid col-span-2 order-first sm:order-none justify-center whitespace-nowrap text-xs font-semibold"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>Draft Notice</span>
              </button>
            </div>
            </motion.aside>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

