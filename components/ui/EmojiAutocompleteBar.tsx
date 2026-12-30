"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { EmojiEntry } from "@/lib/emojiCatalog";
import { useEscapeLayer } from "@/lib/escapeStack";
import { cn } from "@/lib/utils";

export interface CaretAnchorRect {
  left: number;
  top: number;
  bottom: number;
}

export interface EmojiAutocompleteBarProps {
  isOpen: boolean;
  items: EmojiEntry[];
  activeIndex: number;
  anchorRect: CaretAnchorRect | null;
  onSelect: (entry: EmojiEntry) => void;
  onHoverIndex: (index: number) => void;
  onClose: () => void;
}

export function EmojiAutocompleteBar({
  isOpen,
  items,
  activeIndex,
  anchorRect,
  onSelect,
  onHoverIndex,
  onClose,
}: EmojiAutocompleteBarProps) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Register above NoticeEmailModal / SettingsModal so Escape dismisses only the emoji bar
  useEscapeLayer(isOpen && items.length > 0, onClose, 95);

  useEffect(() => {
    if (!isOpen) return;
    const activeBtn = itemRefs.current[activeIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "smooth",
      });
    }
  }, [isOpen, activeIndex]);

  if (typeof document === "undefined" || !anchorRect) return null;

  const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1024;
  const barWidth = Math.min(316, viewportWidth - 24);
  const clampedLeft = Math.max(
    12,
    Math.min(anchorRect.left - 12, viewportWidth - barWidth - 12)
  );
  const showBelow = anchorRect.top < 64;
  const topPos = showBelow ? anchorRect.bottom + 8 : anchorRect.top - 48;

  return createPortal(
    <AnimatePresence>
      {isOpen && items.length > 0 && (
        <motion.div
          key="emoji-autocomplete-bar"
          initial={{ opacity: 0, y: showBelow ? -4 : 4, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: showBelow ? -4 : 4, scale: 0.95 }}
          transition={{ duration: 0.12, ease: "easeOut" }}
          style={{
            position: "fixed",
            left: clampedLeft,
            top: topPos,
            maxWidth: barWidth,
          }}
          onMouseDown={(e) => e.preventDefault()}
          role="listbox"
          aria-label="Emoji suggestions"
          className="z-90 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white/95 dark:bg-zinc-900/95 text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-zinc-700/80 shadow-xl dark:shadow-2xl backdrop-blur-md overflow-x-auto no-scrollbar select-none"
        >
          {items.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={`${item.shortcode}-${idx}`}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isActive}
                title={`:${item.shortcode}:`}
                onMouseEnter={() => onHoverIndex(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onSelect(item)}
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center text-lg leading-none shrink-0 cursor-pointer transition-all",
                  isActive
                    ? "bg-slate-900/10 ring-1 ring-slate-900/25 dark:bg-white/20 dark:ring-1 dark:ring-white/35 scale-105"
                    : "hover:bg-slate-100 dark:hover:bg-white/10"
                )}
              >
                {item.emoji}
              </button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
