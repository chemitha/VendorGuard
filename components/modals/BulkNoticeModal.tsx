"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Mail,
  Send,
  X,
  Eye,
  Pencil,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { resolveVendorNoticeDocType } from "@/lib/complianceEngine";
import {
  EmailBodyEditor,
  EmailBodyEditorActions,
  TOKEN_PILL_CLASS,
  TOKEN_REMOVE_BTN_CLASS,
  buildEmailReadyHtml,
  tokenizedTextToEditorHtml,
} from "@/components/ui/EmailBodyEditor";
import { ActionButton } from "@/components/ui/ActionButton";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Vendor } from "@/types/compliance";

export type BulkNoticeCaseKey =
  | "EXPIRED"
  | "ACTION_REQUIRED"
  | "EXPIRING_SOON"
  | "OTHER";

export interface BulkNoticeTemplate {
  subject: string;
  body: string;
  bodyHtml: string;
}

export interface BulkNoticeDispatchItem {
  vendor: Vendor;
  caseKey: BulkNoticeCaseKey;
  docType: string;
  subject: string;
  body: string;
  bodyHtml?: string;
}

export interface BulkNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedVendors: Vendor[];
  companyName: string;
  defaultSignoff: string;
  onConfirmSend: (items: BulkNoticeDispatchItem[]) => void;
}

const CASE_META: Record<
  BulkNoticeCaseKey,
  { label: string; badgeClass: string; dotClass: string }
> = {
  EXPIRED: {
    label: "Expired COI",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
    dotClass: "bg-rose-500",
  },
  ACTION_REQUIRED: {
    label: "Missing W-9 / TIN",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
    dotClass: "bg-rose-500",
  },
  EXPIRING_SOON: {
    label: "Expiring Soon",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
    dotClass: "bg-amber-500",
  },
  OTHER: {
    label: "Compliance Update",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
    dotClass: "bg-slate-500",
  },
};

const VARIABLE_TOKENS = [
  { key: "{{Vendor Name}}", label: "Vendor Name" },
  { key: "{{Document Type}}", label: "Document Type" },
  { key: "{{Coverage}}", label: "Coverage" },
  { key: "{{Expiry Date}}", label: "Expiry Date" },
  { key: "{{Company Name}}", label: "Company Name" },
  { key: "{{Sign-off}}", label: "Sign-off" },
] as const;

function classifyVendorCase(vendor: Vendor): BulkNoticeCaseKey {
  if (vendor.complianceStatus === "EXPIRED") return "EXPIRED";
  if (
    vendor.complianceStatus === "ACTION_REQUIRED" ||
    vendor.complianceStatus === "INCOMPLETE"
  ) {
    return "ACTION_REQUIRED";
  }
  if (vendor.complianceStatus === "EXPIRING_SOON") return "EXPIRING_SOON";
  return "OTHER";
}

