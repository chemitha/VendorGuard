"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  ListOrdered,
  List,
  Quote,
  MoreVertical,
} from "lucide-react";
import {
  EmojiEntry,
  detectClosingShortcode,
  detectPartialEmojiQuery,
  searchEmojis,
} from "@/lib/emojiCatalog";
import { useEscapeLayer } from "@/lib/escapeStack";
import { cn } from "@/lib/utils";
import { EmojiAutocompleteBar, CaretAnchorRect } from "./EmojiAutocompleteBar";

export interface EmailBodyEditorActions {
  insertToken: (token: string, label: string) => void;
}

export interface EmailBodyEditorProps {
  id?: string;
  initialText: string;
  initialHtml?: string;
  resetKey: string;
  onChange: (plainText: string, html: string) => void;
  onFocusField?: () => void;
  editorActionsRef?: React.MutableRefObject<EmailBodyEditorActions | null>;
  className?: string;
}

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  code: boolean;
  orderedList: boolean;
  unorderedList: boolean;
  blockquote: boolean;
}

interface EditorSnapshot {
  html: string;
  selStart: number | null;
  selEnd: number | null;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function plainTextToEditorHtml(text: string): string {
  const lines = text.split("\n");
  return lines
    .map((line) => (line.length === 0 ? "<div><br></div>" : `<div>${escapeHtml(line)}</div>`))
    .join("");
}

export const TOKEN_PILL_CLASS =
  "group/pill relative inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 font-mono text-[11px] font-semibold leading-tight select-none align-baseline";

export const TOKEN_REMOVE_BTN_CLASS =
  "absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-slate-800 text-white dark:bg-zinc-200 dark:text-zinc-950 flex items-center justify-center text-[9px] leading-none font-bold opacity-0 group-hover/pill:opacity-100 hover:scale-110 transition-all cursor-pointer shadow-xs z-10";

function buildTokenPillInnerHtml(label: string): string {
  return `${escapeHtml(label)}<span contenteditable="false" data-token-remove="true" role="button" aria-label="Remove ${escapeHtml(label)}" title="Remove variable" class="${TOKEN_REMOVE_BTN_CLASS}">&times;</span>`;
}

/**
 * Converts plain text containing `{{Token}}` placeholders into editor HTML with atomic non-editable pill spans.
 */
export function tokenizedTextToEditorHtml(
  text: string,
  tokenLabelMap: Record<string, string>
): string {
  const tokenKeys = Object.keys(tokenLabelMap);
  if (tokenKeys.length === 0) return plainTextToEditorHtml(text);
  const escaped = tokenKeys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "g");

  return text
    .split("\n")
    .map((line) => {
      if (line.length === 0) return "<div><br></div>";
      const htmlLine = line
        .split(regex)
        .map((part) => {
          if (part in tokenLabelMap) {
            return `<span contenteditable="false" data-token="${escapeHtml(part)}" class="${TOKEN_PILL_CLASS}">${buildTokenPillInnerHtml(tokenLabelMap[part])}</span>`;
          }
          return escapeHtml(part);
        })
        .join("");
      return `<div>${htmlLine}</div>`;
    })
    .join("");
}

/**
 * Produces email-client-safe inline-styled HTML for rich clipboard copy & outbound dispatch payloads.
 */
export function buildEmailReadyHtml(rawHtml: string): string {
  if (typeof DOMParser === "undefined") return rawHtml;
  const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, "text/html");
  const container = doc.body.firstElementChild as HTMLElement | null;
  if (!container) return rawHtml;

  container.querySelectorAll("blockquote").forEach((bq) => {
    bq.setAttribute(
      "style",
      "margin: 8px 0; padding: 2px 0 2px 12px; border-left: 3px solid #cbd5e1; color: #334155;"
    );
  });
  container.querySelectorAll("code").forEach((code) => {
    code.setAttribute(
      "style",
      "font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; background-color: #f1f5f9; color: #0f172a; padding: 1px 5px; border-radius: 4px;"
    );
  });
  container.querySelectorAll("ul").forEach((ul) => {
    ul.setAttribute("style", "margin: 6px 0; padding-left: 20px; list-style-type: disc;");
  });
  container.querySelectorAll("ol").forEach((ol) => {
    ol.setAttribute("style", "margin: 6px 0; padding-left: 20px; list-style-type: decimal;");
  });
  container.querySelectorAll("div, p").forEach((blk) => {
    if (!blk.getAttribute("style")) {
      blk.setAttribute("style", "margin: 0 0 2px 0;");
    }
  });

  return `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 14px; line-height: 1.6; color: #0f172a;">${container.innerHTML}</div>`;
}

/**
 * Sanitizes copied/pasted HTML so internal and external rich text preserves semantic formatting
 * (`b`, `i`, `s`, `code`, `ul`, `ol`, `li`, `blockquote`, links, paragraphs) while stripping dark/light CSS overrides.
 */
