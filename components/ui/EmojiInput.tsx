"use client";

import React, { useRef, useState, useCallback } from "react";
import {
  EmojiEntry,
  detectClosingShortcode,
  detectPartialEmojiQuery,
  searchEmojis,
} from "@/lib/emojiCatalog";
import { EmojiAutocompleteBar, CaretAnchorRect } from "./EmojiAutocompleteBar";

function getInputCaretViewportRect(
  el: HTMLInputElement | HTMLTextAreaElement,
  caretIndex: number
): CaretAnchorRect {
  const elRect = el.getBoundingClientRect();
  if (typeof document === "undefined") {
    return { left: elRect.left + 12, top: elRect.top, bottom: elRect.bottom };
  }

  const cs = getComputedStyle(el);
  const mirror = document.createElement("div");
  const isTextarea = el.tagName === "TEXTAREA";

  mirror.style.position = "fixed";
  mirror.style.visibility = "hidden";
  mirror.style.pointerEvents = "none";
  mirror.style.top = "-9999px";
  mirror.style.left = "-9999px";
  mirror.style.boxSizing = cs.boxSizing;
  mirror.style.font = cs.font;
  mirror.style.fontFamily = cs.fontFamily;
  mirror.style.fontSize = cs.fontSize;
  mirror.style.fontWeight = cs.fontWeight;
  mirror.style.letterSpacing = cs.letterSpacing;
  mirror.style.lineHeight = cs.lineHeight;
  mirror.style.padding = cs.padding;
  mirror.style.border = cs.border;
  mirror.style.whiteSpace = isTextarea ? "pre-wrap" : "pre";
  mirror.style.wordWrap = isTextarea ? "break-word" : "normal";
  if (isTextarea) {
    mirror.style.width = `${el.clientWidth}px`;
  }

  mirror.textContent = el.value.slice(0, caretIndex);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);

  const markerLeft = marker.offsetLeft - el.scrollLeft;
  const markerTop = marker.offsetTop - el.scrollTop;
  const lineH = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3 || 18;
  document.body.removeChild(mirror);

  const left = Math.max(elRect.left + 8, Math.min(elRect.left + markerLeft, elRect.right - 16));
  const top = Math.max(elRect.top, Math.min(elRect.top + markerTop, elRect.bottom - lineH));
  return {
    left,
    top,
    bottom: top + lineH,
  };
}

export interface EmojiInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  value: string;
  onValueChange: (val: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function EmojiInput({
  value,
  onValueChange,
  onKeyDown,
  onBlur,
  inputRef: externalRef,
  ...rest
}: EmojiInputProps) {
  const internalRef = useRef<HTMLInputElement>(null);
  const setInputRef = (node: HTMLInputElement | null) => {
    internalRef.current = node;
    if (externalRef) {
      externalRef.current = node;
    }
  };
  const [queryState, setQueryState] = useState<{
    items: EmojiEntry[];
    startOffset: number;
    endOffset: number;
    anchorRect: CaretAnchorRect;
  } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const closePicker = useCallback(() => {
    setQueryState(null);
    setActiveIndex(0);
  }, []);

  const applyEmojiReplacement = useCallback(
    (emoji: string, startOffset: number, endOffset: number) => {
      const el = internalRef.current;
      const currentVal = el ? el.value : value;
      const nextVal =
        currentVal.slice(0, startOffset) + emoji + currentVal.slice(endOffset);
      const nextCaret = startOffset + emoji.length;

      onValueChange(nextVal);
      closePicker();

      requestAnimationFrame(() => {
        if (internalRef.current) {
          internalRef.current.focus();
          internalRef.current.setSelectionRange(nextCaret, nextCaret);
        }
      });
    },
    [value, onValueChange, closePicker]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const rawVal = el.value;
    const caret = el.selectionStart ?? rawVal.length;
    const beforeCaret = rawVal.slice(0, caret);

    // Method 1: Auto-convert completed :shortcode: -> emoji
    const closed = detectClosingShortcode(beforeCaret);
    if (closed) {
      const nextVal =
        rawVal.slice(0, closed.startOffset) +
        closed.emoji +
        rawVal.slice(closed.endOffset);
      const nextCaret = closed.startOffset + closed.emoji.length;
      onValueChange(nextVal);
      closePicker();
      requestAnimationFrame(() => {
        if (internalRef.current) {
          internalRef.current.setSelectionRange(nextCaret, nextCaret);
        }
      });
      return;
    }

    onValueChange(rawVal);

    // Method 2: Show horizontal emoji autocomplete bar for :query
    const partial = detectPartialEmojiQuery(beforeCaret);
    if (partial) {
      const matches = searchEmojis(partial.query);
      if (matches.length > 0) {
        const anchorRect = getInputCaretViewportRect(el, caret);
        setQueryState({
          items: matches,
          startOffset: partial.startOffset,
          endOffset: partial.endOffset,
          anchorRect,
        });
        setActiveIndex(0);
        return;
      }
    }
    closePicker();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (queryState && queryState.items.length > 0) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % queryState.items.length);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIndex((prev) =>
          (prev - 1 + queryState.items.length) % queryState.items.length
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = queryState.items[activeIndex] || queryState.items[0];
        if (chosen) {
          applyEmojiReplacement(
            chosen.emoji,
            queryState.startOffset,
            queryState.endOffset
          );
        }
        return;
      }
    }
    onKeyDown?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    closePicker();
    onBlur?.(e);
  };

  return (
    <>
      <input
        ref={setInputRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        {...rest}
      />
      <EmojiAutocompleteBar
        isOpen={Boolean(queryState)}
        items={queryState?.items || []}
        activeIndex={activeIndex}
        anchorRect={queryState?.anchorRect || null}
        onHoverIndex={setActiveIndex}
        onSelect={(entry) => {
          if (!queryState) return;
          applyEmojiReplacement(
            entry.emoji,
            queryState.startOffset,
            queryState.endOffset
          );
        }}
        onClose={closePicker}
      />
    </>
  );
}