function buildDefaultTemplates(): Record<BulkNoticeCaseKey, BulkNoticeTemplate> {
  const expiredBody = `Hi {{Vendor Name}} Accounts Receivable,\n\nDuring routine inbound compliance auditing for {{Company Name}}, we identified that your {{Document Type}} ({{Coverage}}, expired {{Expiry Date}}) has lapsed and requires an immediate renewal to release outstanding invoice payments.\n\nPlease upload your renewed certificate or reply directly with the PDF attached to clear the automatic payment hold.\n\n{{Sign-off}}`;
  const actionBody = `Hi {{Vendor Name}} Accounts Receivable,\n\nDuring routine inbound compliance auditing for {{Company Name}}, we identified that your {{Document Type}} is incomplete or missing required tax certification details.\n\nPlease upload a signed and completed {{Document Type}} or reply directly with the PDF attached to keep your vendor account in good standing.\n\n{{Sign-off}}`;
  const expiringBody = `Hi {{Vendor Name}} Accounts Receivable,\n\nThis is an advance reminder from {{Company Name}} that your {{Document Type}} ({{Coverage}}) is scheduled to expire on {{Expiry Date}}.\n\nPlease send your renewed policy certificate ahead of the expiration date to avoid any interruption to scheduled invoice disbursements.\n\n{{Sign-off}}`;
  const otherBody = `Hi {{Vendor Name}} Accounts Receivable,\n\nDuring routine compliance review for {{Company Name}}, we are requesting an updated copy of your {{Document Type}} for our annual audit records.\n\nPlease reply directly with the latest PDF attached.\n\n{{Sign-off}}`;

  return {
    EXPIRED: {
      subject: "[URGENT] Expired {{Document Type}} — {{Vendor Name}} (AP Hold Active)",
      body: expiredBody,
      bodyHtml: tokenizedTextToEditorHtml(expiredBody, TOKEN_LABEL_MAP),
    },
    ACTION_REQUIRED: {
      subject: "[ACTION REQUIRED] {{Document Type}} Needed — {{Vendor Name}}",
      body: actionBody,
      bodyHtml: tokenizedTextToEditorHtml(actionBody, TOKEN_LABEL_MAP),
    },
    EXPIRING_SOON: {
      subject: "Upcoming Renewal Notice: {{Document Type}} Expiring {{Expiry Date}} — {{Vendor Name}}",
      body: expiringBody,
      bodyHtml: tokenizedTextToEditorHtml(expiringBody, TOKEN_LABEL_MAP),
    },
    OTHER: {
      subject: "Compliance Documentation Update — {{Vendor Name}}",
      body: otherBody,
      bodyHtml: tokenizedTextToEditorHtml(otherBody, TOKEN_LABEL_MAP),
    },
  };
}

function getVendorTokenValues(
  vendor: Vendor,
  companyName: string,
  defaultSignoff: string
): Record<string, string> {
  const coiDoc = vendor.documents.find((d) => d.type === "COI");
  const w9Doc = vendor.documents.find((d) => d.type === "W9");
  const docType = resolveVendorNoticeDocType(vendor, coiDoc ? "COI" : "W9");
  const coverageAmount = coiDoc?.extractedData?.coverageAmount;
  const coverage = coverageAmount
    ? `$${coverageAmount.toLocaleString()} GL`
    : "$1,000,000 GL";
  const expiryDate =
    coiDoc?.extractedData?.expirationDate ||
    w9Doc?.extractedData?.expirationDate ||
    "Upcoming";

  return {
    "{{Vendor Name}}": vendor.name,
    "{{Document Type}}": docType,
    "{{Coverage}}": coverage,
    "{{Expiry Date}}": expiryDate,
    "{{Company Name}}": companyName || "Acme Logistics Inc.",
    "{{Sign-off}}":
      defaultSignoff.trim() || `Accounts Payable • ${companyName || "Acme Logistics Inc."}`,
  };
}

function interpolateTemplate(
  text: string,
  values: Record<string, string>
): string {
  let result = text;
  for (const [token, val] of Object.entries(values)) {
    result = result.split(token).join(val);
  }
  return result;
}

const TOKEN_SPLIT_REGEX =
  /(\{\{Vendor Name\}\}|\{\{Document Type\}\}|\{\{Coverage\}\}|\{\{Expiry Date\}\}|\{\{Company Name\}\}|\{\{Sign-off\}\})/g;