export function sanitizePastedHtml(rawHtml: string): string {
  if (typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(rawHtml, "text/html");

  const transformNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const src = node as HTMLElement;
    const tag = src.tagName.toUpperCase();

    if (
      tag === "SCRIPT" ||
      tag === "STYLE" ||
      tag === "META" ||
      tag === "LINK" ||
      tag === "HEAD" ||
      tag === "TITLE" ||
      tag === "XML"
    ) {
      return null;
    }

    if (tag === "BR") {
      return document.createElement("br");
    }

    const childFrag = document.createDocumentFragment();
    for (const child of Array.from(src.childNodes)) {
      const cleaned = transformNode(child);
      if (cleaned) childFrag.appendChild(cleaned);
    }

    // Preserve atomic variable token pills across paste/undo
    if (tag === "SPAN" && src.getAttribute("data-token")) {
      const tokenVal = src.getAttribute("data-token") || "";
      const pill = document.createElement("span");
      pill.setAttribute("contenteditable", "false");
      pill.setAttribute("data-token", tokenVal);
      pill.className = TOKEN_PILL_CLASS;
      const cloneWithoutBtn = src.cloneNode(true) as HTMLElement;
      cloneWithoutBtn.querySelectorAll('[data-token-remove="true"]').forEach((b) => b.remove());
      const label = (cloneWithoutBtn.textContent || "").trim() || tokenVal.replace(/\{\{|\}\}/g, "");
      pill.innerHTML = buildTokenPillInnerHtml(label);
      return pill;
    }

    // Handle spans/fonts that encode CSS formatting (e.g. Google Docs, Slack, Notion)
    if (tag === "SPAN" || tag === "FONT") {
      const style = src.style;
      const weight = style.fontWeight;
      const isBold =
        weight === "bold" || weight === "bolder" || (parseInt(weight, 10) || 0) >= 600;
      const isItalic = style.fontStyle === "italic";
      const dec = `${style.textDecoration} ${style.textDecorationLine}`.toLowerCase();
      const isStrike = dec.includes("line-through");
      const fontFam = (style.fontFamily || "").toLowerCase();
      const isMono =
        fontFam.includes("mono") || fontFam.includes("consolas") || fontFam.includes("courier");

      let wrapped: Node = childFrag;
      const wrapWith = (wrapperTag: string, inner: Node) => {
        const el = document.createElement(wrapperTag);
        el.appendChild(inner);
        return el;
      };
      if (isMono) wrapped = wrapWith("code", wrapped);
      if (isStrike) wrapped = wrapWith("s", wrapped);
      if (isItalic) wrapped = wrapWith("i", wrapped);
      if (isBold) wrapped = wrapWith("b", wrapped);
      return wrapped;
    }

    const TAG_MAP: Record<string, string> = {
      B: "b",
      STRONG: "b",
      I: "i",
      EM: "i",
      S: "s",
      DEL: "s",
      STRIKE: "s",
      U: "u",
      CODE: "code",
      PRE: "code",
      UL: "ul",
      OL: "ol",
      LI: "li",
      BLOCKQUOTE: "blockquote",
      DIV: "div",
      P: "div",
      H1: "div",
      H2: "div",
      H3: "div",
      H4: "div",
    };

    if (tag === "A") {
      const href = src.getAttribute("href") || "";
      if (/^(https?:|mailto:)/i.test(href.trim())) {
        const a = document.createElement("a");
        a.setAttribute("href", href.trim());
        a.appendChild(childFrag);
        return a;
      }
      return childFrag;
    }

    const mappedTag = TAG_MAP[tag];
    if (mappedTag) {
      const out = document.createElement(mappedTag);
      out.appendChild(childFrag);
      if ((mappedTag === "div" || mappedTag === "li") && out.childNodes.length === 0) {
        out.appendChild(document.createElement("br"));
      }
      return out;
    }

    return childFrag;
  };

  const wrapper = document.createElement("div");
  for (const child of Array.from(doc.body.childNodes)) {
    const cleaned = transformNode(child);
    if (cleaned) wrapper.appendChild(cleaned);
  }
  return wrapper.innerHTML;
}

export function editorHtmlToPlainText(root: HTMLElement): string {
  const extract = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || "";
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }
    const el = node as HTMLElement;
    const tokenAttr = el.getAttribute("data-token");
    if (tokenAttr) return tokenAttr;
    const tag = el.tagName.toUpperCase();

    if (tag === "BR") return "\n";

    if (tag === "CODE") {
      const inner = Array.from(el.childNodes).map(extract).join("");
      return inner ? `\`${inner}\`` : "";
    }

    if (tag === "UL") {
      const items = Array.from(el.children)
        .map((li) => `• ${extract(li).trim()}`)
        .join("\n");
      return `${items}\n`;
    }

    if (tag === "OL") {
      const items = Array.from(el.children)
        .map((li, idx) => `${idx + 1}. ${extract(li).trim()}`)
        .join("\n");
      return `${items}\n`;
    }

    if (tag === "BLOCKQUOTE") {
      const inner = Array.from(el.childNodes).map(extract).join("").trim();
      return (
        inner
          .split("\n")
          .map((l) => `> ${l}`)
          .join("\n") + "\n"
      );
    }

    const childText = Array.from(el.childNodes).map(extract).join("");

    if (tag === "DIV" || tag === "P" || tag === "LI") {
      if (childText === "\n") return "\n";
      return childText.endsWith("\n") ? childText : `${childText}\n`;
    }

    return childText;
  };

  const raw = Array.from(root.childNodes).map(extract).join("");
  return raw.replace(/\n+$/, "");
}

function getClosestTag(
  node: Node | null,
  tagName: string,
  stopAt: HTMLElement | null
): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== stopAt) {
    if (
      curr.nodeType === Node.ELEMENT_NODE &&
      (curr as HTMLElement).tagName.toUpperCase() === tagName
    ) {
      return curr as HTMLElement;
    }
    curr = curr.parentNode;
  }
  return null;
}