export interface EmojiTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> {
  value: string;
  onValueChange: (val: string) => void;
}

export function EmojiTextarea({
  value,
  onValueChange,
  onKeyDown,
  onBlur,
  ...rest
}: EmojiTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [queryState, setQueryState] = useState<{
    items: EmojiEntry[];
    startOffset: number;
    endOffset: number;
    anchorRect: CaretAnchorRect;
  } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const closePicker = useCallback(() => {
    setQueryState(null);
    setActiveIndex(0);
  }, []);

  const applyEmojiReplacement = useCallback(
    (emoji: string, startOffset: number, endOffset: number) => {
      const el = textareaRef.current;
      const currentVal = el ? el.value : value;
      const nextVal =
        currentVal.slice(0, startOffset) + emoji + currentVal.slice(endOffset);
      const nextCaret = startOffset + emoji.length;

      onValueChange(nextVal);
      closePicker();

      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(nextCaret, nextCaret);
        }
      });
    },
    [value, onValueChange, closePicker]
  );

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const rawVal = el.value;
    const caret = el.selectionStart ?? rawVal.length;
    const beforeCaret = rawVal.slice(0, caret);

    const closed = detectClosingShortcode(beforeCaret);
    if (closed) {
      const nextVal =
        rawVal.slice(0, closed.startOffset) +
        closed.emoji +
        rawVal.slice(closed.endOffset);
      const nextCaret = closed.startOffset + closed.emoji.length;
      onValueChange(nextVal);
      closePicker();
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.setSelectionRange(nextCaret, nextCaret);
        }
      });
      return;
    }

    onValueChange(rawVal);

    const partial = detectPartialEmojiQuery(beforeCaret);
    if (partial) {
      const matches = searchEmojis(partial.query);
      if (matches.length > 0) {
        const anchorRect = getInputCaretViewportRect(el, caret);
        setQueryState({
          items: matches,
          startOffset: partial.startOffset,
          endOffset: partial.endOffset,
          anchorRect,
        });
        setActiveIndex(0);
        return;
      }
    }
    closePicker();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (queryState && queryState.items.length > 0) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % queryState.items.length);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIndex((prev) =>
          (prev - 1 + queryState.items.length) % queryState.items.length
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = queryState.items[activeIndex] || queryState.items[0];
        if (chosen) {
          applyEmojiReplacement(
            chosen.emoji,
            queryState.startOffset,
            queryState.endOffset
          );
        }
        return;
      }
    }
    onKeyDown?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    closePicker();
    onBlur?.(e);
  };

  return (
    <>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        {...rest}
      />
      <EmojiAutocompleteBar
        isOpen={Boolean(queryState)}
        items={queryState?.items || []}
        activeIndex={activeIndex}
        anchorRect={queryState?.anchorRect || null}
        onHoverIndex={setActiveIndex}
        onSelect={(entry) => {
          if (!queryState) return;
          applyEmojiReplacement(
            entry.emoji,
            queryState.startOffset,
            queryState.endOffset
          );
        }}
        onClose={closePicker}
      />
    </>
  );
}
