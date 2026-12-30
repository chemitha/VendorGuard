"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, Check, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";

export interface DropdownOption<T> {
  value: T;
  label: string | number;
}

export interface SmartDropdownProps<T extends string | number> {
  value: T;
  onChange: (val: T) => void;
  options: DropdownOption<T>[];
  isDarkMode?: boolean;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  ariaLabel?: string;
  defaultPlacement?: "down" | "up";
  maxWidth?: string | number;
  fullWidth?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
}

/**
 * SmartDropdown: Custom dropdown that mimics browser native <select> behavior:
 * - Calculates viewport space to open downwards (or upwards if constrained).
 * - Allows scrolling inside the options popup list WITHOUT auto-closing.
 * - Auto-closes ONLY when scrolling outer windows/parents, clicking outside, or blurring.
 * - Supports Keyboard navigation (Arrow keys, Enter, Space, Escape, Type-ahead search).
 * - Auto-scrolls selected/highlighted option into view.
 */
export function SmartDropdown<T extends string | number>({
  value,
  onChange,
  options,
  isDarkMode = false,
  className,
  buttonClassName,
  menuClassName,
  ariaLabel,
  defaultPlacement = "down",
  maxWidth,
  fullWidth = false,
  searchable = false,
  searchPlaceholder = "Search...",
}: SmartDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const typeAheadBufferRef = useRef<string>("");
  const typeAheadTimerRef = useRef<NodeJS.Timeout | null>(null);

  const filteredOptions = useMemo(() => {
    if (!searchable) return options;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => String(opt.label).toLowerCase().includes(q));
  }, [searchable, options, searchQuery]);

  const [positionStyle, setPositionStyle] = useState<{
    placement: "up" | "down";
    style: React.CSSProperties;
  }>({
    placement: defaultPlacement,
    style: { top: "calc(100% + 4px)", left: 0 },
  });

  const calculatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const triggerRect = containerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const estimatedMenuHeight = Math.min(options.length * 36 + 16, 260);
    const estimatedMenuWidth = containerRef.current.clientWidth || 120;

    const spaceBelow = viewportHeight - triggerRect.bottom;
    const spaceAbove = triggerRect.top;

    // Prefer "down" by default if there is enough space below.
    let openUp = false;
    if (defaultPlacement === "up") {
      openUp = spaceAbove >= estimatedMenuHeight || spaceAbove > spaceBelow;
    } else {
      openUp = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
    }

    // Horizontal overflow protection
    let leftOffset = 0;
    if (triggerRect.left + estimatedMenuWidth > viewportWidth - 16) {
      leftOffset = Math.min(0, viewportWidth - 16 - (triggerRect.left + estimatedMenuWidth));
    }
    if (triggerRect.left + leftOffset < 16) {
      leftOffset = 16 - triggerRect.left;
    }

    setPositionStyle({
      placement: openUp ? "up" : "down",
      style: {
        position: "absolute",
        ...(openUp
          ? { bottom: "calc(100% + 6px)" }
          : { top: "calc(100% + 6px)" }),
        left: `${leftOffset}px`,
        width: fullWidth ? "100%" : undefined,
        minWidth: `${Math.max(triggerRect.width, 76)}px`,
        maxWidth: maxWidth ? (typeof maxWidth === "number" ? `${maxWidth}px` : maxWidth) : undefined,
      },
    });
  }, [options.length, defaultPlacement, fullWidth, maxWidth]);

  const toggleOpen = () => {
    if (!isOpen) {
      setSearchQuery("");
      calculatePosition();
      const selectedIdx = options.findIndex((o) => o.value === value);
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    }
    setIsOpen((prev) => !prev);
  };

  // Auto-focus search input on desktop fine-pointer devices when opened
  useEffect(() => {
    if (!isOpen || !searchable) return;
    const isFinePointer =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!isFinePointer) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isOpen, searchable]);

  // Auto-scroll highlighted item into view
  useEffect(() => {
    if (isOpen && itemRefs.current[highlightedIndex]) {
      itemRefs.current[highlightedIndex]?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [isOpen, highlightedIndex]);

  useEffect(() => {
    if (!isOpen) return;
    calculatePosition();

    // 1. SCROLLED OUTSIDE: Auto-close ONLY IF scroll target is outside the dropdown menu
    const handleScrollOrWheel = (e: Event) => {
      const targetNode = e.target as Node | null;
      if (
        (menuRef.current && menuRef.current.contains(targetNode)) ||
        (containerRef.current && containerRef.current.contains(targetNode))
      ) {
        // User is scrolling inside the dropdown options list or container - DO NOT CLOSE!
        return;
      }
      setIsOpen(false);
    };

    // 2. SWITCH TABS / WINDOWS
    const handleWindowBlur = () => {
      setIsOpen(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsOpen(false);
      }
    };

    // 3. CLICK / TOUCH OUTSIDE
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    // 4. KEYBOARD NAVIGATION & TYPE-AHEAD SEARCH
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        setIsOpen(false);
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.min(i + 1, Math.max(0, filteredOptions.length - 1)));
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.max(i - 1, 0));
        return;
      }

      const targetIsSearchInput =
        searchInputRef.current !== null && e.target === searchInputRef.current;

      if (e.key === "Enter" || (!targetIsSearchInput && e.key === " ")) {
        e.preventDefault();
        if (filteredOptions[highlightedIndex]) {
          onChange(filteredOptions[highlightedIndex].value);
          setIsOpen(false);
        }
        return;
      }

      if (targetIsSearchInput || searchable) {
        return;
      }

      // Type-Ahead Search (Letters / Numbers)
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (typeAheadTimerRef.current) clearTimeout(typeAheadTimerRef.current);

        typeAheadBufferRef.current += e.key.toLowerCase();
        const searchStr = typeAheadBufferRef.current;

        const matchIdx = options.findIndex((opt) =>
          String(opt.label).toLowerCase().startsWith(searchStr)
        );

        if (matchIdx >= 0) {
          setHighlightedIndex(matchIdx);
        }

        typeAheadTimerRef.current = setTimeout(() => {
          typeAheadBufferRef.current = "";
        }, 1000);
      }
    };

    // 5. WINDOW RESIZE
    const handleResize = () => {
      setIsOpen(false);
    };

    // 6. INTERSECTION OBSERVER: Close if container scrolls completely out of view
    let observer: IntersectionObserver | null = null;
    if (containerRef.current && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting || entry.intersectionRatio < 0.2) {
              setIsOpen(false);
            }
          });
        },
        { threshold: [0, 0.2, 1.0] }
      );
      observer.observe(containerRef.current);
    }

    // Attach listeners
    window.addEventListener("scroll", handleScrollOrWheel, { capture: true, passive: true });
    document.addEventListener("scroll", handleScrollOrWheel, { capture: true, passive: true });
    window.addEventListener("wheel", handleScrollOrWheel, { capture: true, passive: true });
    window.addEventListener("touchmove", handleScrollOrWheel, { capture: true, passive: true });

    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("scroll", handleScrollOrWheel, true);
      document.removeEventListener("scroll", handleScrollOrWheel, true);
      window.removeEventListener("wheel", handleScrollOrWheel, true);
      window.removeEventListener("touchmove", handleScrollOrWheel, true);

      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);

      if (observer) {
        observer.disconnect();
      }
    };
  }, [isOpen, calculatePosition, options, filteredOptions, highlightedIndex, onChange, searchable]);

  // Ensure pressing Escape closes the open dropdown first before any parent modal/drawer
  useEscapeLayer(isOpen, () => setIsOpen(false), 90);

  const selected = options.find((o) => o.value === value) || options[0];

  return (
    <div
      ref={containerRef}
      className={cn("relative inline-block text-left", fullWidth && "w-full", className)}
    >
      {/* Hidden synchronized select keeping DOM selector intact for accessibility/testing */}
      <select
        aria-hidden="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        value={value}
        onChange={(e) => {
          const val =
            typeof value === "number" ? Number(e.target.value) : e.target.value;
          onChange(val as T);
        }}
        className="sr-only pointer-events-none"
      >
        {options.map((opt) => (
          <option key={String(opt.value)} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Custom styled trigger button */}
      <button
        type="button"
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={cn(
          "inline-flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg border text-xs font-mono font-medium outline-none transition-all cursor-pointer shadow-2xs select-none",
          fullWidth && "w-full",
          "bg-white border-slate-300 text-slate-800 hover:border-slate-400 hover:bg-slate-50 focus:ring-1 focus:ring-slate-400 dark:bg-zinc-900/80 dark:border-zinc-700/80 dark:text-zinc-200 dark:hover:border-zinc-500 dark:hover:bg-zinc-800/90 dark:focus:ring-1 dark:focus:ring-zinc-400",
          isOpen &&
            "border-slate-400 ring-1 ring-slate-400 bg-slate-50 dark:border-zinc-400 dark:ring-1 dark:ring-zinc-400 dark:bg-zinc-800",
          buttonClassName
        )}
      >
        <span className="tabular-nums font-semibold truncate text-left">{selected?.label}</span>
        <ChevronDown
          className={cn(
            "w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 shrink-0",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {/* Floating Animated Menu with Native Scrollability & Space Detection */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={menuRef}
            initial={{
              opacity: 0,
              y: positionStyle.placement === "up" ? 6 : -6,
              scale: 0.95,
            }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              y: positionStyle.placement === "up" ? 6 : -6,
              scale: 0.95,
            }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            style={positionStyle.style}
            role="listbox"
            className={cn(
              "z-50 rounded-xl border shadow-2xl backdrop-blur-xl font-medium text-xs focus:outline-none min-w-[120px] max-h-[280px] flex flex-col overflow-hidden cursor-default select-none",
              "bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/60 dark:bg-[#16171d]/95 dark:border-zinc-800/90 dark:text-zinc-200 dark:shadow-[0_20px_40px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.1)]",
              menuClassName
            )}
          >
            {searchable && (
              <div className="p-1.5 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#121318]/60 shrink-0">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-2.5 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 dark:border-zinc-700/80 bg-slate-50/80 dark:bg-zinc-900 text-xs font-sans text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400 dark:focus:border-zinc-500 dark:focus:ring-zinc-500 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setHighlightedIndex(0);
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="absolute right-1.5 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="p-1 overflow-y-auto flex-1">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-[11px] font-sans text-slate-400 dark:text-zinc-500">
                  No matching options
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;

                  return (
                    <button
                      key={String(opt.value)}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={cn(
                        "flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-xs font-mono transition-colors text-left cursor-pointer my-0.5",
                        isSelected
                          ? "bg-slate-100 text-slate-900 dark:bg-zinc-800/90 dark:text-white font-semibold"
                          : isHighlighted
                          ? "bg-slate-100/70 text-slate-900 dark:bg-zinc-800/60 dark:text-zinc-100"
                          : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-zinc-800/50 dark:hover:text-white"
                      )}
                    >
                      <span className="tabular-nums truncate">{opt.label}</span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0 ml-1.5" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default SmartDropdown;