/**
 * Measures character offsets within all Text nodes inside `root` for reliable undo/redo selection restoration.
 */
function getSelectionOffsets(root: HTMLElement): { selStart: number | null; selEnd: number | null } {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return { selStart: null, selEnd: null };
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return { selStart: null, selEnd: null };
  }

  const measurePoint = (container: Node, offset: number): number => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let total = 0;
    let node = walker.nextNode();

    // If selection endpoint is an element node, walk until the child at `offset`
    if (container.nodeType !== Node.TEXT_NODE) {
      const targetChild = container.childNodes[offset] || null;
      const beforeRange = document.createRange();
      beforeRange.setStart(root, 0);
      if (targetChild) {
        beforeRange.setEndBefore(targetChild);
      } else {
        beforeRange.setEnd(container, container.childNodes.length);
      }
      return beforeRange.toString().length;
    }

    while (node) {
      if (node === container) {
        return total + offset;
      }
      total += (node.textContent || "").length;
      node = walker.nextNode();
    }
    return total;
  };

  return {
    selStart: measurePoint(range.startContainer, range.startOffset),
    selEnd: measurePoint(range.endContainer, range.endOffset),
  };
}

function restoreSelectionOffsets(
  root: HTMLElement,
  selStart: number | null,
  selEnd: number | null
) {
  if (selStart === null || selEnd === null) return;
  const sel = window.getSelection();
  if (!sel) return;

  const findPoint = (target: number): { node: Node; offset: number } | null => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let total = 0;
    let lastText: Node | null = null;
    let node = walker.nextNode();
    while (node) {
      lastText = node;
      const len = (node.textContent || "").length;
      if (total + len >= target) {
        return { node, offset: Math.max(0, target - total) };
      }
      total += len;
      node = walker.nextNode();
    }
    if (lastText) {
      return { node: lastText, offset: (lastText.textContent || "").length };
    }
    return { node: root, offset: root.childNodes.length };
  };

  const startPt = findPoint(selStart);
  const endPt = findPoint(selEnd);
  if (!startPt || !endPt) return;

  const range = document.createRange();
  range.setStart(startPt.node, startPt.offset);
  range.setEnd(endPt.node, endPt.offset);
  sel.removeAllRanges();
  sel.addRange(range);
}

/**
 * Unwraps an element in place by moving its children up to its parent, returning its moved child nodes.
 */
function unwrapElement(el: HTMLElement): Node[] {
  const parent = el.parentNode;
  if (!parent) return [];
  const children = Array.from(el.childNodes);
  for (const child of children) {
    parent.insertBefore(child, el);
  }
  parent.removeChild(el);
  return children;
}

/**
 * Returns preceding plain characters within the same line/block before `textNode`
 * for emoji boundary checks across inline tags, resetting cleanly at line breaks (`<br>`) and block boundaries.
 */
function getFallbackPrefixBeforeTextNode(root: HTMLElement, textNode: Text): string {
  const BLOCK_TAGS = new Set(["DIV", "P", "LI", "BLOCKQUOTE"]);
  let blockContainer: HTMLElement = root;
  let curr: Node | null = textNode.parentNode;
  while (curr && curr !== root) {
    if (
      curr.nodeType === Node.ELEMENT_NODE &&
      BLOCK_TAGS.has((curr as HTMLElement).tagName.toUpperCase())
    ) {
      blockContainer = curr as HTMLElement;
      break;
    }
    curr = curr.parentNode;
  }

  const walker = document.createTreeWalker(
    blockContainer,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
  );
  let linePrefix = "";
  let node = walker.nextNode();
  while (node && node !== textNode) {
    if (node.nodeType === Node.TEXT_NODE) {
      linePrefix += node.textContent || "";
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = (node as HTMLElement).tagName.toUpperCase();
      if (tag === "BR" || BLOCK_TAGS.has(tag) || tag === "UL" || tag === "OL") {
        linePrefix = "";
      }
    }
    node = walker.nextNode();
  }
  return linePrefix;
}

