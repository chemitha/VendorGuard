"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  WifiOff,
  Download,
  X,
  Share,
  PlusSquare,
  MoreVertical,
  MonitorSmartphone,
} from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "@/hooks/usePWAInstall";
import { useEscapeLayer } from "@/lib/escapeStack";

interface PWAInstallContextValue {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  wasDismissed: boolean;
  triggerInstall: () => Promise<void>;
  openGuide: () => void;
  closeGuide: () => void;
}

const PWAInstallContext = createContext<PWAInstallContextValue | null>(null);

export function usePWAInstallContext() {
  const ctx = useContext(PWAInstallContext);
  if (!ctx) {
    throw new Error("usePWAInstallContext must be used inside PWARuntime");
  }
  return ctx;
}

export function PWARuntime({ children }: { children: React.ReactNode }) {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, isAndroid, wasDismissed, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const openGuide = useCallback(() => setShowGuide(true), []);
  const closeGuide = useCallback(() => setShowGuide(false), []);

  useEscapeLayer(showGuide, closeGuide, 80);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Service worker registration may be blocked in restricted iframe contexts
    });
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!isInstallable) {
      setShowGuide(true);
      return;
    }

    const result = await install();
    if (result === "manual") {
      setShowGuide(true);
    }
  }, [isInstallable, install]);

  return (
    <PWAInstallContext.Provider
      value={{
        isInstallable,
        isInstalled,
        isIOS,
        isAndroid,
        wasDismissed,
        triggerInstall,
        openGuide,
        closeGuide,
      }}
    >
      {children}

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Offline mode — reconnect to sync</span>
        </div>
      )}

      {showGuide &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 dark:bg-black/65 backdrop-blur-xs p-4"
            onClick={closeGuide}
            role="dialog"
            aria-modal="true"
            aria-labelledby="taldra-install-title"
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#17181f] p-5 sm:p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900 flex items-center justify-center shrink-0">
                    <MonitorSmartphone className="w-4 h-4 text-slate-800 dark:text-zinc-100" />
                  </div>
                  <div>
                    <h2
                      id="taldra-install-title"
                      className="text-base font-semibold text-slate-900 dark:text-zinc-100 leading-tight"
                    >
                      Install Taldra
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      Launch Taldra in its own app window anytime.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closeGuide}
                  aria-label="Close install instructions"
                  className="w-8 h-8 rounded-full border border-slate-200 dark:border-zinc-800 bg-slate-50 hover:bg-slate-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {wasDismissed && (
                <div className="mt-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#121318] px-3.5 py-2.5 text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                  You dismissed the browser prompt earlier. You can still install
                  Taldra anytime using the steps below.
                </div>
              )}

              <div className="mt-4 space-y-2.5">
                {isIOS ? (
                  <>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#131419] p-3">
                      <Share className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          1. Tap Share
                        </span>{" "}
                        in Safari&apos;s toolbar.
                      </p>
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#131419] p-3">
                      <PlusSquare className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          2. Tap Add to Home Screen
                        </span>{" "}
                        and confirm to add Taldra.
                      </p>
                    </div>
                  </>
                ) : isAndroid ? (
                  <>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#131419] p-3">
                      <MoreVertical className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          1. Open the browser menu
                        </span>{" "}
                        (top-right three dots).
                      </p>
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#131419] p-3">
                      <Download className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          2. Tap Install app
                        </span>{" "}
                        or <span className="font-medium">Add to Home screen</span>.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#131419] p-3">
                      <Download className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          1. Look in your address bar
                        </span>{" "}
                        for the Install icon (Chrome or Edge).
                      </p>
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#131419] p-3">
                      <MoreVertical className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          2. Or open the browser menu
                        </span>{" "}
                        and select <span className="font-medium">Install Taldra</span>{" "}
                        (or <span className="font-medium">Save and share</span>).
                      </p>
                    </div>
                  </>
                )}
              </div>

              <p className="mt-3 text-[11px] text-slate-500 dark:text-zinc-400">
                If you are viewing inside an embedded preview, open Taldra in a
                dedicated browser tab to trigger one-click install.
              </p>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={closeGuide}
                  className="px-5 py-2 rounded-full bg-slate-900 text-white hover:bg-black dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </PWAInstallContext.Provider>
  );
}
