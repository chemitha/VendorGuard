"use client";

import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { SmartDropdown, DropdownOption } from "@/components/ui/SmartDropdown";
import { Tooltip } from "@/components/ui/Tooltip";

export interface TablePaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  pageSizeOptions?: number[];
  isDarkMode?: boolean;
}

export function TablePaginationBar({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  isDarkMode = false,
}: TablePaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  // Compute 1-indexed range
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, currentPage * pageSize);

  // Jump to page input state (null when not editing, falls back to currentPage)
  const [jumpInput, setJumpInput] = useState<string | null>(null);
  const displayValue = jumpInput !== null ? jumpInput : String(currentPage);

  const commitJump = () => {
    if (jumpInput !== null) {
      const parsed = parseInt(jumpInput, 10);
      if (!isNaN(parsed) && parsed >= 1 && parsed <= totalPages) {
        onPageChange(parsed);
      }
      setJumpInput(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      commitJump();
    } else if (e.key === "Escape" && jumpInput !== null) {
      e.preventDefault();
      e.stopPropagation();
      setJumpInput(null);
    }
  };

  const dropdownOptions: DropdownOption<number>[] = pageSizeOptions.map((opt) => ({
    value: opt,
    label: opt,
  }));

  return (
    <div
      aria-label="Table Pagination"
      className={cn(
        "sticky bottom-0 z-20 px-3 py-2.5 sm:p-4 border-t flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-3 text-xs select-none transition-colors backdrop-blur-md",
        "border-slate-200 bg-white/95 text-slate-600 shadow-sm dark:border-zinc-800/80 dark:bg-[#17181f]/95 dark:text-zinc-400 dark:shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.5)]"
      )}
    >
      {/* Top Row on mobile / Left on desktop: Range counter & Rows per page selector */}
      <div className="flex items-center justify-between md:justify-start gap-2 sm:gap-3">
        <span className="font-mono text-[11px] sm:text-xs whitespace-nowrap">
          <span className="hidden sm:inline">Showing </span>
          <span className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
            {startItem}
          </span>
          <span className="hidden sm:inline"> - </span>
          <span className="sm:hidden">–</span>
          <span className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
            {endItem}
          </span>
          {" of "}
          <span className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
            {totalItems}
          </span>
          <span className="hidden sm:inline"> vendors</span>
        </span>

        <span
          className="text-zinc-600 dark:text-zinc-700 hidden md:inline"
          aria-hidden="true"
        >
          |
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-zinc-500 dark:text-zinc-400 text-[11px] sm:text-xs">
            <span className="sm:hidden">Rows</span>
            <span className="hidden sm:inline">Rows per page:</span>
          </span>
          <SmartDropdown<number>
            value={pageSize}
            onChange={(val) => {
              onPageSizeChange(val);
              onPageChange(1);
            }}
            options={dropdownOptions}
            isDarkMode={isDarkMode}
            ariaLabel="Select rows per page"
            className="w-auto"
          />
        </div>
      </div>

      {/* Bottom Row on mobile / Right on desktop: < Prev, [ Jump Input ] / Total, Next > */}
      <div className="flex items-center justify-between md:justify-end gap-2 w-full md:w-auto">
        {/* Prev Button */}
        <Tooltip
          content="Go to previous page"
          disabledReason={currentPage <= 1 ? "Already on the first page" : undefined}
          className="flex-1 md:flex-initial"
        >
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            aria-label="Previous Page"
            className={cn(
              "inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full border text-xs font-medium transition-all cursor-pointer shadow-2xs select-none w-full md:w-auto",
              "bg-white border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed dark:bg-zinc-900/80 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 dark:disabled:hover:bg-zinc-900/80"
            )}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
        </Tooltip>

        {/* Compact Jump to Page Input: [ X ] / Total */}
        <div className="flex items-center gap-1.5 font-mono text-xs shrink-0 px-1">
          <label htmlFor="jump-page-input" className="sr-only">
            Jump to page
          </label>
          <Tooltip content="Type a page number and press Enter">
            <input
              id="jump-page-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={displayValue}
              onChange={(e) => setJumpInput(e.target.value.replace(/[^0-9]/g, ""))}
              onBlur={commitJump}
              onKeyDown={handleKeyDown}
              className={cn(
                "w-9 sm:w-10 h-7 text-center rounded-lg border text-xs font-semibold tabular-nums outline-none transition-all",
                "bg-white border-slate-300 text-slate-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-400 dark:bg-zinc-900/90 dark:border-zinc-700/80 dark:text-zinc-100 dark:focus:border-zinc-400 dark:focus:ring-1 dark:focus:ring-zinc-400"
              )}
            />
          </Tooltip>
          <span className="text-zinc-500 dark:text-zinc-400">/</span>
          <span className="text-zinc-400 dark:text-zinc-300 tabular-nums font-semibold">
            {totalPages}
          </span>
        </div>

        {/* Next Button */}
        <Tooltip
          content="Go to next page"
          disabledReason={currentPage >= totalPages ? "Already on the last page" : undefined}
          align="end"
          className="flex-1 md:flex-initial"
        >
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            aria-label="Next Page"
            className={cn(
              "inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full border text-xs font-medium transition-all cursor-pointer shadow-2xs select-none w-full md:w-auto",
              "bg-white border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed dark:bg-zinc-900/80 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 dark:disabled:hover:bg-zinc-900/80"
            )}
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

export default TablePaginationBar;

