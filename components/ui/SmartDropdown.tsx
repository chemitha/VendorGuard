"use client";

import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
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

const emptySubscribe = () => () => {};
const EDGE_PAD_PX = 12;
const MENU_GAP_PX = 6;
const DEFAULT_MAX_MENU_HEIGHT = 280;
const BASE_PORTAL_Z = 48; // Above page headers/toolbars (z-40), strictly below overlays/modals (z-50+)

function getPortalZIndex(el: HTMLElement): number {
  let maxZ = 0;
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body) {
    const cs = window.getComputedStyle(cur);
    if (cs.position !== "static") {
      const parsed = parseInt(cs.zIndex, 10);
      if (Number.isFinite(parsed) && parsed > maxZ) {
        maxZ = parsed;
      }
    }
    cur = cur.parentElement;
  }
  // Keep main-page dropdowns below overlays/modals (z-50+),
  // while allowing dropdowns opened *inside* a modal/drawer to sit cleanly above it.
  return maxZ >= 50 ? maxZ + 1 : BASE_PORTAL_Z;
}

/**
 * SmartDropdown: Custom dropdown that mimics browser native <select> behavior:
 * - Portals to document.body so it escapes card/table overflow clipping.
 * - Sits above page chrome/headers/toolbars while staying beneath modals & notification overlays.
 * - Measures real menu width & viewport space to flip up/down, right-align near edges, and cap height cleanly.
 * - Allows scrolling inside the options popup list WITHOUT auto-closing.
 * - Auto-closes when scrolling outer windows/parents, clicking outside, resizing, or pressing Escape.
 */
