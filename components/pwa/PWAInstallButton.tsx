"use client";

import React from "react";
import { Download } from "lucide-react";
import { usePWAInstallContext } from "@/components/pwa/PWARuntime";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/utils";

interface PWAInstallButtonProps {
  variant?: "navbar" | "menu" | "settings-sidebar" | "settings-mobile";
  className?: string;
  onBeforeAction?: () => void;
}

export function PWAInstallButton({
  variant = "settings-sidebar",
  className,
  onBeforeAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, triggerInstall } = usePWAInstallContext();

  // Hide cleanly once running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = () => {
    onBeforeAction?.();
    void triggerInstall();
  };

  if (variant === "settings-sidebar") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          "w-full flex items-center justify-between gap-2.5 px-4 py-2 rounded-2xl bg-white dark:bg-[#1f2029] border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-100 dark:hover:bg-[#2b2d38] text-left transition-all duration-150 cursor-pointer shadow-2xs group",
          className
        )}
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-tight">
            Install App
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
            {isInstallable ? "Ready to install" : "Use Taldra as an app"}
          </div>
        </div>
        <Download className="w-4 h-4 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-200 transition-colors shrink-0" />
      </button>
    );
  }

  if (variant === "settings-mobile") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50/70 dark:bg-[#1f2029] border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-[#2b2d38] text-left transition-colors cursor-pointer",
          className
        )}
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
            Install App
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            {isInstallable ? "Ready to install" : "Launch Taldra in its own window"}
          </div>
        </div>
        <span className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-200/70 dark:bg-zinc-800/90 text-slate-600 dark:text-zinc-300 shrink-0">
          <Download className="w-4 h-4" />
        </span>
      </button>
    );
  }

  if (variant === "menu") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          "w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-zinc-100 cursor-pointer transition-colors",
          className
        )}
      >
        <Download className="w-4 h-4 text-slate-600 dark:text-zinc-300 shrink-0" />
        <span className="flex-1 text-left">Install Taldra app</span>
      </button>
    );
  }

  return (
    <Tooltip
      content={
        isInstallable ? "Install Taldra App" : "Download / Install Taldra App"
      }
      side="bottom"
      className={cn("hidden sm:inline-flex", className)}
    >
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install Taldra App"
        className="w-9 h-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:text-zinc-300 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
      </button>
    </Tooltip>
  );
}
