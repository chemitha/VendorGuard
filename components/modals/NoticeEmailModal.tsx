"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Mail, Send, X, Copy, Check, ArrowUpRight } from "lucide-react";
import { resolveVendorNoticeDocType } from "@/lib/complianceEngine";
import { useEscapeLayer } from "@/lib/escapeStack";
import { EmojiInput } from "@/components/ui/EmojiInput";
import { ActionButton } from "@/components/ui/ActionButton";
import { BottomSheet } from "@/components/ui/BottomSheet";
import {
  EmailBodyEditor,
  plainTextToEditorHtml,
  buildEmailReadyHtml,
} from "@/components/ui/EmailBodyEditor";
import { Vendor } from "@/types/compliance";

export interface NoticeEmailSendMeta {
  recipient: string;
  subject: string;
  cc: string;
  bcc: string;
  html: string;
}

export interface NoticeEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: Vendor | null;
  docType: string;
  initialBody: string;
  onSendNotice: (
    vendor: Vendor,
    docType: string,
    emailBody: string,
    meta?: NoticeEmailSendMeta
  ) => void;
  onSaveDraft?: (vendor: Vendor, docType: string) => void;
  isDarkMode?: boolean;
}

interface NoticeBaseline {
  recipient: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  bodyHtml: string;
}

const DRAFT_STORAGE_KEY = "vendorguard_notice_drafts_v1";

function loadSavedDraft(key: string): NoticeBaseline | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, NoticeBaseline>;
    return parsed[key] || null;
  } catch {
    return null;
  }
}

function persistSavedDraft(key: string, draft: NoticeBaseline | null) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    const parsed: Record<string, NoticeBaseline> = raw ? JSON.parse(raw) : {};
    if (draft) {
      parsed[key] = draft;
    } else {
      delete parsed[key];
    }
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

function extractRecipientAddresses(raw: string): string {
  const trimmed = raw.trim();
  const angleMatches = Array.from(trimmed.matchAll(/<([^>]+)>/g))
    .map((m) => m[1].trim())
    .filter(Boolean);
  const source = angleMatches.length > 0 ? angleMatches.join(",") : trimmed;
  return source
    .split(",")
    .map((part) => encodeURIComponent(part.trim()))
    .filter(Boolean)
    .join(",");
}

function buildMailtoHref(params: {
  recipient: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
}): string {
  const to = extractRecipientAddresses(params.recipient);
  const queryParts: string[] = [];
  const ccAddr = params.cc.trim();
  const bccAddr = params.bcc.trim();
  if (ccAddr) queryParts.push(`cc=${encodeURIComponent(ccAddr)}`);
  if (bccAddr) queryParts.push(`bcc=${encodeURIComponent(bccAddr)}`);
  if (params.subject.trim()) {
    queryParts.push(`subject=${encodeURIComponent(params.subject.trim())}`);
  }
  if (params.body) {
    queryParts.push(`body=${encodeURIComponent(params.body)}`);
  }
  const query = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  return `mailto:${to}${query}`;
}