export function EmailBodyEditor({
  id,
  initialText,
  initialHtml,
  resetKey,
  onChange,
  onFocusField,
  editorActionsRef,
  className,
}: EmailBodyEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  // Atomic Undo/Redo history stack
  const historyRef = useRef<EditorSnapshot[]>([]);
  const historyIndexRef = useRef<number>(0);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Floating selection formatting toolbar state
  const [formatToolbar, setFormatToolbar] = useState<{
    rect: CaretAnchorRect;
    active: ActiveFormats;
  } | null>(null);
  const [showFormatOverflow, setShowFormatOverflow] = useState(false);

  // Floating emoji autocomplete state
  const [emojiQuery, setEmojiQuery] = useState<{
    items: EmojiEntry[];
    textNode: Text;
    startOffset: number;
    endOffset: number;
    anchorRect: CaretAnchorRect;
  } | null>(null);
  const [emojiActiveIndex, setEmojiActiveIndex] = useState(0);

  const closeEmojiPicker = useCallback(() => {
    setEmojiQuery(null);
    setEmojiActiveIndex(0);
  }, []);

  const closeFormatOverflow = useCallback(() => {
    setShowFormatOverflow(false);
  }, []);

  const closeFormatToolbar = useCallback(() => {
    setShowFormatOverflow(false);
    setFormatToolbar(null);
  }, []);

  // Top-most Escape handling: emoji picker (95) -> overflow menu (94) -> selection toolbar (93)
  useEscapeLayer(Boolean(emojiQuery && emojiQuery.items.length > 0), closeEmojiPicker, 95);
  useEscapeLayer(Boolean(formatToolbar) && showFormatOverflow && !emojiQuery, closeFormatOverflow, 94);
  useEscapeLayer(Boolean(formatToolbar) && !showFormatOverflow && !emojiQuery, closeFormatToolbar, 93);

  const commitHistorySnapshot = useCallback((customHtml?: string) => {
    const el = editorRef.current;
    if (!el) return;
    const html = customHtml ?? el.innerHTML;
    const idx = historyIndexRef.current;
    const current = historyRef.current[idx];
    if (current && current.html === html) return;

    const { selStart, selEnd } = getSelectionOffsets(el);
    const sliced = historyRef.current.slice(0, idx + 1);
    sliced.push({ html, selStart, selEnd });
    if (sliced.length > 100) {
      sliced.shift();
    }
    historyRef.current = sliced;
    historyIndexRef.current = sliced.length - 1;
  }, []);

  const syncPreCommandSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    const idx = historyIndexRef.current;
    const current = historyRef.current[idx];
    if (current && el.innerHTML !== current.html) {
      commitHistorySnapshot();
    } else if (current) {
      const { selStart, selEnd } = getSelectionOffsets(el);
      current.selStart = selStart;
      current.selEnd = selEnd;
    }
  }, [commitHistorySnapshot]);

  // Initialize / reset editor DOM whenever initialText, initialHtml, or resetKey changes
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const initHtml =
      initialHtml && initialHtml.trim().length > 0
        ? initialHtml
        : plainTextToEditorHtml(initialText);
    el.innerHTML = initHtml;
    historyRef.current = [{ html: initHtml, selStart: null, selEnd: null }];
    historyIndexRef.current = 0;
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  }, [initialText, initialHtml, resetKey]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    onChange(editorHtmlToPlainText(el), el.innerHTML);
  }, [onChange]);

  const savedRangeRef = useRef<Range | null>(null);

  const saveCurrentSelection = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
      const currSnap = historyRef.current[historyIndexRef.current];
      if (currSnap && el.innerHTML === currSnap.html) {
        const { selStart, selEnd } = getSelectionOffsets(el);
        currSnap.selStart = selStart;
        currSnap.selEnd = selEnd;
      }
    }
  }, []);

  useEffect(() => {
    if (!editorActionsRef) return;
    editorActionsRef.current = {
      insertToken: (token: string, label: string) => {
        const el = editorRef.current;
        if (!el) return;
        el.focus();
        syncPreCommandSelection();

        const sel = window.getSelection();
        const pill = document.createElement("span");
        pill.setAttribute("contenteditable", "false");
        pill.setAttribute("data-token", token);
        pill.className = TOKEN_PILL_CLASS;
        pill.innerHTML = buildTokenPillInnerHtml(label);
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
        commitHistorySnapshot();
        emitChange();
      },
    };
    return () => {
      editorActionsRef.current = null;
    };
  }, [editorActionsRef, syncPreCommandSelection, commitHistorySnapshot, emitChange]);

  const readActiveFormats = useCallback((range: Range): ActiveFormats => {
    const el = editorRef.current;
    const safeQuery = (cmd: string) => {
      try {
        return document.queryCommandState(cmd);
      } catch {
        return false;
      }
    };
    return {
      bold: safeQuery("bold"),
      italic: safeQuery("italic"),
      underline: safeQuery("underline"),
      strike: safeQuery("strikeThrough"),
      code: Boolean(getClosestTag(range.commonAncestorContainer, "CODE", el)),
      orderedList: safeQuery("insertOrderedList"),
      unorderedList: safeQuery("insertUnorderedList"),
      blockquote: Boolean(getClosestTag(range.commonAncestorContainer, "BLOCKQUOTE", el)),
    };
  }, []);

  const updateSelectionToolbar = useCallback(() => {
    const el = editorRef.current;
    if (!el || typeof window === "undefined") {
      setShowFormatOverflow(false);
      setFormatToolbar(null);
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      setShowFormatOverflow(false);
      setFormatToolbar(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (
      range.collapsed ||
      !el.contains(range.commonAncestorContainer) ||
      range.toString().trim().length === 0
    ) {
      setShowFormatOverflow(false);
      setFormatToolbar(null);
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setShowFormatOverflow(false);
      setFormatToolbar(null);
      return;
    }

    setFormatToolbar({
      rect: {
        left: rect.left + rect.width / 2,
        top: rect.top,
        bottom: rect.bottom,
      },
      active: readActiveFormats(range),
    });
  }, [readActiveFormats]);

  useEffect(() => {
    const handleSelectionChange = () => {
      updateSelectionToolbar();
    };
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => document.removeEventListener("selectionchange", handleSelectionChange);
  }, [updateSelectionToolbar]);

  const performUndo = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }

    const preUndoOffsets = getSelectionOffsets(el);
    const current = historyRef.current[historyIndexRef.current];
    if (current && el.innerHTML !== current.html) {
      // Save unsaved typing buffer so Redo can recover it cleanly
      commitHistorySnapshot();
    }

    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    const prev = historyRef.current[historyIndexRef.current];
    el.innerHTML = prev.html;
    el.focus();
    if (prev.selStart !== null && prev.selEnd !== null) {
      restoreSelectionOffsets(el, prev.selStart, prev.selEnd);
    } else {
      restoreSelectionOffsets(el, preUndoOffsets.selStart, preUndoOffsets.selEnd);
    }
    closeEmojiPicker();
    emitChange();
    requestAnimationFrame(() => updateSelectionToolbar());
  }, [closeEmojiPicker, commitHistorySnapshot, emitChange, updateSelectionToolbar]);

  const performRedo = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (historyIndexRef.current >= historyRef.current.length - 1) return;

    historyIndexRef.current += 1;
    const next = historyRef.current[historyIndexRef.current];
    el.innerHTML = next.html;
    el.focus();
    restoreSelectionOffsets(el, next.selStart, next.selEnd);
    closeEmojiPicker();
    emitChange();
    requestAnimationFrame(() => updateSelectionToolbar());
  }, [closeEmojiPicker, emitChange, updateSelectionToolbar]);

  const replaceTextNodeRangeWithEmoji = useCallback(
    (textNode: Text, startOffset: number, endOffset: number, emoji: string) => {
      const el = editorRef.current;
      if (!el) return;
      syncPreCommandSelection();

      const content = textNode.textContent || "";
      const nextText = content.slice(0, startOffset) + emoji + content.slice(endOffset);
      textNode.textContent = nextText;

      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        const nextPos = Math.min(startOffset + emoji.length, nextText.length);
        range.setStart(textNode, nextPos);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }

      closeEmojiPicker();
      commitHistorySnapshot();
      emitChange();
    },
    [closeEmojiPicker, commitHistorySnapshot, emitChange, syncPreCommandSelection]
  );

  const handleInput = (e: React.FormEvent<HTMLDivElement>) => {
    emitChange();

    const nativeEvent = e.nativeEvent as InputEvent | undefined;
    const inputData = nativeEvent?.data ?? null;
    const inputType = nativeEvent?.inputType ?? "";

    // Commit typing snapshot immediately on space / newline / delete-word boundaries, otherwise debounce
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (
      inputData === " " ||
      inputType === "insertParagraph" ||
      inputType === "insertLineBreak"
    ) {
      commitHistorySnapshot();
    } else {
      typingTimerRef.current = setTimeout(() => {
        commitHistorySnapshot();
        typingTimerRef.current = null;
      }, 380);
    }

    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) {
      closeEmojiPicker();
      return;
    }

    const range = sel.getRangeAt(0);
    if (!range.collapsed || !el.contains(range.startContainer)) {
      closeEmojiPicker();
      return;
    }

    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) {
      closeEmojiPicker();
      return;
    }

    const textNode = node as Text;
    const caret = range.startOffset;
    const beforeCaret = (textNode.textContent || "").slice(0, caret);
    const fallbackPrefix = getFallbackPrefixBeforeTextNode(el, textNode);

    // Method 1: Instant :shortcode: -> emoji
    const closed = detectClosingShortcode(beforeCaret, fallbackPrefix);
    if (closed) {
      replaceTextNodeRangeWithEmoji(
        textNode,
        closed.startOffset,
        closed.endOffset,
        closed.emoji
      );
      return;
    }

    // Method 2: Partial :query -> horizontal floating emoji picker
    const partial = detectPartialEmojiQuery(beforeCaret, fallbackPrefix);
    if (partial) {
      const matches = searchEmojis(partial.query);
      if (matches.length > 0) {
        const rect = range.getBoundingClientRect();
        const fallback = el.getBoundingClientRect();
        setEmojiQuery({
          items: matches,
          textNode,
          startOffset: partial.startOffset,
          endOffset: partial.endOffset,
          anchorRect:
            rect.height > 0
              ? { left: rect.left, top: rect.top, bottom: rect.bottom }
              : { left: fallback.left + 16, top: fallback.top + 16, bottom: fallback.top + 36 },
        });
        setEmojiActiveIndex(0);
        return;
      }
    }

    closeEmojiPicker();
  };

  const applyFormat = useCallback(
    (kind: "bold" | "italic" | "underline" | "strike" | "code" | "ol" | "ul" | "quote") => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();

      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);

      syncPreCommandSelection();

      try {
        document.execCommand("styleWithCSS", false, "false");
      } catch {
        // Ignore in browsers that reject styleWithCSS
      }

      if (kind === "bold") {
        document.execCommand("bold");
      } else if (kind === "italic") {
        document.execCommand("italic");
      } else if (kind === "underline") {
        document.execCommand("underline");
      } else if (kind === "strike") {
        document.execCommand("strikeThrough");
      } else if (kind === "ol") {
        document.execCommand("insertOrderedList");
      } else if (kind === "ul") {
        document.execCommand("insertUnorderedList");
      } else if (kind === "quote") {
        const existingQuote = getClosestTag(range.commonAncestorContainer, "BLOCKQUOTE", el);
        if (existingQuote) {
          // Convert blockquote cleanly back into div blocks without browser italic leakage
          const replacement = document.createElement("div");
          while (existingQuote.firstChild) {
            replacement.appendChild(existingQuote.firstChild);
          }
          existingQuote.parentNode?.replaceChild(replacement, existingQuote);
          const nextRange = document.createRange();
          nextRange.selectNodeContents(replacement);
          sel.removeAllRanges();
          sel.addRange(nextRange);
        } else {
          document.execCommand("formatBlock", false, "blockquote");
        }
      } else if (kind === "code") {
        const existingCode = getClosestTag(range.commonAncestorContainer, "CODE", el);
        if (existingCode) {
          const moved = unwrapElement(existingCode);
          if (moved.length > 0) {
            const nextRange = document.createRange();
            nextRange.setStartBefore(moved[0]);
            nextRange.setEndAfter(moved[moved.length - 1]);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }
        } else if (!range.collapsed) {
          const frag = range.extractContents();
          const hasBlocks = Boolean(frag.querySelector("div, p, li, blockquote"));
          if (hasBlocks) {
            // Wrap inline text inside each block separately so <code> never wraps block <div>s
            frag.querySelectorAll("div, p, li, blockquote").forEach((blk) => {
              const innerText = blk.textContent || "";
              if (innerText.trim().length > 0) {
                const codeEl = document.createElement("code");
                while (blk.firstChild) {
                  codeEl.appendChild(blk.firstChild);
                }
                blk.appendChild(codeEl);
              }
            });
            const insertedNodes = Array.from(frag.childNodes);
            range.insertNode(frag);
            if (insertedNodes.length > 0) {
              const nextRange = document.createRange();
              nextRange.setStartBefore(insertedNodes[0]);
              nextRange.setEndAfter(insertedNodes[insertedNodes.length - 1]);
              sel.removeAllRanges();
              sel.addRange(nextRange);
            }
          } else {
            const codeEl = document.createElement("code");
            codeEl.appendChild(frag);
            range.insertNode(codeEl);
            const nextRange = document.createRange();
            nextRange.selectNodeContents(codeEl);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }
        }
      }

      commitHistorySnapshot();
      emitChange();
      requestAnimationFrame(() => updateSelectionToolbar());
    },
    [commitHistorySnapshot, emitChange, syncPreCommandSelection, updateSelectionToolbar]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Handle Emoji Picker keyboard navigation when open
    if (emojiQuery && emojiQuery.items.length > 0) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setEmojiActiveIndex((prev) => (prev + 1) % emojiQuery.items.length);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setEmojiActiveIndex(
          (prev) => (prev - 1 + emojiQuery.items.length) % emojiQuery.items.length
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = emojiQuery.items[emojiActiveIndex] || emojiQuery.items[0];
        if (chosen) {
          replaceTextNodeRangeWithEmoji(
            emojiQuery.textNode,
            emojiQuery.startOffset,
            emojiQuery.endOffset,
            chosen.emoji
          );
        }
        return;
      }
    }

    // List keyboard behavior:
    // - Enter OR Shift+Enter on non-empty <li> -> one clean new list item linebreak
    // - Enter on empty <li> (2nd Enter) -> cancel/break out of list on the exact same line
    if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (el && sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (el.contains(range.startContainer)) {
          const li = getClosestTag(range.startContainer, "LI", el);
          const listEl = li
            ? getClosestTag(li, "UL", el) || getClosestTag(li, "OL", el)
            : null;

          if (li && listEl) {
            e.preventDefault();
            syncPreCommandSelection();

            if (!range.collapsed) {
              range.deleteContents();
            }

            const isLiEmpty =
              (li.textContent || "").replace(/\u200B/g, "").trim().length === 0;

            if (isLiEmpty && !e.shiftKey) {
              // Break / exit list on this exact same line
              const exitDiv = document.createElement("div");
              exitDiv.appendChild(document.createElement("br"));

              const allItems = Array.from(listEl.children);
              const liIndex = allItems.indexOf(li);
              const trailingItems = allItems.slice(liIndex + 1);
              listEl.removeChild(li);

              if (listEl.children.length === 0 && trailingItems.length === 0) {
                listEl.parentNode?.replaceChild(exitDiv, listEl);
              } else {
                listEl.parentNode?.insertBefore(exitDiv, listEl.nextSibling);
                if (trailingItems.length > 0) {
                  const newList = document.createElement(listEl.tagName.toLowerCase());
                  trailingItems.forEach((item) => newList.appendChild(item));
                  exitDiv.parentNode?.insertBefore(newList, exitDiv.nextSibling);
                }
              }

              const nextRange = document.createRange();
              nextRange.setStart(exitDiv, 0);
              nextRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(nextRange);
            } else {
              // Split / append a single clean next list item (Enter OR Shift+Enter)
              const tailRange = document.createRange();
              tailRange.setStart(range.endContainer, range.endOffset);
              tailRange.setEnd(li, li.childNodes.length);
              const trailingFrag = tailRange.extractContents();

              if ((li.textContent || "").replace(/\u200B/g, "").trim().length === 0) {
                li.innerHTML = "<br>";
              }

              const newLi = document.createElement("li");
              newLi.appendChild(trailingFrag);
              const hasTrailingContent =
                (newLi.textContent || "").replace(/\u200B/g, "").trim().length > 0;
              if (!hasTrailingContent) {
                newLi.innerHTML = "<br>";
              }

              listEl.insertBefore(newLi, li.nextSibling);

              const nextRange = document.createRange();
              nextRange.setStart(newLi, 0);
              nextRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(nextRange);
            }

            commitHistorySnapshot();
            emitChange();
            requestAnimationFrame(() => updateSelectionToolbar());
            return;
          }
        }
      }
    }

    // Standard rich-text + Undo/Redo keyboard shortcuts inside email body
    if ((e.metaKey || e.ctrlKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        performUndo();
        return;
      }
      if ((k === "z" && e.shiftKey) || (k === "y" && !e.shiftKey)) {
        e.preventDefault();
        performRedo();
        return;
      }
      if (k === "b") {
        e.preventDefault();
        applyFormat("bold");
        return;
      }
      if (k === "i") {
        e.preventDefault();
        applyFormat("italic");
        return;
      }
      if (k === "u") {
        e.preventDefault();
        applyFormat("underline");
        return;
      }
      if (k === "e") {
        e.preventDefault();
        applyFormat("code");
        return;
      }
      if (e.shiftKey && k === "s") {
        e.preventDefault();
        applyFormat("strike");
        return;
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const el = editorRef.current;
    if (!el) return;
    e.preventDefault();

    syncPreCommandSelection();

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();

    const htmlData = e.clipboardData.getData("text/html");
    const sanitized = htmlData ? sanitizePastedHtml(htmlData) : "";

    if (sanitized && sanitized.trim().length > 0) {
      const container = document.createElement("div");
      container.innerHTML = sanitized;
      const frag = document.createDocumentFragment();
      let lastNode: Node | null = null;
      while (container.firstChild) {
        lastNode = container.firstChild;
        frag.appendChild(container.firstChild);
      }
      range.insertNode(frag);
      if (lastNode) {
        const nextRange = document.createRange();
        nextRange.setStartAfter(lastNode);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
    } else {
      const text = e.clipboardData.getData("text/plain");
      const lines = text.split(/\r?\n/);
      const frag = document.createDocumentFragment();
      let lastNode: Node | null = null;
      lines.forEach((line, i) => {
        if (i > 0) {
          const br = document.createElement("br");
          frag.appendChild(br);
          lastNode = br;
        }
        if (line.length > 0) {
          const tn = document.createTextNode(line);
          frag.appendChild(tn);
          lastNode = tn;
        }
      });
      range.insertNode(frag);
      if (lastNode) {
        const nextRange = document.createRange();
        nextRange.setStartAfter(lastNode);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
    }

    commitHistorySnapshot();
    emitChange();
    requestAnimationFrame(() => updateSelectionToolbar());
  };

  const primaryToolbarButtons: Array<{
    key: "bold" | "italic" | "underline" | "strike";
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    isActive: boolean;
  }> = formatToolbar
    ? [
        { key: "bold", label: "Bold (Ctrl/Cmd+B)", Icon: Bold, isActive: formatToolbar.active.bold },
        {
          key: "italic",
          label: "Italic (Ctrl/Cmd+I)",
          Icon: Italic,
          isActive: formatToolbar.active.italic,
        },
        {
          key: "underline",
          label: "Underline (Ctrl/Cmd+U)",
          Icon: Underline,
          isActive: formatToolbar.active.underline,
        },
        {
          key: "strike",
          label: "Strikethrough (Ctrl/Cmd+Shift+S)",
          Icon: Strikethrough,
          isActive: formatToolbar.active.strike,
        },
      ]
    : [];

  const overflowToolbarButtons: Array<{
    key: "code" | "ol" | "ul" | "quote";
    label: string;
    shortcut?: string;
    Icon: React.ComponentType<{ className?: string }>;
    isActive: boolean;
  }> = formatToolbar
    ? [
        {
          key: "code",
          label: "Monospace",
          shortcut: "Ctrl+E",
          Icon: Code,
          isActive: formatToolbar.active.code,
        },
        {
          key: "ul",
          label: "Bullet list",
          Icon: List,
          isActive: formatToolbar.active.unorderedList,
        },
        {
          key: "ol",
          label: "Numbered list",
          Icon: ListOrdered,
          isActive: formatToolbar.active.orderedList,
        },
        {
          key: "quote",
          label: "Quote",
          Icon: Quote,
          isActive: formatToolbar.active.blockquote,
        },
      ]
    : [];

  const hasActiveOverflowFormat = overflowToolbarButtons.some((b) => b.isActive);

  const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1024;
  const toolbarWidth = 196;
  const toolbarLeft = formatToolbar
    ? Math.max(
        12,
        Math.min(formatToolbar.rect.left - toolbarWidth / 2, viewportWidth - toolbarWidth - 12)
      )
    : 0;
  const toolbarShowBelow = formatToolbar ? formatToolbar.rect.top < 64 : false;
  const toolbarTop = formatToolbar
    ? toolbarShowBelow
      ? formatToolbar.rect.bottom + 8
      : formatToolbar.rect.top - 48
    : 0;
  const openOverflowBelow = formatToolbar ? formatToolbar.rect.top < 220 : false;

  return (
    <>
      <div
        id={id}
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        onFocus={() => {
          onFocusField?.();
        }}
        onMouseDown={(e) => {
          const removeBtn = (e.target as HTMLElement).closest('[data-token-remove="true"]');
          if (removeBtn) {
            e.preventDefault();
            e.stopPropagation();
            const pill = removeBtn.closest('[data-token]');
            if (pill && editorRef.current?.contains(pill)) {
              syncPreCommandSelection();
              const parent = pill.parentNode;
              const nextSibling = pill.nextSibling;
              pill.remove();
              const sel = window.getSelection();
              if (sel && parent) {
                const r = document.createRange();
                if (nextSibling && parent.contains(nextSibling)) {
                  r.setStartBefore(nextSibling);
                } else {
                  r.selectNodeContents(parent);
                  r.collapse(false);
                }
                r.collapse(true);
                sel.removeAllRanges();
                sel.addRange(r);
              }
              commitHistorySnapshot();
              emitChange();
            }
          }
        }}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onMouseUp={() => {
          saveCurrentSelection();
          requestAnimationFrame(updateSelectionToolbar);
        }}
        onKeyUp={() => {
          saveCurrentSelection();
          requestAnimationFrame(updateSelectionToolbar);
        }}
        onPaste={handlePaste}
        onBlur={() => {
          saveCurrentSelection();
          commitHistorySnapshot();
          closeEmojiPicker();
          setTimeout(() => {
            const active = document.activeElement;
            if (active !== editorRef.current) {
              setShowFormatOverflow(false);
              setFormatToolbar(null);
            }
          }, 80);
        }}
        className={cn(
          "w-full min-h-[192px] max-h-[280px] overflow-y-auto px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950/80 border border-slate-300 dark:border-zinc-800 text-slate-900 dark:text-zinc-200 focus:border-slate-500 dark:focus:border-zinc-600 outline-none leading-relaxed font-sans shadow-2xs transition-colors",
          "[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-0 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-0",
          "[&_blockquote]:not-italic [&_blockquote]:border-l-2 [&_blockquote]:border-slate-400 dark:[&_blockquote]:border-zinc-500 [&_blockquote]:pl-3 [&_blockquote]:my-1.5 [&_blockquote]:text-slate-700 dark:[&_blockquote]:text-zinc-300",
          "[&_code]:font-mono [&_code]:text-[11px] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:bg-slate-200/85 dark:[&_code]:bg-zinc-800",
          className
        )}
      />

      {/* Floating Selection Formatting Toolbar (Email Body Only — theme-matched to Emoji bar) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {formatToolbar && !emojiQuery && (
              <motion.div
                key="email-selection-format-toolbar"
                initial={{ opacity: 0, y: toolbarShowBelow ? -4 : 4, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: toolbarShowBelow ? -4 : 4, scale: 0.95 }}
                transition={{ duration: 0.12, ease: "easeOut" }}
                style={{
                  position: "fixed",
                  left: toolbarLeft,
                  top: toolbarTop,
                }}
                onMouseDown={(e) => e.preventDefault()}
                role="toolbar"
                aria-label="Text formatting"
                className="z-90 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white/95 dark:bg-zinc-900/95 text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-zinc-700/80 shadow-xl dark:shadow-2xl backdrop-blur-md select-none"
              >
                {primaryToolbarButtons.map(({ key, label, Icon, isActive }) => (
                  <button
                    key={key}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={isActive}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormat(key)}
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer",
                      isActive
                        ? "bg-slate-900 text-white shadow-2xs dark:bg-white/20 dark:text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}

                <span
                  className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-zinc-700/80 shrink-0"
                  aria-hidden="true"
                />

                <div className="relative">
                  <button
                    type="button"
                    title="More formatting options"
                    aria-label="More formatting options"
                    aria-expanded={showFormatOverflow}
                    aria-haspopup="menu"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowFormatOverflow((prev) => !prev)}
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer",
                      showFormatOverflow || hasActiveOverflowFormat
                        ? "bg-slate-900 text-white shadow-2xs dark:bg-white/20 dark:text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                    )}
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </button>

                  <AnimatePresence>
                    {showFormatOverflow && (
                      <motion.div
                        key="email-format-overflow-menu"
                        initial={{ opacity: 0, y: openOverflowBelow ? -4 : 4, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: openOverflowBelow ? -4 : 4, scale: 0.96 }}
                        transition={{ duration: 0.12, ease: "easeOut" }}
                        role="menu"
                        aria-label="More text formatting"
                        onMouseDown={(e) => e.preventDefault()}
                        className={cn(
                          "absolute right-0 w-44 p-1.5 rounded-2xl bg-white/95 dark:bg-zinc-900/95 border border-slate-200/90 dark:border-zinc-700/80 shadow-xl dark:shadow-2xl backdrop-blur-md space-y-0.5",
                          openOverflowBelow ? "top-full mt-2" : "bottom-full mb-2"
                        )}
                      >
                        {overflowToolbarButtons.map(
                          ({ key, label, shortcut, Icon, isActive }) => (
                            <button
                              key={key}
                              type="button"
                              role="menuitemcheckbox"
                              aria-checked={isActive}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                applyFormat(key);
                                setShowFormatOverflow(false);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer",
                                isActive
                                  ? "bg-slate-900 text-white dark:bg-white/20 dark:text-white"
                                  : "text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-zinc-200 dark:hover:bg-white/10 dark:hover:text-white"
                              )}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{label}</span>
                              </span>
                              {shortcut && (
                                <span
                                  className={cn(
                                    "text-[10px] font-mono shrink-0",
                                    isActive
                                      ? "text-white/75"
                                      : "text-slate-400 dark:text-zinc-500"
                                  )}
                                >
                                  {shortcut}
                                </span>
                              )}
                            </button>
                          )
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Floating Horizontal Emoji Autocomplete Picker */}
      <EmojiAutocompleteBar
        isOpen={Boolean(emojiQuery)}
        items={emojiQuery?.items || []}
        activeIndex={emojiActiveIndex}
        anchorRect={emojiQuery?.anchorRect || null}
        onHoverIndex={setEmojiActiveIndex}
        onSelect={(entry) => {
          if (!emojiQuery) return;
          replaceTextNodeRangeWithEmoji(
            emojiQuery.textNode,
            emojiQuery.startOffset,
            emojiQuery.endOffset,
            entry.emoji
          );
        }}
        onClose={closeEmojiPicker}
      />
    </>
  );
}