export function SmartDropdown<T extends string | number>({
  value,
  onChange,
  options,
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
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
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
    style: { position: "fixed", zIndex: BASE_PORTAL_Z, visibility: "hidden" },
  });

  const calculatePosition = useCallback(
    (measuredWidth?: number, optionCountOverride?: number) => {
      const triggerEl = containerRef.current;
      if (!triggerEl || typeof window === "undefined") return;

      const triggerRect = triggerEl.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;

      const count = optionCountOverride ?? options.length;
      const estimatedMenuHeight = Math.min(
        Math.max(1, count) * 34 + (searchable ? 48 : 0) + 12,
        DEFAULT_MAX_MENU_HEIGHT
      );

      const maxViewportWidth = Math.max(80, viewportWidth - EDGE_PAD_PX * 2);
      const parsedMaxWidth =
        typeof maxWidth === "number"
          ? maxWidth
          : maxWidth
          ? parseFloat(maxWidth)
          : maxViewportWidth;
      const clampedMaxWidth = Math.max(
        80,
        Math.min(
          maxViewportWidth,
          Number.isFinite(parsedMaxWidth) ? parsedMaxWidth : maxViewportWidth
        )
      );

      const minMenuWidth = Math.min(clampedMaxWidth, Math.max(triggerRect.width, 92));
      const widthForAlign = measuredWidth
        ? Math.min(clampedMaxWidth, Math.max(minMenuWidth, measuredWidth))
        : fullWidth
        ? Math.min(clampedMaxWidth, triggerRect.width)
        : minMenuWidth;

      const spaceBelow = Math.max(0, viewportHeight - triggerRect.bottom - EDGE_PAD_PX - MENU_GAP_PX);
      const spaceAbove = Math.max(0, triggerRect.top - EDGE_PAD_PX - MENU_GAP_PX);

      let openUp = false;
      if (defaultPlacement === "up") {
        openUp = spaceAbove >= estimatedMenuHeight || spaceAbove > spaceBelow;
      } else {
        openUp = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
      }

      const availableVertical = openUp ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(84, Math.min(DEFAULT_MAX_MENU_HEIGHT, availableVertical));

      // Align left edge to trigger by default; if that would overflow right edge,
      // flip to align right edge cleanly with trigger right edge, then clamp to viewport.
      let left: number;
      if (triggerRect.left + widthForAlign <= viewportWidth - EDGE_PAD_PX) {
        left = triggerRect.left;
      } else if (triggerRect.right - widthForAlign >= EDGE_PAD_PX) {
        left = triggerRect.right - widthForAlign;
      } else {
        left = viewportWidth - EDGE_PAD_PX - widthForAlign;
      }
      left = Math.max(EDGE_PAD_PX, Math.min(left, viewportWidth - EDGE_PAD_PX - widthForAlign));

      const zIndex = getPortalZIndex(triggerEl);

      setPositionStyle({
        placement: openUp ? "up" : "down",
        style: {
          position: "fixed",
          zIndex,
          left: `${Math.round(left)}px`,
          ...(openUp
            ? { bottom: `${Math.round(viewportHeight - triggerRect.top + MENU_GAP_PX)}px` }
            : { top: `${Math.round(triggerRect.bottom + MENU_GAP_PX)}px` }),
          width: fullWidth ? `${Math.round(Math.min(clampedMaxWidth, triggerRect.width))}px` : undefined,
          minWidth: `${Math.round(minMenuWidth)}px`,
          maxWidth: `${Math.round(clampedMaxWidth)}px`,
          maxHeight: `${Math.round(maxHeight)}px`,
        },
      });
    },
    [options.length, defaultPlacement, fullWidth, maxWidth, searchable]
  );

  // Re-measure actual rendered menu width before paint so wide option labels never overhang viewport edges
  useLayoutEffect(() => {
    if (!isOpen) return;
    const measureAndRefine = () => {
      const menuEl = menuRef.current;
      if (!menuEl) return;
      const actualWidth = menuEl.getBoundingClientRect().width;
      calculatePosition(actualWidth, filteredOptions.length);
    };
    const rafId = window.requestAnimationFrame(measureAndRefine);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, filteredOptions.length, calculatePosition]);

  const toggleOpen = () => {
    if (!isOpen) {
      setSearchQuery("");
      calculatePosition(undefined, options.length);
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

    // 1. SCROLLED OUTSIDE: Auto-close ONLY IF scroll target is outside the portaled menu
    const handleScrollOrWheel = (e: Event) => {
      const targetNode = e.target as Node | null;
      if (
        (menuRef.current && menuRef.current.contains(targetNode)) ||
        (containerRef.current && containerRef.current.contains(targetNode))
      ) {
        return;
      }
      setIsOpen(false);
    };

    // 2. SWITCH TABS / WINDOWS
    const handleWindowBlur = () => setIsOpen(false);
    const handleVisibilityChange = () => {
      if (document.hidden) setIsOpen(false);
    };

    // 3. CLICK / TOUCH OUTSIDE (checks both trigger container and portaled menu)
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        (containerRef.current && containerRef.current.contains(target)) ||
        (menuRef.current && menuRef.current.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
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
    const handleResize = () => setIsOpen(false);

    // 6. INTERSECTION OBSERVER: Close if trigger scrolls out of view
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

      if (observer) observer.disconnect();
    };
  }, [isOpen, options, filteredOptions, highlightedIndex, onChange, searchable]);

  // Ensure pressing Escape closes the open dropdown first before any parent modal/drawer
  useEscapeLayer(isOpen, () => setIsOpen(false), 90);

  const selected = options.find((o) => o.value === value) || options[0];

  const menuContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={menuRef}
          initial={{
            opacity: 0,
            y: positionStyle.placement === "up" ? 6 : -6,
            scale: 0.96,
          }}
          animate={{
            opacity: 1,
            y: 0,
            scale: 1,
          }}
          exit={{
            opacity: 0,
            y: positionStyle.placement === "up" ? 6 : -6,
            scale: 0.96,
          }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          style={positionStyle.style}
          role="listbox"
          className={cn(
            "rounded-xl border backdrop-blur-xl font-medium text-xs focus:outline-none flex flex-col overflow-hidden cursor-default select-none",
            "bg-white/95 border-slate-200/90 text-slate-800 shadow-[0_12px_28px_-6px_rgba(15,23,42,0.14),0_4px_10px_-2px_rgba(15,23,42,0.06)]",
            "dark:bg-[#16171d]/95 dark:border-zinc-800/90 dark:text-zinc-200 dark:shadow-[0_18px_38px_-6px_rgba(0,0,0,0.72),0_4px_12px_-2px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.08)]",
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
  );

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

      {isMounted ? createPortal(menuContent, document.body) : null}
    </div>
  );
}

export default SmartDropdown;