function renderHighlightedPreview(
  text: string,
  values: Record<string, string>
): React.ReactNode {
  const parts = text.split(TOKEN_SPLIT_REGEX);
  return parts.map((part, idx) => {
    if (part in values) {
      return (
        <span
          key={idx}
          title={`Dynamic field: ${part}`}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25 font-mono text-[11px] font-semibold leading-tight"
        >
          {values[part]}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const TOKEN_LABEL_MAP: Record<string, string> = {
  "{{Vendor Name}}": "Vendor Name",
  "{{Document Type}}": "Document Type",
  "{{Coverage}}": "Coverage",
  "{{Expiry Date}}": "Expiry Date",
  "{{Company Name}}": "Company Name",
  "{{Sign-off}}": "Sign-off",
};

const PREVIEW_TOKEN_BADGE_CLASS =
  "inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25 font-mono text-[11px] font-semibold leading-tight";

function renderRichPreviewHtml(
  rawHtml: string,
  fallbackText: string,
  values: Record<string, string>
): React.ReactNode {
  if (typeof DOMParser === "undefined" || !rawHtml) {
    return (
      <div className="whitespace-pre-wrap">
        {renderHighlightedPreview(fallbackText, values)}
      </div>
    );
  }

  const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) {
    return (
      <div className="whitespace-pre-wrap">
        {renderHighlightedPreview(fallbackText, values)}
      </div>
    );
  }

  const convertNode = (node: Node, key: string): React.ReactNode => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || "";
      if (!text) return null;
      return (
        <React.Fragment key={key}>
          {renderHighlightedPreview(text, values)}
        </React.Fragment>
      );
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (
      tag === "SCRIPT" ||
      tag === "STYLE" ||
      tag === "IFRAME" ||
      tag === "OBJECT" ||
      tag === "EMBED" ||
      tag === "META" ||
      tag === "LINK" ||
      tag === "SVG"
    ) {
      return null;
    }

    if (el.getAttribute("data-token-remove") === "true") {
      return null;
    }

    const token = el.getAttribute("data-token");
    if (token && token in values) {
      return (
        <span
          key={key}
          title={`Dynamic field: ${token}`}
          className={PREVIEW_TOKEN_BADGE_CLASS}
        >
          {values[token]}
        </span>
      );
    }

    if (tag === "BR") return <br key={key} />;

    const children = Array.from(el.childNodes).map((child, idx) =>
      convertNode(child, `${key}-${idx}`)
    );

    switch (tag) {
      case "B":
      case "STRONG":
        return <strong key={key} className="font-semibold text-slate-900 dark:text-zinc-50">{children}</strong>;
      case "I":
      case "EM":
        return <em key={key} className="italic">{children}</em>;
      case "S":
      case "DEL":
      case "STRIKE":
        return <del key={key} className="line-through">{children}</del>;
      case "U":
        return <u key={key} className="underline">{children}</u>;
      case "CODE":
      case "PRE":
        return (
          <code
            key={key}
            className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-200/85 dark:bg-zinc-800 text-slate-800 dark:text-zinc-100"
          >
            {children}
          </code>
        );
      case "UL":
        return <ul key={key} className="list-disc pl-5 my-1">{children}</ul>;
      case "OL":
        return <ol key={key} className="list-decimal pl-5 my-1">{children}</ol>;
      case "LI":
        return <li key={key}>{children}</li>;
      case "BLOCKQUOTE":
        return (
          <blockquote
            key={key}
            className="not-italic border-l-2 border-slate-400 dark:border-zinc-500 pl-3 my-1.5 text-slate-700 dark:text-zinc-300"
          >
            {children}
          </blockquote>
        );
      case "A": {
        const href = (el.getAttribute("href") || "").trim();
        if (/^(https?:|mailto:)/i.test(href)) {
          return (
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-slate-400 hover:decoration-slate-700 dark:decoration-zinc-500 dark:hover:decoration-zinc-200"
            >
              {children}
            </a>
          );
        }
        return <React.Fragment key={key}>{children}</React.Fragment>;
      }
      case "DIV":
      case "P":
        return <div key={key} className="min-h-[1em]">{children}</div>;
      default:
        return <React.Fragment key={key}>{children}</React.Fragment>;
    }
  };

  return Array.from(root.childNodes).map((child, idx) =>
    convertNode(child, `n-${idx}`)
  );
}

function interpolateTemplateHtml(
  rawHtml: string,
  values: Record<string, string>
): string {
  if (typeof DOMParser === "undefined" || !rawHtml) {
    return interpolateTemplate(rawHtml, values);
  }
  const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, "text/html");
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return interpolateTemplate(rawHtml, values);

  root.querySelectorAll("[data-token]").forEach((el) => {
    const token = el.getAttribute("data-token") || "";
    const replacement = token in values ? values[token] : token;
    el.replaceWith(doc.createTextNode(replacement));
  });

  return buildEmailReadyHtml(interpolateTemplate(root.innerHTML, values));
}

interface TokenizedEditorHandle {
  insertToken: (token: string) => void;
}

function createTokenPillElement(token: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.contentEditable = "false";
  span.setAttribute("data-token", token);
  span.className = TOKEN_PILL_CLASS;
  const label = TOKEN_LABEL_MAP[token] || token.replace(/\{\{|\}\}/g, "");
  span.appendChild(document.createTextNode(label));

  const removeBtn = document.createElement("span");
  removeBtn.contentEditable = "false";
  removeBtn.setAttribute("data-token-remove", "true");
  removeBtn.setAttribute("role", "button");
  removeBtn.setAttribute("aria-label", `Remove ${label}`);
  removeBtn.title = "Remove variable";
  removeBtn.className = TOKEN_REMOVE_BTN_CLASS;
  removeBtn.innerHTML = "&times;";
  span.appendChild(removeBtn);

  return span;
}

function serializeNode(node: Node, isRoot = false): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  const token = el.getAttribute("data-token");
  if (token) return token;
  if (el.tagName === "BR") return "\n";

  let out = "";
  const children = Array.from(el.childNodes);
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (
      isRoot &&
      i > 0 &&
      child.nodeType === Node.ELEMENT_NODE &&
      ((child as HTMLElement).tagName === "DIV" ||
        (child as HTMLElement).tagName === "P")
    ) {
      out += "\n";
    }
    out += serializeNode(child, false);
  }
  return out;
}