export function NoticeEmailModal({
  isOpen,
  onClose,
  vendor,
  docType,
  initialBody,
  onSendNotice,
  onSaveDraft,
}: NoticeEmailModalProps) {
  const [cachedNotice, setCachedNotice] = useState<{
    vendor: Vendor;
    docType: string;
    initialBody: string;
  } | null>(vendor ? { vendor, docType, initialBody } : null);

  if (
    vendor &&
    (cachedNotice?.vendor !== vendor ||
      cachedNotice?.docType !== docType ||
      cachedNotice?.initialBody !== initialBody)
  ) {
    setCachedNotice({ vendor, docType, initialBody });
  }

  const activeVendor = vendor || cachedNotice?.vendor || null;
  const rawDocType = vendor ? docType : cachedNotice?.docType || docType;
  const activeDocType = activeVendor
    ? resolveVendorNoticeDocType(activeVendor, rawDocType)
    : rawDocType;

  const draftStorageKey = activeVendor ? `${activeVendor.id}::${activeDocType}` : "";
  const defaultRecipient = vendor?.contactEmail || "";
  const defaultSubject = `Urgent: Updated ${activeDocType} Required for Invoice Settlement`;
  const defaultBaseline: NoticeBaseline = {
    recipient: defaultRecipient,
    cc: "",
    bcc: "",
    subject: defaultSubject,
    body: initialBody,
    bodyHtml: plainTextToEditorHtml(initialBody),
  };

  const [baseline, setBaseline] = useState<NoticeBaseline>(defaultBaseline);
  const [recipient, setRecipient] = useState(defaultRecipient);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(initialBody);
  const [bodyHtml, setBodyHtml] = useState(() => plainTextToEditorHtml(initialBody));
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [editorResetNonce, setEditorResetNonce] = useState(0);

  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  const currentOpenKey =
    isOpen && vendor ? `${vendor.id}-${activeDocType}-${initialBody}` : null;

  if (!isOpen && prevOpenKey !== null) {
    setPrevOpenKey(null);
    setShowUnsavedDialog(false);
  } else if (isOpen && currentOpenKey && currentOpenKey !== prevOpenKey) {
    setPrevOpenKey(currentOpenKey);
    const saved = draftStorageKey ? loadSavedDraft(draftStorageKey) : null;
    const startState = saved || defaultBaseline;
    setBaseline(startState);
    setRecipient(startState.recipient);
    setShowCcBcc(Boolean(startState.cc || startState.bcc));
    setCc(startState.cc);
    setBcc(startState.bcc);
    setSubject(startState.subject);
    setBody(startState.body);
    setBodyHtml(startState.bodyHtml);
    setHasSavedDraft(Boolean(saved));
    setCopied(false);
    setShowUnsavedDialog(false);
  }

  const isDirty =
    recipient !== baseline.recipient ||
    cc !== baseline.cc ||
    bcc !== baseline.bcc ||
    subject !== baseline.subject ||
    body !== baseline.body ||
    bodyHtml !== baseline.bodyHtml;

  const attemptClose = () => {
    if (isDirty) {
      setShowUnsavedDialog(true);
      return;
    }
    onClose();
  };

  // Escape stack: Unsaved Confirmation Dialog (85) closes before NoticeEmailModal (70)
  useEscapeLayer(isOpen && showUnsavedDialog, () => setShowUnsavedDialog(false), 85);
  useEscapeLayer(isOpen && !showUnsavedDialog, attemptClose, 70);

  const handleSaveDraftAndClose = async () => {
    if (draftStorageKey) {
      const nextDraft: NoticeBaseline = {
        recipient,
        cc,
        bcc,
        subject,
        body,
        bodyHtml,
      };
      persistSavedDraft(draftStorageKey, nextDraft);
      setBaseline(nextDraft);
      setHasSavedDraft(true);
    }
    if (activeVendor) {
      onSaveDraft?.(activeVendor, activeDocType);
    }
    await new Promise((r) => window.setTimeout(r, 380));
    setShowUnsavedDialog(false);
    onClose();
  };

  const handleDiscardAndClose = () => {
    setShowUnsavedDialog(false);
    onClose();
  };

  const handleResetToDefaultTemplate = () => {
    if (draftStorageKey) {
      persistSavedDraft(draftStorageKey, null);
    }
    setBaseline(defaultBaseline);
    setRecipient(defaultBaseline.recipient);
    setShowCcBcc(false);
    setCc("");
    setBcc("");
    setSubject(defaultBaseline.subject);
    setBody(defaultBaseline.body);
    setBodyHtml(defaultBaseline.bodyHtml);
    setHasSavedDraft(false);
    setEditorResetNonce((n) => n + 1);
  };

  const handleCopyLink = () => {
    if (!navigator.clipboard) return;
    const emailHtml = buildEmailReadyHtml(bodyHtml);
    if (typeof ClipboardItem !== "undefined" && typeof navigator.clipboard.write === "function") {
      const item = new ClipboardItem({
        "text/html": new Blob([emailHtml], { type: "text/html" }),
        "text/plain": new Blob([body], { type: "text/plain" }),
      });
      navigator.clipboard.write([item]).catch(() => {
        navigator.clipboard.writeText(body).catch(() => {});
      });
    } else {
      navigator.clipboard.writeText(body).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSend = async () => {
    if (!activeVendor) return;
    if (draftStorageKey) {
      persistSavedDraft(draftStorageKey, null);
    }
    const emailHtml = buildEmailReadyHtml(bodyHtml);
    onSendNotice(activeVendor, activeDocType, body, {
      recipient,
      subject,
      cc,
      bcc,
      html: emailHtml,
    });
    await new Promise((r) => window.setTimeout(r, 380));
    setShowUnsavedDialog(false);
    onClose();
  };

  const mailtoHref = buildMailtoHref({
    recipient,
    cc,
    bcc,
    subject,
    body,
  });

  return (
    <BottomSheet
      open={Boolean(isOpen && activeVendor)}
      onClose={attemptClose}
      ariaLabel="Compliance Cure Notice"
      zIndexClass="z-70"
      maxWidthClass="sm:max-w-lg"
      heightClassName="max-h-[92dvh] sm:max-h-[90dvh]"
      disableDrag={showUnsavedDialog}
      backdropClassName="bg-slate-950/35 dark:bg-black/60 backdrop-blur-[2px]"
      onExitComplete={() => {
        if (!isOpen) setCachedNotice(null);
      }}
    >
      {activeVendor && (
        <>
            {/* Header */}
            <div className="sticky top-0 z-20 p-3.5 sm:p-5 border-b border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-800 dark:text-zinc-100 shadow-2xs shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-xs sm:text-base text-slate-900 dark:text-zinc-100 truncate">
                      Compliance Cure Notice
                    </h3>
                    {hasSavedDraft && (
                      <button
                        type="button"
                        onClick={handleResetToDefaultTemplate}
                        title="Discard saved draft and restore default template"
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 hover:bg-amber-500/20 transition-colors cursor-pointer shrink-0"
                      >
                        Draft • Reset
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs font-mono text-slate-500 dark:text-zinc-400 truncate">
                    Direct to {activeVendor.name} ({activeVendor.contactEmail})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={attemptClose}
                className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                title="Close Notice [Esc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form Body */}
            <div className="p-4 sm:p-5 space-y-4 text-xs font-mono overflow-y-auto flex-1">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="notice-recipient"
                    className="text-slate-600 dark:text-zinc-400 font-semibold"
                  >
                    Recipient
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCcBcc((prev) => !prev)}
                    aria-expanded={showCcBcc}
                    className="text-[11px] font-sans font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {showCcBcc ? "− Cc / Bcc" : "+ Cc / Bcc"}
                  </button>
                </div>
                <EmojiInput
                  id="notice-recipient"
                  type="text"
                  value={recipient}
                  onValueChange={setRecipient}
                  placeholder="billing@vendor.com"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#121318]/70 border border-slate-300 dark:border-zinc-800 text-slate-900 dark:text-zinc-200 focus:border-slate-500 dark:focus:border-zinc-600 outline-none shadow-2xs transition-colors"
                />
              </div>

              <AnimatePresence initial={false}>
                {showCcBcc && (
                  <motion.div
                    key="notice-cc-bcc"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                      <div>
                        <label
                          htmlFor="notice-cc"
                          className="text-slate-600 dark:text-zinc-400 font-semibold block mb-1"
                        >
                          Cc
                        </label>
                        <EmojiInput
                          id="notice-cc"
                          type="text"
                          value={cc}
                          onValueChange={setCc}
                          placeholder="ap@company.com"
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#121318]/70 border border-slate-300 dark:border-zinc-800 text-slate-900 dark:text-zinc-200 focus:border-slate-500 dark:focus:border-zinc-600 outline-none shadow-2xs transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="notice-bcc"
                          className="text-slate-600 dark:text-zinc-400 font-semibold block mb-1"
                        >
                          Bcc
                        </label>
                        <EmojiInput
                          id="notice-bcc"
                          type="text"
                          value={bcc}
                          onValueChange={setBcc}
                          placeholder="audit@company.com"
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#121318]/70 border border-slate-300 dark:border-zinc-800 text-slate-900 dark:text-zinc-200 focus:border-slate-500 dark:focus:border-zinc-600 outline-none shadow-2xs transition-colors"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <label
                  htmlFor="notice-subject"
                  className="text-slate-600 dark:text-zinc-400 font-semibold block mb-1"
                >
                  Subject
                </label>
                <EmojiInput
                  id="notice-subject"
                  type="text"
                  value={subject}
                  onValueChange={setSubject}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#121318]/70 border border-slate-300 dark:border-zinc-800 text-slate-900 dark:text-zinc-200 focus:border-slate-500 dark:focus:border-zinc-600 outline-none font-semibold shadow-2xs transition-colors"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="notice-body"
                    className="text-slate-600 dark:text-zinc-400 font-semibold"
                  >
                    Notice Body &amp; Secure Link
                  </label>
                  <div className="flex items-center gap-2.5 text-[11px]">
                    <a
                      href={mailtoHref}
                      className="text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                      title="Open pre-filled draft in your default mail client"
                    >
                      <span>Open in Mail App</span>
                      <ArrowUpRight className="w-3 h-3 shrink-0" />
                    </a>
                    <span className="text-slate-300 dark:text-zinc-700 select-none">
                      |
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copied ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copied ? "Copied" : "Copy Draft"}</span>
                    </button>
                  </div>
                </div>
                <EmailBodyEditor
                  key={`${currentOpenKey || "closed"}-${editorResetNonce}`}
                  id="notice-body"
                  initialText={baseline.body}
                  initialHtml={baseline.bodyHtml}
                  resetKey={`${currentOpenKey || "closed"}-${editorResetNonce}`}
                  onChange={(plain, html) => {
                    setBody(plain);
                    setBodyHtml(html);
                  }}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-zinc-800/60 flex items-center justify-between bg-slate-50/60 dark:bg-white/[0.02] shrink-0">
              <button
                type="button"
                onClick={attemptClose}
                className="pill-btn pill-btn-glass text-xs"
              >
                Cancel
              </button>
              <ActionButton
                onClick={handleSend}
                icon={<Send className="w-3.5 h-3.5" />}
                label="Dispatch Notice"
                loadingLabel="Sending..."
                successLabel="Sent"
                minLoadingMs={260}
                feedbackDurationMs={600}
                className="pill-btn pill-btn-solid text-xs font-semibold"
              />
            </div>

            {/* Nested Unsaved Changes Warning Dialog */}
            <AnimatePresence>
              {showUnsavedDialog && (
                <motion.div
                  key="notice-unsaved-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => setShowUnsavedDialog(false)}
                  className="fixed inset-0 z-80 flex items-center justify-center p-4 bg-slate-900/20 dark:bg-black/50 backdrop-blur-[1.5px] cursor-default"
                >
                  <motion.div
                    key="notice-unsaved-card"
                    initial={{ opacity: 0, scale: 0.96, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 6 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    onClick={(e) => e.stopPropagation()}
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="notice-unsaved-title"
                    className="w-full max-w-[380px] rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 p-6 shadow-2xl"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h4
                        id="notice-unsaved-title"
                        className="text-base font-semibold tracking-tight text-slate-900 dark:text-zinc-100"
                      >
                        Leave without saving?
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowUnsavedDialog(false)}
                        title="Keep editing [Esc]"
                        aria-label="Keep editing"
                        className="p-1 -mr-1 -mt-0.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                      You have unsaved changes in your email draft.
                    </p>

                    <div className="mt-6 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={handleDiscardAndClose}
                        className="pill-btn text-xs font-medium border border-transparent text-rose-600 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200 dark:text-rose-400 dark:hover:text-rose-300 dark:hover:bg-rose-500/10 dark:hover:border-rose-500/30"
                      >
                        Discard
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowUnsavedDialog(false)}
                          className="pill-btn pill-btn-glass text-xs font-medium px-4 py-1.5"
                        >
                          Cancel
                        </button>
                        <ActionButton
                          onClick={handleSaveDraftAndClose}
                          icon={<Check className="w-3.5 h-3.5" />}
                          label="Save draft"
                          loadingLabel="Saving..."
                          successLabel="Saved"
                          minLoadingMs={220}
                          feedbackDurationMs={600}
                          className="pill-btn pill-btn-solid text-xs font-semibold px-4 py-1.5"
                        />
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
        </>
      )}
    </BottomSheet>
  );
}
