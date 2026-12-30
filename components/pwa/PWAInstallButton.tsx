"use client";

import React from "react";
import { Download } from "lucide-react";
import { usePWAInstallContext } from "@/components/pwa/PWARuntime";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/utils";

interface PWAInstallButtonProps {
  variant?: "navbar" | "menu";
  className?: string;
  onBeforeAction?: () => void;
}

export function PWAInstallButton({
  variant = "navbar",
  className,
  onBeforeAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, triggerInstall } = usePWAInstallContext();

  // Hide only once the app is already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = () => {
    onBeforeAction?.();
    void triggerInstall();
  };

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
        className="flex px-2.5 md:px-3.5 py-2 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-zinc-300" />
        <span className="hidden lg:inline text-xs font-medium">Install App</span>
      </button>
    </Tooltip>
  );
}