function renderTemplateIntoElement(root: HTMLElement, value: string) {
  root.innerHTML = "";
  const lines = value.split("\n");
  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      root.appendChild(document.createElement("br"));
    }
    const parts = line.split(TOKEN_SPLIT_REGEX);
    parts.forEach((part) => {
      if (!part) return;
      if (part in TOKEN_LABEL_MAP) {
        root.appendChild(createTokenPillElement(part));
      } else {
        root.appendChild(document.createTextNode(part));
      }
    });
  });
}

function TokenizedTemplateEditor({
  value,
  onChange,
  multiline = true,
  onFocusField,
  editorRef,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  multiline?: boolean;
  onFocusField?: () => void;
  editorRef: React.MutableRefObject<TokenizedEditorHandle | null>;
  className?: string;
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const lastSerializedRef = useRef<string>("");
  const savedRangeRef = useRef<Range | null>(null);

  useEffect(() => {
    const el = divRef.current;
    if (!el) return;
    if (value !== lastSerializedRef.current) {
      renderTemplateIntoElement(el, value);
      lastSerializedRef.current = value;
    }
  }, [value]);

  const saveSelection = useCallback(() => {
    const el = divRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const emitChange = useCallback(() => {
    const el = divRef.current;
    if (!el) return;
    const serialized = serializeNode(el, true);
    const cleaned = multiline ? serialized : serialized.replace(/\n+/g, " ");
    lastSerializedRef.current = cleaned;
    onChange(cleaned);
  }, [multiline, onChange]);

  useEffect(() => {
    editorRef.current = {
      insertToken: (token: string) => {
        const el = divRef.current;
        if (!el) return;
        el.focus();
        const sel = window.getSelection();
        const pill = createTokenPillElement(token);
        const space = document.createTextNode(" ");

        let range = savedRangeRef.current;
        if (!range || !el.contains(range.commonAncestorContainer)) {
          range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
        }

        range.deleteContents();
        range.insertNode(space);
        range.insertNode(pill);

        const afterRange = document.createRange();
        afterRange.setStartAfter(space);
        afterRange.collapse(true);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(afterRange);
        }
        savedRangeRef.current = afterRange.cloneRange();
        emitChange();
      },
    };
    return () => {
      editorRef.current = null;
    };
  }, [editorRef, emitChange]);

  return (
    <div
      ref={divRef}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline={multiline}
      onFocus={() => {
        onFocusField?.();
        saveSelection();
      }}
      onMouseDown={(e) => {
        const removeBtn = (e.target as HTMLElement).closest('[data-token-remove="true"]');
        if (removeBtn) {
          e.preventDefault();
          e.stopPropagation();
          const pill = removeBtn.closest('[data-token]');
          if (pill && divRef.current?.contains(pill)) {
            pill.remove();
            emitChange();
          }
        }
      }}
      onBlur={saveSelection}
      onKeyUp={saveSelection}
      onMouseUp={saveSelection}
      onInput={emitChange}
      onKeyDown={(e) => {
        if (!multiline && e.key === "Enter") {
          e.preventDefault();
        }
      }}
      onPaste={(e) => {
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        const cleanText = multiline ? text : text.replace(/\r?\n/g, " ");
        document.execCommand("insertText", false, cleanText);
      }}
      className={cn(
        "outline-none",
        multiline ? "whitespace-pre-wrap break-words" : "whitespace-nowrap overflow-x-auto no-scrollbar",
        className
      )}
    />
  );
}

export function BulkNoticeModal({
  isOpen,
  onClose,
  selectedVendors,
  companyName,
  defaultSignoff,
  onConfirmSend,
}: BulkNoticeModalProps) {
  const defaultTemplates = useMemo(() => buildDefaultTemplates(), []);
  const [templates, setTemplates] =
    useState<Record<BulkNoticeCaseKey, BulkNoticeTemplate>>(defaultTemplates);
  const [activeCase, setActiveCase] = useState<BulkNoticeCaseKey>("EXPIRED");
  const [viewMode, setViewMode] = useState<"preview" | "edit">("preview");
  const [sampleIndexByCase, setSampleIndexByCase] = useState<
    Record<BulkNoticeCaseKey, number>
  >({
    EXPIRED: 0,
    ACTION_REQUIRED: 0,
    EXPIRING_SOON: 0,
    OTHER: 0,
  });
  const [activeField, setActiveField] = useState<"subject" | "body">("body");
  const [editorResetNonce, setEditorResetNonce] = useState(0);

  const subjectEditorRef = useRef<TokenizedEditorHandle | null>(null);
  const bodyEditorActionsRef = useRef<EmailBodyEditorActions | null>(null);

  useEscapeLayer(isOpen, onClose, 60);

  const groupedVendors = useMemo(() => {
    const groups: Record<BulkNoticeCaseKey, Vendor[]> = {
      EXPIRED: [],
      ACTION_REQUIRED: [],
      EXPIRING_SOON: [],
      OTHER: [],
    };
    for (const v of selectedVendors) {
      groups[classifyVendorCase(v)].push(v);
    }
    return groups;
  }, [selectedVendors]);

  const presentCases = useMemo(() => {
    const order: BulkNoticeCaseKey[] = [
      "EXPIRED",
      "ACTION_REQUIRED",
      "EXPIRING_SOON",
      "OTHER",
    ];
    return order.filter((k) => groupedVendors[k].length > 0);
  }, [groupedVendors]);

  const [wasOpen, setWasOpen] = useState(isOpen);

  // Reset modal state whenever opened
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setTemplates(buildDefaultTemplates());
      setViewMode("preview");
      setSampleIndexByCase({
        EXPIRED: 0,
        ACTION_REQUIRED: 0,
        EXPIRING_SOON: 0,
        OTHER: 0,
      });
      if (presentCases.length > 0) {
        setActiveCase(presentCases[0]);
      }
    }
  }

  const currentCase = presentCases.includes(activeCase)
    ? activeCase
    : presentCases[0] || "EXPIRED";
  const currentVendors = groupedVendors[currentCase] || [];
  const currentSampleIdx = Math.min(
    sampleIndexByCase[currentCase] || 0,
    Math.max(0, currentVendors.length - 1)
  );
  const sampleVendor = currentVendors[currentSampleIdx] || selectedVendors[0];
  const currentTemplate = templates[currentCase];
  const isCurrentCaseModified =
    currentTemplate.subject !== defaultTemplates[currentCase].subject ||
    currentTemplate.body !== defaultTemplates[currentCase].body ||
    currentTemplate.bodyHtml !== defaultTemplates[currentCase].bodyHtml;

  const sampleValues = useMemo(() => {
    if (!sampleVendor) return {};
    return getVendorTokenValues(sampleVendor, companyName, defaultSignoff);
  }, [sampleVendor, companyName, defaultSignoff]);

  const handleInsertToken = (token: string) => {
    if (activeField === "subject" && subjectEditorRef.current) {
      subjectEditorRef.current.insertToken(token);
      return;
    }
    const label = TOKEN_LABEL_MAP[token] || token.replace(/\{\{|\}\}/g, "");
    bodyEditorActionsRef.current?.insertToken(token, label);
  };

  const handleResetCaseTemplate = () => {
    setTemplates((prev) => ({
      ...prev,
      [currentCase]: { ...defaultTemplates[currentCase] },
    }));
    setEditorResetNonce((n) => n + 1);
  };

  const bodyInitialHtml = useMemo(
    () =>
      templates[currentCase]?.bodyHtml ||
      tokenizedTextToEditorHtml(
        templates[currentCase]?.body ?? defaultTemplates[currentCase].body,
        TOKEN_LABEL_MAP
      ),
    // Recompute only when switching case, opening modal, toggling edit, or clicking Reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentCase, isOpen, editorResetNonce, viewMode]
  );

  const handleSendAll = async () => {
    const dispatchItems: BulkNoticeDispatchItem[] = selectedVendors.map((v) => {
      const caseKey = classifyVendorCase(v);
      const tpl = templates[caseKey];
      const vals = getVendorTokenValues(v, companyName, defaultSignoff);
      return {
        vendor: v,
        caseKey,
        docType: vals["{{Document Type}}"],
        subject: interpolateTemplate(tpl.subject, vals),
        body: interpolateTemplate(tpl.body, vals),
        bodyHtml: interpolateTemplateHtml(tpl.bodyHtml, vals),
      };
    });
    await new Promise((r) => window.setTimeout(r, 360));
    onConfirmSend(dispatchItems);
  };

  return (
    <BottomSheet
      open={Boolean(isOpen && selectedVendors.length > 0)}
      onClose={onClose}
      ariaLabel="Review Bulk Compliance Notices"
      zIndexClass="z-70"
      maxWidthClass={viewMode === "edit" ? "sm:max-w-4xl" : "sm:max-w-2xl"}
      heightClassName="max-h-[92dvh] sm:max-h-[90dvh]"
      surfaceClassName="font-sans transition-[max-width] duration-200 ease-out"
    >
      {selectedVendors.length > 0 && (
        <>
            {/* Header */}
            <div className="sticky top-0 z-20 p-4 sm:p-5 border-b border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-800 dark:text-zinc-100 shadow-2xs shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-zinc-100 truncate">
                    Review Bulk Compliance Notices
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                    {selectedVendors.length} vendor{selectedVendors.length === 1 ? "" : "s"} selected across{" "}
                    {presentCases.length} compliance case{presentCases.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer transition-colors shrink-0"
                title="Close [Esc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {/* Case Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {presentCases.map((caseKey) => {
                  const meta = CASE_META[caseKey];
                  const count = groupedVendors[caseKey].length;
                  const isActive = currentCase === caseKey;
                  const isEdited =
                    templates[caseKey].subject !== defaultTemplates[caseKey].subject ||
                    templates[caseKey].body !== defaultTemplates[caseKey].body ||
                    templates[caseKey].bodyHtml !== defaultTemplates[caseKey].bodyHtml;

                  return (
                    <button
                      key={caseKey}
                      type="button"
                      onClick={() => setActiveCase(caseKey)}
                      className={cn(
                        "inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer",
                        isActive
                          ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-zinc-950 dark:border-white shadow-xs font-semibold"
                          : "bg-white dark:bg-zinc-900/70 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700"
                      )}
                    >
                      <span className={cn("w-2 h-2 rounded-full shrink-0", meta.dotClass)} />
                      <span>{meta.label}</span>
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none",
                          isActive
                            ? "bg-white/20 text-white dark:bg-black/15 dark:text-zinc-950"
                            : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"
                        )}
                      >
                        {count}
                      </span>
                      {isEdited && (
                        <span className="text-[10px] font-mono opacity-80">• edited</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Sample Vendor Bar + Preview/Edit Toggle */}
              {sampleVendor && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/50 px-3.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 shrink-0">
                      {viewMode === "preview" ? "Sample:" : "Editing case:"}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {viewMode === "preview"
                        ? sampleVendor.name
                        : `${CASE_META[currentCase].label} (${currentVendors.length})`}
                    </span>
                    {viewMode === "preview" && currentVendors.length > 1 && (
                      <div className="inline-flex items-center gap-1 ml-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSampleIndexByCase((prev) => ({
                              ...prev,
                              [currentCase]:
                                (currentSampleIdx - 1 + currentVendors.length) %
                                currentVendors.length,
                            }))
                          }
                          className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
                          title="Previous vendor in group"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 tabular-nums">
                          {currentSampleIdx + 1}/{currentVendors.length}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSampleIndexByCase((prev) => ({
                              ...prev,
                              [currentCase]:
                                (currentSampleIdx + 1) % currentVendors.length,
                            }))
                          }
                          className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
                          title="Next vendor in group"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isCurrentCaseModified && (
                      <button
                        type="button"
                        onClick={handleResetCaseTemplate}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}

                    <div className="inline-flex items-center p-0.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 border border-slate-300/70 dark:border-zinc-700/80 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setViewMode("preview")}
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium transition-all cursor-pointer",
                          viewMode === "preview"
                            ? "bg-white dark:bg-[#121318] text-slate-900 dark:text-white shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                        )}
                      >
                        <Eye className="w-3 h-3" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("edit")}
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium transition-all cursor-pointer",
                          viewMode === "edit"
                            ? "bg-white dark:bg-[#121318] text-slate-900 dark:text-white shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                        )}
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Content: Preview OR Side-by-Side Edit + Live Preview */}
              {viewMode === "preview" ? (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121318]/70 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-zinc-400 pb-2.5 border-b border-slate-100 dark:border-zinc-800/80">
                    <span className="truncate">
                      To: <span className="text-slate-800 dark:text-zinc-200">{sampleVendor?.contactEmail}</span>
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 shrink-0">
                      Highlighted fields adapt per vendor
                    </span>
                  </div>

                  <div className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-zinc-100 leading-relaxed">
                    {renderHighlightedPreview(currentTemplate.subject, sampleValues)}
                  </div>

                  <div className="text-xs sm:text-[13px] text-slate-700 dark:text-zinc-300 leading-relaxed pt-1 break-words">
                    {renderRichPreviewHtml(
                      currentTemplate.bodyHtml,
                      currentTemplate.body,
                      sampleValues
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                  {/* Left: Template Editor */}
                  <div className="space-y-3 flex flex-col">
                    {/* Compact Variable Chips */}
                    <div className="flex flex-wrap items-center gap-1">
                      {VARIABLE_TOKENS.map((tok) => (
                        <button
                          key={tok.key}
                          type="button"
                          onClick={() => handleInsertToken(tok.key)}
                          title={`Insert ${tok.key} at cursor`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 cursor-pointer transition-colors"
                        >
                          <Plus className="w-2.5 h-2.5 opacity-70" />
                          <span>{tok.label}</span>
                        </button>
                      ))}
                    </div>

                    {/* Subject */}
                    <div>
                      <label className="block text-[10.5px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                        Subject
                      </label>
                      <TokenizedTemplateEditor
                        editorRef={subjectEditorRef}
                        multiline={false}
                        value={currentTemplate.subject}
                        onFocusField={() => setActiveField("subject")}
                        onChange={(next) =>
                          setTemplates((prev) => ({
                            ...prev,
                            [currentCase]: {
                              ...prev[currentCase],
                              subject: next,
                            },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900/90 border border-slate-300 dark:border-zinc-700/80 text-xs text-slate-900 dark:text-zinc-100 focus:border-slate-500 dark:focus:border-zinc-500 transition-colors"
                      />
                    </div>

                    {/* Body (using shared EmailBodyEditor with floating format toolbar, undo/redo, emoji autocomplete & atomic variable pills) */}
                    <div className="flex-1 flex flex-col">
                      <label className="block text-[10.5px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                        Message
                      </label>
                      <EmailBodyEditor
                        initialText={defaultTemplates[currentCase].body}
                        initialHtml={bodyInitialHtml}
                        resetKey={`${currentCase}-${editorResetNonce}-${viewMode}`}
                        editorActionsRef={bodyEditorActionsRef}
                        onFocusField={() => setActiveField("body")}
                        onChange={(plainText, html) =>
                          setTemplates((prev) => ({
                            ...prev,
                            [currentCase]: {
                              ...prev[currentCase],
                              body: plainText,
                              bodyHtml: html,
                            },
                          }))
                        }
                        className="flex-1 min-h-[190px] max-h-[260px] text-xs bg-white dark:bg-zinc-900/90 border-slate-300 dark:border-zinc-700/80"
                      />
                    </div>
                  </div>

                  {/* Right: Live Rendered Preview */}
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#121318]/70 p-4 space-y-3 flex flex-col">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-zinc-400 pb-2 border-b border-slate-200/80 dark:border-zinc-800/80">
                      <span className="truncate">
                        Live Preview: <span className="text-slate-800 dark:text-zinc-200 font-semibold">{sampleVendor?.name}</span>
                      </span>
                      {currentVendors.length > 1 && (
                        <div className="inline-flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSampleIndexByCase((prev) => ({
                                ...prev,
                                [currentCase]:
                                  (currentSampleIdx - 1 + currentVendors.length) %
                                  currentVendors.length,
                              }))
                            }
                            className="p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
                            title="Previous sample vendor"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[10px] tabular-nums px-1">
                            {currentSampleIdx + 1}/{currentVendors.length}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSampleIndexByCase((prev) => ({
                                ...prev,
                                [currentCase]:
                                  (currentSampleIdx + 1) % currentVendors.length,
                              }))
                            }
                            className="p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
                            title="Next sample vendor"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-relaxed">
                      {renderHighlightedPreview(currentTemplate.subject, sampleValues)}
                    </div>

                    <div className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed flex-1 break-words">
                      {renderRichPreviewHtml(
                        currentTemplate.bodyHtml,
                        currentTemplate.body,
                        sampleValues
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Compact Recipients Summary */}
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 truncate">
                <span className="font-mono uppercase tracking-wider text-[10px] shrink-0">
                  Recipients ({currentVendors.length}):
                </span>
                <span className="truncate text-slate-700 dark:text-zinc-300">
                  {currentVendors.slice(0, 3).map((v) => v.name).join(", ")}
                  {currentVendors.length > 3 ? ` +${currentVendors.length - 3} more` : ""}
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-slate-200 dark:border-zinc-800/80 px-4 sm:px-5 py-3 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 hidden sm:inline">
                Each vendor receives the template matching their status
              </span>
              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-initial pill-btn pill-btn-glass text-xs text-center"
                >
                  Cancel
                </button>
                <ActionButton
                  onClick={handleSendAll}
                  icon={<Send className="w-3.5 h-3.5 shrink-0" />}
                  label={`Send ${selectedVendors.length} Notice${selectedVendors.length === 1 ? "" : "s"}`}
                  loadingLabel="Sending..."
                  successLabel="Sent"
                  className="flex-1 sm:flex-initial pill-btn pill-btn-solid text-xs font-semibold text-center"
                />
              </div>
            </div>
        </>
      )}
    </BottomSheet>
  );
}

