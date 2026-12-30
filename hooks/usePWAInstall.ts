"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISSED_STORAGE_KEY = "taldra_pwa_prompt_dismissed";
const PWA_STORE_EVENT = "taldra-pwa-store-change";

function emitPwaStoreChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PWA_STORE_EVENT));
  }
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(display-mode: standalone)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getStandaloneSnapshot() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function subscribeDismissed(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(PWA_STORE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PWA_STORE_EVENT, callback);
  };
}

function getDismissedSnapshot() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DISMISSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getPlatformSnapshot(): "ios" | "android" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPadOS =
    window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
  if (/iphone|ipad|ipod/.test(ua) || isIPadOS) return "ios";
  if (/android/.test(ua)) return "android";
  return "desktop";
}

function subscribeNoop() {
  return () => {};
}

function subscribeOnline(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

export type InstallResult = "accepted" | "dismissed" | "manual";

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true);
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedViaEvent, setInstalledViaEvent] = useState(false);

  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );
  const wasDismissed = useSyncExternalStore(
    subscribeDismissed,
    getDismissedSnapshot,
    () => false
  );
  const platform = useSyncExternalStore(
    subscribeNoop,
    getPlatformSnapshot,
    () => "desktop"
  );

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalledViaEvent(true);
      setDeferredPrompt(null);
      try {
        window.localStorage.removeItem(DISMISSED_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      emitPwaStoreChange();
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<InstallResult> => {
    if (!deferredPrompt) {
      return "manual";
    }

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      // Chromium consumes the prompt event after prompt() regardless of choice
      setDeferredPrompt(null);

      if (outcome === "accepted") {
        setInstalledViaEvent(true);
        try {
          window.localStorage.removeItem(DISMISSED_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        emitPwaStoreChange();
        return "accepted";
      }

      try {
        window.localStorage.setItem(DISMISSED_STORAGE_KEY, "1");
      } catch {
        // Ignore storage errors
      }
      emitPwaStoreChange();
      return "dismissed";
    } catch {
      setDeferredPrompt(null);
      return "manual";
    }
  }, [deferredPrompt]);

  return {
    isInstallable: deferredPrompt !== null,
    isInstalled: isStandalone || installedViaEvent,
    isIOS: platform === "ios",
    isAndroid: platform === "android",
    wasDismissed,
    install,
  };
}
