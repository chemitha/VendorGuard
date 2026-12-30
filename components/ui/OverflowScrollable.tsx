"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface OverflowScrollableProps {
  children: React.ReactNode;
  className?: string;
  scrollContainerClassName?: string;
  innerClassName?: string;
  scrollAmount?: number;
  isDarkMode?: boolean;
  activeTabKey?: string | number;
}

export function OverflowScrollable({
  children,
  className,
  scrollContainerClassName,
  innerClassName,
  scrollAmount = 180,
  isDarkMode = false,
  activeTabKey,
}: OverflowScrollableProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(maxScroll - scrollLeft > 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    checkOverflow();

    const handleScroll = () => {
      checkOverflow();
    };

    el.addEventListener("scroll", handleScroll, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      checkOverflow();
    });

    resizeObserver.observe(el);

    const mutationObserver = new MutationObserver(() => {
      checkOverflow();
    });

    mutationObserver.observe(el, { childList: true, subtree: true, characterData: true });

    return () => {
      el.removeEventListener("scroll", handleScroll);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [checkOverflow]);

  useEffect(() => {
    checkOverflow();
  }, [activeTabKey, checkOverflow]);

  const handleScrollLeft = () => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: -scrollAmount, behavior: "smooth" });
  };

  const handleScrollRight = () => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
  };

  return (
    <div className={cn("relative flex items-center min-w-0 group/scrollable", className)}>
      {/* Left Chevron Button & Fading Gradient Shield */}
      {canScrollLeft && (
        <div className="absolute left-0 top-0 bottom-0 z-20 flex items-center pr-2 bg-gradient-to-r from-slate-50 via-slate-50/90 to-transparent dark:from-[#16171d] dark:via-[#16171d]/90 dark:to-transparent pointer-events-none rounded-l-xl">
          <button
            type="button"
            onClick={handleScrollLeft}
            aria-label="Scroll content left"
            className={cn(
              "pointer-events-auto p-1 sm:p-1.5 rounded-full border shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center shrink-0",
              "hover:scale-105 active:scale-95",
              isDarkMode
                ? "bg-zinc-900/95 border-zinc-700/80 text-zinc-100 hover:bg-zinc-800 hover:border-zinc-500 shadow-black/60"
                : "bg-white/95 border-slate-300 text-slate-800 hover:bg-slate-100 hover:border-slate-400 shadow-slate-300/50"
            )}
            title="Scroll left"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Horizontal Overflow Track */}
      <div
        ref={scrollRef}
        className={cn(
          "overflow-x-auto no-scrollbar scroll-smooth min-w-0 flex-1 flex items-center",
          scrollContainerClassName
        )}
      >
        <div className={cn("inline-flex items-center shrink-0", innerClassName)}>
          {children}
        </div>
      </div>

      {/* Right Chevron Button & Fading Gradient Shield */}
      {canScrollRight && (
        <div className="absolute right-0 top-0 bottom-0 z-20 flex items-center pl-2 bg-gradient-to-l from-slate-50 via-slate-50/90 to-transparent dark:from-[#16171d] dark:via-[#16171d]/90 dark:to-transparent pointer-events-none rounded-r-xl">
          <button
            type="button"
            onClick={handleScrollRight}
            aria-label="Scroll content right"
            className={cn(
              "pointer-events-auto p-1 sm:p-1.5 rounded-full border shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center shrink-0",
              "hover:scale-105 active:scale-95",
              isDarkMode
                ? "bg-zinc-900/95 border-zinc-700/80 text-zinc-100 hover:bg-zinc-800 hover:border-zinc-500 shadow-black/60"
                : "bg-white/95 border-slate-300 text-slate-800 hover:bg-slate-100 hover:border-slate-400 shadow-slate-300/50"
            )}
            title="Scroll right"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
