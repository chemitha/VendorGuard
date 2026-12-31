"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { consumeOverlayHistoryOnNavigation } from "@/lib/escapeStack";
import { motion, AnimatePresence } from "motion/react";
import {
  ShieldCheck,
  FileUp,
  FileBarChart2,
  Settings,
  Bell,
  Sun,
  Moon,
  Keyboard,
  UploadCloud,
  Loader2,
  Menu,
  Bug,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Vendor,
  Document,
  FilterType,
  ComplianceStatus,
  VendorSortKey,
  VendorSortConfig,
  RecentSearchItem,
  BatchScannedResult,
  AppNotification,
} from "@/types/compliance";
import { SettingsModal, AppSettings, DEFAULT_APP_SETTINGS } from "@/components/settings";
import {
  evaluateVendorCompliance,
  recalculateAllVendors,
  resolveVendorNoticeDocType,
  BENCHMARK_DATE,
} from "@/lib/complianceEngine";
import { INITIAL_VENDORS } from "@/lib/mockVendors";
import { ComplianceTrendChart } from "@/components/ui/ComplianceTrendChart";
import { Tooltip } from "@/components/ui/Tooltip";
import { PWAInstallButton } from "@/components/pwa/PWAInstallButton";
import { recordAction } from "@/lib/actionTrail";
import { KpiMetricsBar } from "@/components/kpi/KpiMetricsBar";
import { LedgerToolbar } from "@/components/ledger/LedgerToolbar";
import { VendorTable } from "@/components/ledger/VendorTable";
import { VendorMobileCards } from "@/components/ledger/VendorMobileCards";
import { BatchResultsTable } from "@/components/ledger/BatchResultsTable";
import { TablePaginationBar } from "@/components/ledger/TablePaginationBar";
import { DocumentAuditModal } from "@/components/modals/DocumentAuditModal";
import {
  IngestDocumentModal,
  SampleDoc,
  StagedDocument,
} from "@/components/modals/IngestDocumentModal";
import {
  formatUploadFileSize,
  hasPotentiallySupportedDraggedFiles,
  partitionSupportedDocumentFiles,
} from "@/lib/supportedUploadFiles";
import { NoticeEmailModal } from "@/components/modals/NoticeEmailModal";
import { BulkNoticeModal, BulkNoticeDispatchItem } from "@/components/modals/BulkNoticeModal";
import { KeyboardShortcutsModal } from "@/components/modals/KeyboardShortcutsModal";
import { SupportBugModal } from "@/components/modals/SupportBugModal";
import { SimulatorDrawer } from "@/components/drawers/SimulatorDrawer";
import { NotificationDrawer } from "@/components/drawers/NotificationDrawer";
import { VendorDetailDrawer } from "@/components/drawers/VendorDetailDrawer";
import {
  BatchResultsDrawer,
  type BatchResultFilter,
} from "@/components/drawers/BatchResultsDrawer";
import { ToastContainer, enqueueCappedToast } from "@/components/ui/ToastContainer";
import { BottomSheet, useSheetAction } from "@/components/ui/BottomSheet";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";

let notifSeq = 0;
function generateNotificationId(): string {
  notifSeq += 1;
  return `notif-${notifSeq}-${Date.now()}`;
}
function getNotificationTimestamp(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

const RECENT_SEARCHES_STORAGE_KEY = "taldra_recent_searches_v1";
const emptySubscribe = () => () => {};

function readStoredRecentSearches(): RecentSearchItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentSearchItem =>
          Boolean(item) &&
          typeof item.query === "string" &&
          item.query.trim().length > 0 &&
          typeof item.count === "number"
      )
      .slice(0, 5);
  } catch {
    return [];
  }
}

const COMPLIANCE_STATUS_RANK: Record<ComplianceStatus, number> = {
  ACTION_REQUIRED: 1,
  EXPIRED: 2,
  INCOMPLETE: 3,
  EXPIRING_SOON: 4,
  COMPLIANT: 5,
  VERIFIED: 6,
};

interface MobileMenuContentProps {
  companyName: string;
  isDarkMode: boolean;
  isNavigatingToReports: boolean;
  onOpenReports: () => void;
  onReportsTimeout: () => void;
  onOpenSettings: () => void;
  onToggleTheme: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenShortcuts: () => void;
  onOpenSupport: () => void;
}

function MobileMenuContent({
  companyName,
  isDarkMode,
  isNavigatingToReports,
  onOpenReports,
  onReportsTimeout,
  onOpenSettings,
  onToggleTheme,
  onOpenShortcuts,
  onOpenSupport,
}: MobileMenuContentProps) {
  const { isPending, pendingActionId, runAction } = useSheetAction();
  const reportsPending = isNavigatingToReports || pendingActionId === "reports";

  return (
    <div className="px-4 pb-5 pt-2 space-y-2">
      <div className="px-1 pb-1 flex items-center justify-between border-b border-slate-200 dark:border-zinc-800">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            {companyName || "Acme Logistics Inc."}
          </p>
          <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
            Taldra Navigation
          </p>
        </div>
      </div>

      <Link
        href="/reports"
        onClick={(e) => {
          e.preventDefault();
          runAction("await", onOpenReports, {
            id: "reports",
            navigates: true,
            onTimeout: onReportsTimeout,
          });
        }}
        aria-busy={reportsPending}
        className={cn(
          "w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-zinc-100 transition-colors",
          reportsPending && "rainbow-loading-pill pointer-events-none"
        )}
      >
        {reportsPending ? (
          <Loader2 className="w-4 h-4 animate-spin text-slate-700 dark:text-zinc-200 shrink-0" />
        ) : (
          <FileBarChart2 className="w-4 h-4 text-slate-600 dark:text-zinc-300 shrink-0" />
        )}
        <span className="flex-1 text-left">
          {reportsPending ? "Opening Reports..." : "Automated Reports"}
        </span>
      </Link>

      <button
        type="button"
        disabled={isPending}
        onClick={() => runAction("instant", onOpenSettings)}
        className="w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-zinc-100 cursor-pointer transition-colors"
      >
        <Settings className="w-4 h-4 text-slate-600 dark:text-zinc-300 shrink-0" />
        <span className="flex-1 text-left">System Settings &amp; Rules</span>
      </button>

      <button
        type="button"
        disabled={isPending}
        onClick={(e) => {
          const coords = { clientX: e.clientX, clientY: e.clientY };
          runAction("instant", () =>
            onToggleTheme({ ...e, ...coords } as React.MouseEvent<HTMLButtonElement>)
          );
        }}
        className="w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-zinc-100 cursor-pointer transition-colors"
      >
        <Sun className="w-4 h-4 hidden dark:block text-amber-400 shrink-0" />
        <Moon className="w-4 h-4 block dark:hidden text-slate-600 shrink-0" />
        <span className="flex-1 text-left">
          {isDarkMode ? "Switch to Light Theme" : "Switch to Dark Theme"}
        </span>
      </button>

      <button
        type="button"
        disabled={isPending}
        onClick={() => runAction("instant", onOpenShortcuts)}
        className="w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-zinc-100 cursor-pointer transition-colors"
      >
        <Keyboard className="w-4 h-4 text-slate-600 dark:text-zinc-300 shrink-0" />
        <span className="flex-1 text-left">Keyboard Shortcuts</span>
      </button>

      <PWAInstallButton
        variant="menu"
        className={isPending ? "opacity-50 pointer-events-none" : undefined}
        onBeforeAction={() => runAction("instant", () => {})}
      />

      <button
        type="button"
        disabled={isPending}
        onClick={() => runAction("instant", onOpenSupport)}
        className="w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-zinc-100 cursor-pointer transition-colors"
      >
        <Bug className="w-4 h-4 text-slate-600 dark:text-zinc-300 shrink-0" />
        <span className="flex-1 text-left">Submit bug / Report issue</span>
      </button>
    </div>
  );
}

export default function VendorCompliancePortal() {
  const router = useRouter();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = window.localStorage.getItem("taldra_theme");
        if (stored === "dark") return true;
        if (stored === "light") return false;
      } catch {}
    }
    if (typeof document !== "undefined") {
      return (
        document.documentElement.classList.contains("dark") ||
        document.documentElement.getAttribute("data-theme") === "dark"
      );
    }
    return false;
  });
  const [isNavigatingToReports, setIsNavigatingToReports] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [vendors, setVendors] = useState<Vendor[]>(INITIAL_VENDORS);
  const [filter, setFilter] = useState<FilterType>("ALL");
  const [search, setSearch] = useState("");
  const [sortConfig, setSortConfig] = useState<VendorSortConfig | null>(null);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(readStoredRecentSearches);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [selectedVendorIds, setSelectedVendorIds] = useState<Set<string>>(new Set());
  const [isLoadingVendors, setIsLoadingVendors] = useState(false);

  // Notifications & Live Floating Toasts (2 initial live alerts; toasts start empty)
  const [notifications, setNotifications] = useState<AppNotification[]>(() => [
    {
      id: "notif-init-hold",
      type: "warning",
      title: "Payment Freeze Active",
      message: "8 vendor accounts placed on disbursement hold due to lapsed COI or missing IRS Form W-9.",
      timestamp: "2m ago",
      vendorId: "1",
    },
    {
      id: "notif-init-exp",
      type: "info",
      title: "Renewal Notices Queued",
      message: "11 expiring vendor policies flagged for 30-day automated cure outreach.",
      timestamp: "12m ago",
      vendorId: "2",
    },
  ]);
  const [activeToasts, setActiveToasts] = useState<AppNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(2);

  const dismissToast = useCallback((id: string) => {
    setActiveToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Modals & Drawers
  const [viewingDoc, setViewingDoc] = useState<{ doc: Document; vendor: Vendor } | null>(null);
  const [isDocMinimized, setIsDocMinimized] = useState(false);

  const handleOpenDoc = useCallback((vendor: Vendor, doc: Document) => {
    setViewingDoc({ doc, vendor });
    setIsDocMinimized(false);
  }, []);
  const [noticeVendor, setNoticeVendor] = useState<{ vendor: Vendor; docType: string } | null>(null);
  const [showBulkNoticeModal, setShowBulkNoticeModal] = useState(false);
  const [emailNoticeBody, setEmailNoticeBody] = useState("");
  const [batchResults, setBatchResults] = useState<BatchScannedResult[] | null>(null);
  const [showBatchDrawer, setShowBatchDrawer] = useState(false);
  const [batchDrawerFilter, setBatchDrawerFilter] = useState<BatchResultFilter>("all");
  const [showIngestModal, setShowIngestModal] = useState(false);
  const [stagedIngestDocs, setStagedIngestDocs] = useState<StagedDocument[]>([]);
  const [isDashboardDragActive, setIsDashboardDragActive] = useState(false);
  const dashboardDragDepthRef = useRef(0);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showSimulatorDrawer, setShowSimulatorDrawer] = useState(false);
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportContext, setSupportContext] = useState("Vendor Ledger");
  const [selectedDrawerVendorId, setSelectedDrawerVendorId] = useState<string | null>(null);

  // Focused/important windows where dashboard-level file drop must NOT hijack the view
  const isProtectedDropWindowOpen = Boolean(
    noticeVendor ||
      showBulkNoticeModal ||
      (viewingDoc && !isDocMinimized) ||
      showSettingsModal ||
      showShortcutsModal ||
      showSupportModal ||
      selectedDrawerVendorId ||
      showNotificationDrawer ||
      showSimulatorDrawer
  );

  const selectedDrawerVendor = useMemo(
    () => vendors.find((v) => v.id === selectedDrawerVendorId) || null,
    [vendors, selectedDrawerVendorId]
  );

  // Track recent non-sensitive UI actions for bug report context
  const prevActionFlagsRef = useRef({
    ingest: false,
    settings: false,
    simulator: false,
    alerts: false,
    shortcuts: false,
    bulkNotice: false,
    vendorDrawer: false,
    docAudit: false,
    noticeDraft: false,
  });

  useEffect(() => {
    const nextFlags = {
      ingest: showIngestModal,
      settings: showSettingsModal,
      simulator: showSimulatorDrawer,
      alerts: showNotificationDrawer,
      shortcuts: showShortcutsModal,
      bulkNotice: showBulkNoticeModal,
      vendorDrawer: Boolean(selectedDrawerVendorId),
      docAudit: Boolean(viewingDoc && !isDocMinimized),
      noticeDraft: Boolean(noticeVendor),
    };
    const prev = prevActionFlagsRef.current;
    if (nextFlags.ingest && !prev.ingest) recordAction("Opened Ingest");
    if (nextFlags.settings && !prev.settings) recordAction("Opened Settings");
    if (nextFlags.simulator && !prev.simulator) recordAction("Opened Simulator");
    if (nextFlags.alerts && !prev.alerts) recordAction("Opened Alerts");
    if (nextFlags.shortcuts && !prev.shortcuts) recordAction("Opened Shortcuts");
    if (nextFlags.bulkNotice && !prev.bulkNotice) recordAction("Opened Bulk Notice");
    if (nextFlags.vendorDrawer && !prev.vendorDrawer) recordAction("Opened Vendor");
    if (nextFlags.docAudit && !prev.docAudit) recordAction("Viewed Document");
    if (nextFlags.noticeDraft && !prev.noticeDraft) recordAction("Drafted Notice");
    prevActionFlagsRef.current = nextFlags;
  }, [
    showIngestModal,
    showSettingsModal,
    showSimulatorDrawer,
    showNotificationDrawer,
    showShortcutsModal,
    showBulkNoticeModal,
    selectedDrawerVendorId,
    viewingDoc,
    isDocMinimized,
    noticeVendor,
  ]);

  // Search input ref for instant keyboard shortcut focusing ('S' or '/')
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Synchronize DOM attributes, classes, and persisted theme preference
  const applyThemeToDOM = useCallback((dark: boolean) => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    if (document.body) {
      document.body.classList.toggle("dark", dark);
    }
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("taldra_theme", dark ? "dark" : "light");
      } catch {}
    }
  }, []);

  // Lock homepage body scrolling when any modal, aside drawer, or popup is active
  const isAnyOverlayOpen = Boolean(
    (viewingDoc && !isDocMinimized) ||
      noticeVendor ||
      showBulkNoticeModal ||
      showIngestModal ||
      showSettingsModal ||
      showSimulatorDrawer ||
      showNotificationDrawer ||
      showShortcutsModal ||
      showMobileMenu ||
      selectedDrawerVendor ||
      (showBatchDrawer && Boolean(batchResults && batchResults.length > 0))
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isAnyOverlayOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isAnyOverlayOpen]);

  // Theme synchronization
  useEffect(() => {
    applyThemeToDOM(isDarkMode);
  }, [isDarkMode, applyThemeToDOM]);

  // Smooth theme toggle: PC gets circular clip mask, Mobile gets smooth whole-page cross-fade
  const toggleTheme = useCallback(
    (
      nextDarkOrEvent?: boolean | React.MouseEvent | { clientX?: number; clientY?: number },
      e?: React.MouseEvent | { clientX?: number; clientY?: number }
    ) => {
      let target: boolean;
      let eventObj: { clientX?: number; clientY?: number } | undefined;

      if (typeof nextDarkOrEvent === "boolean") {
        target = nextDarkOrEvent;
        eventObj = e;
      } else {
        target = !isDarkMode;
        eventObj = nextDarkOrEvent as React.MouseEvent;
      }

      if (target === isDarkMode) return;

      const isMobile =
        typeof window !== "undefined" &&
        (window.innerWidth < 768 ||
          /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
            navigator.userAgent
          ));

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (
        typeof document !== "undefined" &&
        "startViewTransition" in document &&
        !prefersReducedMotion
      ) {
        // Temporarily disable component CSS transitions so the new DOM snapshot
        // is captured with every element (background + cards) 100% in sync
        document.documentElement.classList.add("theme-transitioning");

        if (!isMobile) {
          const x =
            eventObj?.clientX ??
            (typeof window !== "undefined" ? window.innerWidth / 2 : 0);
          const y =
            eventObj?.clientY ??
            (typeof window !== "undefined" ? window.innerHeight / 2 : 0);
          const maxRadius = Math.hypot(
            Math.max(x, (typeof window !== "undefined" ? window.innerWidth : 1000) - x),
            Math.max(y, (typeof window !== "undefined" ? window.innerHeight : 1000) - y)
          );

          document.documentElement.style.setProperty("--ripple-x", `${x}px`);
          document.documentElement.style.setProperty("--ripple-y", `${y}px`);
          document.documentElement.style.setProperty("--ripple-radius", `${maxRadius}px`);
        }

        const transition = (document as any).startViewTransition(() => {
          applyThemeToDOM(target);
          flushSync(() => {
            setIsDarkMode(target);
          });
        });

        transition.finished.finally(() => {
          document.documentElement.classList.remove("theme-transitioning");
        });
      } else {
        // Fallback for browsers without View Transitions
        if (typeof document !== "undefined") {
          document.documentElement.classList.add("theme-fallback-transition");
          applyThemeToDOM(target);
          setIsDarkMode(target);
          setTimeout(() => {
            document.documentElement.classList.remove("theme-fallback-transition");
          }, 300);
        } else {
          setIsDarkMode(target);
        }
      }
    },
    [isDarkMode]
  );

  // Notifications & Live Toast Dispatcher with Deduplication Guard
  const lastNotifRef = useRef<{ title: string; message: string; time: number } | null>(null);

  const notify = useCallback(
    (
      title: string,
      message: string,
      type: "success" | "warning" | "error" | "info" = "info",
      badge?: string,
      autoDismissMs?: number,
      actionLabel?: string,
      onAction?: () => void,
      vendorId?: string,
      options?: { silentToast?: boolean }
    ) => {
      // Tiny guard against accidental synchronous double-invocation (120ms);
      // real repeated alerts flow into enqueueCappedToast to bump the x2/x3 badge.
      const now = Date.now();
      if (
        lastNotifRef.current &&
        lastNotifRef.current.title === title &&
        lastNotifRef.current.message === message &&
        now - lastNotifRef.current.time < 120
      ) {
        return;
      }
      lastNotifRef.current = { title, message, time: now };

      const id = generateNotificationId();
      const newNotif: AppNotification = {
        id,
        type,
        title,
        message,
        timestamp: getNotificationTimestamp(),
        badge,
        actionLabel,
        onAction,
        vendorId,
        durationMs: autoDismissMs,
        lastUpdatedAt: now,
      };
      setNotifications((prev) => [newNotif, ...prev.slice(0, 49)]);
      if (!options?.silentToast) {
        setActiveToasts((prev) => enqueueCappedToast(prev, newNotif));
      }
      setUnreadNotificationCount((prev) => prev + 1);
    },
    []
  );

  // Dashboard-wide file drag & drop (opens Ingestion preloaded with supported files; blocked on focused/important windows)
  useEffect(() => {
    const isFileDrag = (dt: DataTransfer | null | undefined) =>
      Boolean(dt && Array.from(dt.types || []).includes("Files"));

    const handleWindowDragEnter = (e: DragEvent) => {
      if (!isFileDrag(e.dataTransfer)) return;
      dashboardDragDepthRef.current += 1;
      if (showIngestModal || isProtectedDropWindowOpen) return;
      if (hasPotentiallySupportedDraggedFiles(e.dataTransfer)) {
        setIsDashboardDragActive(true);
      }
    };

    const handleWindowDragOver = (e: DragEvent) => {
      if (!isFileDrag(e.dataTransfer)) return;
      e.preventDefault();
      if (showIngestModal || isProtectedDropWindowOpen) {
        if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
        setIsDashboardDragActive(false);
        return;
      }
      const valid = hasPotentiallySupportedDraggedFiles(e.dataTransfer);
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = valid ? "copy" : "none";
      }
      setIsDashboardDragActive(valid);
    };

    const handleWindowDragLeave = (e: DragEvent) => {
      if (!isFileDrag(e.dataTransfer)) return;
      dashboardDragDepthRef.current = Math.max(0, dashboardDragDepthRef.current - 1);
      if (
        dashboardDragDepthRef.current === 0 ||
        e.relatedTarget === null ||
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight
      ) {
        dashboardDragDepthRef.current = 0;
        setIsDashboardDragActive(false);
      }
    };

    const handleWindowDrop = (e: DragEvent) => {
      if (!isFileDrag(e.dataTransfer)) return;
      e.preventDefault();
      dashboardDragDepthRef.current = 0;
      setIsDashboardDragActive(false);

      if (showIngestModal || isProtectedDropWindowOpen || !e.dataTransfer?.files) {
        return;
      }

      const incomingFiles = e.dataTransfer.files;
      const { supported, unsupportedCount, oversizedCount } =
        partitionSupportedDocumentFiles(incomingFiles);
      const skippedTotal = unsupportedCount + oversizedCount;

      if (supported.length === 0) {
        if (oversizedCount > 0) {
          notify("File Too Large", "Skipped files exceeding the 15 MB ingestion limit.", "warning");
        } else if (incomingFiles.length > 0) {
          notify(
            "Unsupported File Ignored",
            "Only PDF and certified image scans (.pdf, .png, .jpg, .webp, .tiff) are accepted for compliance ingestion.",
            "info"
          );
        }
        return;
      }

      setStagedIngestDocs((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        const newEntries: StagedDocument[] = [];
        for (const file of supported) {
          const entryId = `file-${file.name}-${file.size}-${file.lastModified}`;
          if (existingIds.has(entryId)) continue;
          existingIds.add(entryId);
          newEntries.push({
            id: entryId,
            name: file.name,
            sizeFormatted: formatUploadFileSize(file.size),
            type: "file",
            file,
            progress: 100,
            isReady: true,
          });
        }
        return newEntries.length > 0 ? [...prev, ...newEntries] : prev;
      });
      setShowIngestModal(true);

      if (skippedTotal > 0) {
        notify(
          "Filtered Bulk Drop",
          `Loaded ${supported.length} supported file${supported.length === 1 ? "" : "s"} (${skippedTotal} irrelevant or oversized file${skippedTotal === 1 ? "" : "s"} ignored).`,
          "info"
        );
      }
    };

    const resetDragOverlay = () => {
      dashboardDragDepthRef.current = 0;
      setIsDashboardDragActive(false);
    };

    window.addEventListener("dragenter", handleWindowDragEnter);
    window.addEventListener("dragover", handleWindowDragOver);
    window.addEventListener("dragleave", handleWindowDragLeave);
    window.addEventListener("drop", handleWindowDrop);
    window.addEventListener("blur", resetDragOverlay);

    return () => {
      window.removeEventListener("dragenter", handleWindowDragEnter);
      window.removeEventListener("dragover", handleWindowDragOver);
      window.removeEventListener("dragleave", handleWindowDragLeave);
      window.removeEventListener("drop", handleWindowDrop);
      window.removeEventListener("blur", resetDragOverlay);
    };
  }, [showIngestModal, isProtectedDropWindowOpen, notify]);

  // KPI Calculations (mutually exclusive & reconciled so Needs Attention = Hold + Expiring + Other Defects, and Needs Attention + Compliant = All Vendors)
  const isHoldVendor = useCallback((v: Vendor) => v.paymentStatus === "HOLD", []);
  const isExpiringVendor = useCallback(
    (v: Vendor) => v.paymentStatus !== "HOLD" && v.complianceStatus === "EXPIRING_SOON",
    []
  );
  const isOtherDefectVendor = useCallback(
    (v: Vendor) =>
      v.paymentStatus !== "HOLD" &&
      (v.complianceStatus === "ACTION_REQUIRED" ||
        v.complianceStatus === "INCOMPLETE" ||
        v.complianceStatus === "EXPIRED"),
    []
  );
  const isNeedsAttentionVendor = useCallback(
    (v: Vendor) => isHoldVendor(v) || isExpiringVendor(v) || isOtherDefectVendor(v),
    [isHoldVendor, isExpiringVendor, isOtherDefectVendor]
  );
  const isCompliantVendor = useCallback(
    (v: Vendor) =>
      v.paymentStatus !== "HOLD" &&
      (v.complianceStatus === "COMPLIANT" || v.complianceStatus === "VERIFIED"),
    []
  );

  const activeCount = vendors.length;
  const holdCount = useMemo(() => vendors.filter(isHoldVendor).length, [vendors, isHoldVendor]);
  const expiringCount = useMemo(() => vendors.filter(isExpiringVendor).length, [vendors, isExpiringVendor]);
  const needsAttentionCount = useMemo(
    () => vendors.filter(isNeedsAttentionVendor).length,
    [vendors, isNeedsAttentionVendor]
  );
  const compliantCount = useMemo(() => vendors.filter(isCompliantVendor).length, [vendors, isCompliantVendor]);
  const compliantPercentage =
    activeCount > 0 ? Math.round((compliantCount / activeCount) * 1000) / 10 : 0;

  // Filter & Search Logic (matches KPI cards 1:1)
  const filteredVendors = useMemo(() => {
    return vendors.filter((v) => {
      const matchesSearch =
        v.name.toLowerCase().includes(search.toLowerCase()) ||
        v.contactEmail.toLowerCase().includes(search.toLowerCase()) ||
        v.documents.some((d) =>
          d.extractedData.taxIdOrEin?.toLowerCase().includes(search.toLowerCase())
        );

      if (!matchesSearch) return false;

      if (filter === "ALL") return true;
      if (filter === "HOLD") return isHoldVendor(v);
      if (filter === "EXPIRING") return isExpiringVendor(v);
      if (filter === "COMPLIANT") return isCompliantVendor(v);
      if (filter === "ACTION") return isNeedsAttentionVendor(v);
      return true;
    });
  }, [
    vendors,
    filter,
    search,
    isHoldVendor,
    isExpiringVendor,
    isCompliantVendor,
    isNeedsAttentionVendor,
  ]);

  const sortedVendors = useMemo(() => {
    if (!sortConfig) return filteredVendors;
    const dir = sortConfig.direction === "asc" ? 1 : -1;

    return [...filteredVendors].sort((a, b) => {
      if (sortConfig.key === "name") {
        const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        return cmp !== 0 ? cmp * dir : a.id.localeCompare(b.id) * dir;
      }

      if (sortConfig.key === "complianceStatus") {
        const rankA = COMPLIANCE_STATUS_RANK[a.complianceStatus] ?? 99;
        const rankB = COMPLIANCE_STATUS_RANK[b.complianceStatus] ?? 99;
        if (rankA !== rankB) return (rankA - rankB) * dir;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }

      if (sortConfig.key === "expirationDate") {
        const coiA = a.documents.find((d) => d.type === "COI");
        const coiB = b.documents.find((d) => d.type === "COI");
        const expStrA = coiA ? coiA.extractedData?.expirationDate || "2027-10-15" : undefined;
        const expStrB = coiB ? coiB.extractedData?.expirationDate || "2027-10-15" : undefined;
        const tsA = expStrA ? Date.parse(expStrA) : NaN;
        const tsB = expStrB ? Date.parse(expStrB) : NaN;
        const missingA = Number.isNaN(tsA);
        const missingB = Number.isNaN(tsB);

        if (missingA && missingB) {
          return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        }
        if (missingA) return 1;
        if (missingB) return -1;
        if (tsA !== tsB) return (tsA - tsB) * dir;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }

      return 0;
    });
  }, [filteredVendors, sortConfig]);

  const handleSortChange = useCallback((key: VendorSortKey) => {
    setSortConfig((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
    setCurrentPage(1);
  }, []);

  // Sync last 5 successful search queries to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(
        RECENT_SEARCHES_STORAGE_KEY,
        JSON.stringify(recentSearches)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [recentSearches]);

  const recordRecentSearch = useCallback(
    (rawQuery: string, explicitCount?: number) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) return;
      const count = explicitCount ?? filteredVendors.length;
      if (count <= 0) return;

      setRecentSearches((prev) => {
        const deduped = prev.filter(
          (item) => item.query.toLowerCase() !== trimmed.toLowerCase()
        );
        return [{ query: trimmed, count }, ...deduped].slice(0, 5);
      });
    },
    [filteredVendors.length]
  );

  // Auto-record paused successful search queries (>= 2 chars with matches)
  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed.length < 2 || filteredVendors.length === 0) return;
    const timer = window.setTimeout(() => {
      recordRecentSearch(trimmed, filteredVendors.length);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [search, filteredVendors.length, recordRecentSearch]);

  const handleSelectRecentSearch = useCallback(
    (query: string) => {
      setSearch(query);
      setCurrentPage(1);
      setRecentSearches((prev) => {
        const existing = prev.find(
          (item) => item.query.toLowerCase() === query.toLowerCase()
        );
        const rest = prev.filter(
          (item) => item.query.toLowerCase() !== query.toLowerCase()
        );
        if (!existing) return prev;
        return [existing, ...rest].slice(0, 5);
      });
    },
    []
  );

  const handleRemoveRecentSearch = useCallback((query: string) => {
    setRecentSearches((prev) =>
      prev.filter((item) => item.query.toLowerCase() !== query.toLowerCase())
    );
  }, []);

  const handleClearRecentSearches = useCallback(() => {
    setRecentSearches([]);
  }, []);

  const paginatedVendors = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedVendors.slice(start, start + pageSize);
  }, [sortedVendors, currentPage, pageSize]);

  const totalPages = Math.ceil(sortedVendors.length / pageSize) || 1;

  // Row selection
  const toggleSelectRow = (vendorId: string) => {
    setSelectedVendorIds((prev) => {
      const next = new Set(prev);
      if (next.has(vendorId)) next.delete(vendorId);
      else next.add(vendorId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (paginatedVendors.every((v) => selectedVendorIds.has(v.id))) {
      setSelectedVendorIds((prev) => {
        const next = new Set(prev);
        paginatedVendors.forEach((v) => next.delete(v.id));
        return next;
      });
    } else {
      setSelectedVendorIds((prev) => {
        const next = new Set(prev);
        paginatedVendors.forEach((v) => next.add(v.id));
        return next;
      });
    }
  };

  // Hold toggle
  const togglePaymentHold = (vendorId: string, options?: { silentToast?: boolean }) => {
    const currentVendor = vendors.find((v) => v.id === vendorId);
    if (!currentVendor) return;

    const nextStatus = currentVendor.paymentStatus === "HOLD" ? "ACTIVE" : "HOLD";
    const newLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      event:
        nextStatus === "HOLD"
          ? "Manual AP Payment Freeze Enforced"
          : "Manual AP Hold Override: Released",
      actor: "Finance Controller",
      detail:
        nextStatus === "HOLD"
          ? "Manual compliance payment freeze applied by underwriter."
          : "Payment hold lifted and invoice disbursements authorized.",
      severity: (nextStatus === "HOLD" ? "CRITICAL" : "SUCCESS") as
        | "CRITICAL"
        | "SUCCESS",
    };

    const updatedVendor: Vendor = {
      ...currentVendor,
      paymentStatus: nextStatus,
      auditLogs: [newLog, ...(currentVendor.auditLogs || [])],
    };

    setVendors((prev) => prev.map((v) => (v.id === vendorId ? updatedVendor : v)));
    setViewingDoc((curr) =>
      curr && curr.vendor.id === vendorId ? { ...curr, vendor: updatedVendor } : curr
    );

    // Single notification dispatch outside of state updater
    notify(
      nextStatus === "HOLD" ? "Payment Frozen" : "Payment Released",
      `${currentVendor.name} status updated to ${nextStatus}`,
      nextStatus === "HOLD" ? "warning" : "success",
      undefined,
      undefined,
      "Inspect Ledger",
      undefined,
      vendorId,
      options
    );
  };

  // Bulk actions
  const handleBulkHold = () => {
    setVendors((prev) =>
      prev.map((v) => (selectedVendorIds.has(v.id) ? { ...v, paymentStatus: "HOLD" } : v))
    );
    notify("Bulk Hold Applied", `Placed ${selectedVendorIds.size} vendors on hold`, "warning");
    setSelectedVendorIds(new Set());
  };

  const handleBulkRelease = () => {
    setVendors((prev) =>
      prev.map((v) => (selectedVendorIds.has(v.id) ? { ...v, paymentStatus: "ACTIVE" } : v))
    );
    notify("Bulk Hold Released", `Released ${selectedVendorIds.size} vendors`, "success");
    setSelectedVendorIds(new Set());
  };

  const selectedVendorsForBulk = useMemo(
    () => vendors.filter((v) => selectedVendorIds.has(v.id)),
    [vendors, selectedVendorIds]
  );

  const handleBulkNotice = () => {
    if (selectedVendorIds.size === 0) return;
    setShowBulkNoticeModal(true);
  };

  const handleConfirmBulkNotice = (items: BulkNoticeDispatchItem[]) => {
    const nowIso = new Date().toISOString();
    const itemById = new Map(items.map((item) => [item.vendor.id, item]));
    setVendors((prev) =>
      prev.map((v) => {
        const dispatch = itemById.get(v.id);
        if (!dispatch) return v;
        const newLog = {
          id: `log-bulk-notice-${Date.now()}-${v.id}`,
          timestamp: nowIso,
          event: `Bulk Compliance Cure Notice Dispatched (${dispatch.docType})`,
          actor: "AP Compliance Desk",
          detail: `Sent cure notice to ${v.contactEmail} • Subject: ${dispatch.subject}`,
          severity: "INFO" as const,
        };
        return { ...v, auditLogs: [newLog, ...(v.auditLogs || [])] };
      })
    );
    setShowBulkNoticeModal(false);
    setSelectedVendorIds(new Set());
    notify(
      "Bulk Notices Dispatched",
      `Sent personalized compliance notices to ${items.length} vendor${items.length === 1 ? "" : "s"}`,
      "success"
    );
  };

  // Notice modal
  const openNoticeModal = (vendor: Vendor, docType: string) => {
    const resolvedDocType = resolveVendorNoticeDocType(vendor, docType);
    const signoff = appSettings.defaultApSignoffName?.trim() || `Accounts Payable • ${appSettings.companyName}`;
    const initialBody = `Hi ${vendor.name} Accounts Receivable,\n\nDuring routine inbound compliance auditing for ${appSettings.companyName}, we identified that your ${resolvedDocType} requires an immediate update to clear outstanding invoice payments.\n\nPlease upload your renewed document directly to our secure portal or reply directly with the PDF attached to clear payment holds.\n\n${signoff}`;
    setEmailNoticeBody(initialBody);
    setNoticeVendor({ vendor, docType: resolvedDocType });
  };

  // Upload handler
  const handleUploadFiles = async (files: File[] | FileList, signal?: AbortSignal) => {
    setIsLoadingVendors(true);
    const fileList = Array.from(files);
    const results: BatchScannedResult[] = [];

    for (const file of fileList) {
      if (signal?.aborted) break;
      try {
        const formData = new FormData();
        formData.append("file", file, file.name);
        const res = await fetch("/api/extract-doc", {
          method: "POST",
          body: formData,
          signal,
        });
        if (signal?.aborted) break;
        if (res.ok) {
          const json = await res.json();
          results.push(json);
        }
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) {
          break;
        }
        results.push({
          fileName: file.name,
          vendorName: "Manual Audit Required",
          docType: "OTHER",
          details: "Network extraction timeout",
          coiCoverage: "N/A",
          coverageAmount: 0,
          expirationDate: "N/A",
          taxIdOrEin: "N/A",
          isSigned: false,
          status: "INCOMPLETE",
          statusNote: "(Review Required)",
          actionRequired: true,
          isExistingVendor: false,
        });
      }
    }

    if (signal?.aborted) {
      setIsLoadingVendors(false);
      notify("Ingestion Cancelled", "Stopped processing remaining files", "info");
      return;
    }

    const failedCount = results.filter((r) => r.status !== "VERIFIED").length;
    const passedCount = results.length - failedCount;
    setBatchResults(results);
    if (failedCount > 0) {
      setBatchDrawerFilter("all");
      setShowBatchDrawer(true);
      notify(
        "Batch Review Required",
        `${passedCount} passed · ${failedCount} failed or incomplete`,
        "warning"
      );
    } else {
      notify(
        "Batch Processing Complete",
        `Verified ${results.length} inbound compliance ${results.length === 1 ? "file" : "files"}`,
        "success"
      );
    }
    setIsLoadingVendors(false);
  };

  // Test preset trigger & Document OCR pipeline actions
  const handleTriggerPreset = useCallback((scenario: string) => {
    setIsLoadingVendors(true);
    setTimeout(() => {
      if (scenario === "compliant_coi") {
        setVendors((prev) =>
          prev.map((v) =>
            v.name.toLowerCase().includes("summit")
              ? {
                  ...v,
                  complianceStatus: "COMPLIANT",
                  paymentStatus: "ACTIVE",
                  auditLogs: [
                    {
                      id: `log-${Date.now()}`,
                      timestamp: new Date().toISOString(),
                      event: "COI Extraction Certified",
                      actor: "OCR Underwriting Engine",
                      detail: "Extracted valid $2M General Liability policy. Expiration Aug 2027.",
                      severity: "INFO",
                    },
                    ...(v.auditLogs || []),
                  ],
                }
              : v
          )
        );
        notify("Preset Loaded", "Summit Facility Care cleared with compliant $2M COI", "success");
      } else if (scenario === "expired_coi") {
        setVendors((prev) =>
          prev.map((v) =>
            v.name.toLowerCase().includes("apex")
              ? {
                  ...v,
                  complianceStatus: "EXPIRED",
                  paymentStatus: "HOLD",
                  auditLogs: [
                    {
                      id: `log-${Date.now()}`,
                      timestamp: new Date().toISOString(),
                      event: "Policy Lapse Detected",
                      actor: "OCR Underwriting Engine",
                      detail: "Inbound COI expired Oct 15, 2024. Automatic disbursement hold engaged.",
                      severity: "WARN",
                    },
                    ...(v.auditLogs || []),
                  ],
                }
              : v
          )
        );
        notify("Preset Loaded", "Apex Freight placed on hold due to expired COI", "warning");
      } else if (scenario === "invalid_ein") {
        setVendors((prev) =>
          prev.map((v) =>
            v.name.toLowerCase().includes("beacon") || v.name.toLowerCase().includes("summit")
              ? {
                  ...v,
                  complianceStatus: "ACTION_REQUIRED",
                  paymentStatus: "HOLD",
                  auditLogs: [
                    {
                      id: `log-${Date.now()}`,
                      timestamp: new Date().toISOString(),
                      event: "TIN Discrepancy Flagged",
                      actor: "OCR Underwriting Engine",
                      detail: "W-9 TIN missing or unreadable. IRS matching failed. Payment hold instituted.",
                      severity: "WARN",
                    },
                    ...(v.auditLogs || []),
                  ],
                }
              : v
          )
        );
        notify("Preset Loaded", "Beacon Janitorial flagged with missing TIN hold", "warning");
      } else if (scenario === "unverified_doc") {
        notify("Ingestion Refusal", "Unregistered entity: Document rejected by intake schema", "error");
      }
      setIsLoadingVendors(false);
    }, 450);
  }, [notify]);

  const handleApplyPreset = useCallback((doc: SampleDoc) => {
    handleTriggerPreset(doc.scenarioKey);
    setShowIngestModal(false);
  }, [handleTriggerPreset]);

  const handleRunInBackground = useCallback((doc: SampleDoc) => {
    notify(
      "Background Processing",
      `Extracting ${doc.fileName} in background queue...`,
      "info"
    );
    setShowIngestModal(false);
    setTimeout(() => {
      handleTriggerPreset(doc.scenarioKey);
      notify(
        "Extraction Finished",
        `OCR completed for ${doc.fileName}. Underwriting ledger updated.`,
        doc.expectedStatus === "COMPLIANT" ? "success" : "warning"
      );
    }, 1500);
  }, [handleTriggerPreset, notify]);

  const handleInspectDoc = useCallback((vendorName: string) => {
    const searchKey = vendorName.split(" ")[0].toLowerCase();
    const targetVendor = vendors.find(
      (v) =>
        v.name.toLowerCase().includes(vendorName.toLowerCase()) ||
        v.name.toLowerCase().includes(searchKey)
    );
    if (targetVendor && targetVendor.documents.length > 0) {
      setShowIngestModal(false);
      handleOpenDoc(targetVendor, targetVendor.documents[0]);
    } else {
      notify("Audit Record", `No matching document record found for ${vendorName}`, "info");
    }
  }, [vendors, handleOpenDoc, notify]);

  // Benchmark reset
  const handleResetBenchmark = () => {
    setIsLoadingVendors(true);
    setTimeout(() => {
      setVendors(INITIAL_VENDORS);
      setFilter("ALL");
      setSearch("");
      setSortConfig(null);
      setCurrentPage(1);
      setPageSize(10);
      setSelectedVendorIds(new Set());
      setBatchResults(null);
      setShowBatchDrawer(false);
      notify("Benchmark Restored", "Reset ledger to 148 benchmark dataset", "info");
      setIsLoadingVendors(false);
    }, 400);
  };

  // CSV Export
  const handleExportCsv = () => {
    const headers = "Vendor,Email,Payment Status,Terms,Compliance Status,COI Coverage,W9 TIN\n";
    const rows = sortedVendors
      .map(
        (v) =>
          `"${v.name}","${v.contactEmail}","${v.paymentStatus}","${v.paymentTerms}","${v.complianceStatus}","${
            v.documents.find((d) => d.type === "COI")?.extractedData?.coverageLabel || "N/A"
          }","${v.documents.find((d) => d.type === "W9")?.extractedData?.taxIdOrEin || "N/A"}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `taldra_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify("CSV Export Complete", `Exported ${filteredVendors.length} records`, "success");
    recordAction("Exported CSV");
  };

  // Global Keyboard Shortcuts Manager ('S' or '/' for search, 'I' for ingest, 'N' for notifications, '?' for help modal, etc.)
  useKeyboardShortcuts({
    onFocusSearch: () => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
        searchInputRef.current.select();
      }
    },
    onOpenIngest: () => setShowIngestModal(true),
    onToggleNotifications: () => {
      setShowNotificationDrawer((prev) => !prev);
      setUnreadNotificationCount(0);
    },
    onToggleSettings: () => setShowSettingsModal((prev) => !prev),
    onToggleSimulator: () => setShowSimulatorDrawer((prev) => !prev),
    onToggleTheme: () => toggleTheme(!isDarkMode),
    onToggleShortcutsModal: () => setShowShortcutsModal((prev) => !prev),
    onFilterChange: (newFilter) => {
      setFilter(newFilter);
      setCurrentPage(1);
      notify("View Filtered", `Active ledger filter: ${newFilter.replace("_", " ")}`, "info");
    },
    onClearSelection: () => {
      if (selectedVendorIds.size > 0) {
        setSelectedVendorIds(new Set());
        notify("Selection Cleared", "Deselected all active table rows", "info");
      }
    },
    onExportCsv: () => {
      handleExportCsv();
    },
    onEscape: () => false,
  });

  return (
    <div className="min-h-screen font-sans selection:bg-slate-900 selection:text-white dark:selection:bg-white dark:selection:text-black">
      {/* 1. TOP NAVIGATION (Obsidian / Slate Glass & Crisp Capsule Pills) */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111216] sm:bg-white/90 sm:dark:bg-[#111216]/90 backdrop-blur-md transition-colors">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand zone: theme-aware Taldra logo mark + client header */}
          <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0 overflow-hidden">
            <img
              src="/taldra-logo-light.png"
              alt="Taldra"
              referrerPolicy="no-referrer"
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0 dark:hidden select-none"
            />
            <img
              src="/taldra-logo-dark.png"
              alt="Taldra"
              referrerPolicy="no-referrer"
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0 hidden dark:block select-none"
            />
            <div className="sm:hidden min-w-0">
              <h1 className="font-semibold text-xs text-slate-900 dark:text-zinc-100 tracking-tight leading-none truncate">
                {appSettings.companyName || "Acme Logistics Inc."}
              </h1>
              <p className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                Taldra
              </p>
            </div>
            <div className="hidden sm:block min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-zinc-100 tracking-tight leading-none transition-colors shrink-0">
                  Taldra
                </h1>
                <span
                  className="text-slate-300 dark:text-zinc-700 font-light select-none"
                  aria-hidden="true"
                >
                  |
                </span>
                <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-zinc-300 truncate transition-colors">
                  {appSettings.companyName || "Acme Logistics Inc."}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-1 transition-colors truncate">
                Enterprise Autonomous Compliance Ledger
              </p>
            </div>
          </div>

          {/* Right Action Cluster (Mobile: Bell, Ingest, Menu; Desktop: Theme, Alerts, Shortcuts, Reports, Settings, Ingest CTA) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Theme Toggle (desktop/tablet; on mobile lives inside Menu sheet) */}
            <Tooltip content="Toggle Dark / Light Theme" side="bottom" className="hidden sm:inline-flex">
              <button
                onClick={(e) => toggleTheme(!isDarkMode, e)}
                aria-label="Toggle Dark / Light Theme"
                className="w-9 h-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:text-zinc-300 dark:hover:text-white flex items-center justify-center cursor-pointer transition-all duration-200 shadow-2xs"
              >
                <Sun className="w-3.5 h-3.5 hidden dark:block" />
                <Moon className="w-3.5 h-3.5 block dark:hidden" />
              </button>
            </Tooltip>

            {/* Notification Bell */}
            <Tooltip content="Activity & Alerts" side="bottom">
              <button
                onClick={() => {
                  setShowNotificationDrawer(true);
                  setUnreadNotificationCount(0);
                }}
                aria-label="Activity and Alerts"
                className="w-9 h-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:text-zinc-300 dark:hover:text-white flex items-center justify-center cursor-pointer relative transition-colors shadow-2xs"
              >
                <Bell className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-full bg-slate-900 text-white dark:bg-white dark:text-black text-[9px] font-bold font-mono flex items-center justify-center">
                    {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                  </span>
                )}
              </button>
            </Tooltip>

            {/* Keyboard Shortcuts Trigger Button (desktop/tablet) */}
            <Tooltip content="Keyboard Shortcuts" shortcut="?" side="bottom" className="hidden sm:inline-flex">
              <button
                onClick={() => setShowShortcutsModal(true)}
                aria-label="Keyboard Shortcuts"
                className="w-9 h-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:text-zinc-300 dark:hover:text-white flex items-center justify-center cursor-pointer transition-all duration-200 shadow-2xs group"
              >
                <Keyboard className="w-3.5 h-3.5 group-hover:scale-110 transition-transform text-slate-600 dark:text-zinc-300 group-hover:text-slate-900 dark:group-hover:text-white" />
              </button>
            </Tooltip>

            {/* Automated Reports Plugin Launcher (desktop/tablet) */}
            <Tooltip
              content={isNavigatingToReports ? "Opening Automated Report Generator..." : "Open Automated Report Generator"}
              side="bottom"
              className="hidden sm:inline-flex"
            >
              <Link
                href="/reports"
                onClick={() => {
                  consumeOverlayHistoryOnNavigation();
                  recordAction("Opened Reports");
                  if (!isNavigatingToReports) {
                    setIsNavigatingToReports(true);
                  }
                }}
                aria-busy={isNavigatingToReports}
                className={cn(
                  "flex px-3.5 py-2 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white items-center gap-1.5 transition-colors shadow-2xs",
                  isNavigatingToReports
                    ? "rainbow-loading-pill pointer-events-none cursor-wait text-slate-900 dark:text-white"
                    : "cursor-pointer"
                )}
              >
                {isNavigatingToReports ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-slate-800 dark:text-white" />
                ) : (
                  <FileBarChart2 className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-zinc-300" />
                )}
                <span className="hidden md:inline text-xs font-medium">
                  {isNavigatingToReports ? "Loading..." : "Reports"}
                </span>
              </Link>
            </Tooltip>

            {/* Settings Button (desktop/tablet) */}
            <Tooltip content="System Settings & Rules" shortcut="," side="bottom" className="hidden sm:inline-flex">
              <button
                onClick={() => setShowSettingsModal(true)}
                aria-label="System Settings and Rules"
                className="flex px-2.5 md:px-3.5 py-2 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-slate-100/80 hover:bg-slate-200 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white items-center gap-1.5 cursor-pointer transition-colors shadow-2xs group"
              >
                <Settings className="w-3.5 h-3.5 group-hover:rotate-45 transition-transform duration-300 text-slate-600 dark:text-zinc-300 group-hover:text-slate-900 dark:group-hover:text-white" />
                <span className="hidden md:inline text-xs font-medium">Settings</span>
              </button>
            </Tooltip>

            {/* Ingest Documents CTA */}
            <Tooltip content="Ingest Inbound Documents" shortcut="I" side="bottom" align="end">
              <button
                onClick={() => setShowIngestModal(true)}
                aria-label="Ingest Documents"
                className="px-3 sm:px-4 h-9 sm:h-auto sm:py-2 rounded-full bg-slate-900 text-white hover:bg-black dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all group"
              >
                <FileUp className="w-4 h-4 shrink-0 group-hover:scale-105 transition-transform" />
                <span className="hidden sm:inline md:hidden">Ingest</span>
                <span className="hidden md:inline">Ingest Documents</span>
              </button>
            </Tooltip>

            {/* Mobile Overflow Menu Button (opens BottomSheet) */}
            <button
              type="button"
              onClick={() => setShowMobileMenu(true)}
              aria-label="Open menu"
              title="More navigation options"
              className="flex sm:hidden w-9 h-9 rounded-full border border-slate-200 dark:border-zinc-800/90 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:text-zinc-300 dark:hover:text-white items-center justify-center cursor-pointer transition-colors shadow-2xs"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* 2. MAIN WORKSPACE VIEWPORT */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* KPI Summary Cards with Braille Skeletons & Soft Crossfade */}
        <KpiMetricsBar
          activeCount={activeCount}
          needsAttentionCount={needsAttentionCount}
          holdCount={holdCount}
          expiringCount={expiringCount}
          compliantCount={compliantCount}
          compliantPercentage={compliantPercentage}
          filter={filter}
          onFilterChange={(f) => {
            setFilter(f);
            setCurrentPage(1);
          }}
          isLoading={isLoadingVendors}
          isDarkMode={isDarkMode}
        />

        {/* Telemetry Trend Chart (Green/Yellow/Orange, No Blue) */}
        <ComplianceTrendChart
          currentComplianceRate={compliantPercentage}
          currentTotalVendors={activeCount}
          currentCompliantCount={compliantCount}
          currentHoldCount={holdCount}
          currentExpiringCount={expiringCount}
          isDarkMode={isDarkMode}
        />

        {/* Ledger Toolbar (Search, B&W Pills, Batch Actions, Zero Blue, No Demo Buttons) */}
        <LedgerToolbar
          search={search}
          onSearchChange={(s) => {
            setSearch(s);
            setCurrentPage(1);
          }}
          matchingResultCount={filteredVendors.length}
          recentSearches={isClient ? recentSearches : []}
          onCommitSearch={(q) => recordRecentSearch(q, filteredVendors.length)}
          onSelectRecentSearch={handleSelectRecentSearch}
          onRemoveRecentSearch={handleRemoveRecentSearch}
          onClearRecentSearches={handleClearRecentSearches}
          searchInputRef={searchInputRef}
          selectedVendorIds={selectedVendorIds}
          onBulkNotice={handleBulkNotice}
          onBulkHold={handleBulkHold}
          onBulkRelease={handleBulkRelease}
          onClearSelection={() => setSelectedVendorIds(new Set())}
          onOpenSimulator={() => setShowSimulatorDrawer(true)}
          onResetBenchmark={handleResetBenchmark}
          onExportCsv={handleExportCsv}
          onExportAuditPackage={() => {
            handleExportCsv();
            notify("Audit Archive Generated", "Exported certified compliance dossier", "success");
          }}
          isDarkMode={isDarkMode}
        />

        {/* Batch Scanned Results Summary Strip */}
        <BatchResultsTable
          results={batchResults || []}
          onDismiss={() => {
            setShowBatchDrawer(false);
            setBatchResults(null);
          }}
          onOpenDrawer={(nextFilter) => {
            setBatchDrawerFilter(nextFilter);
            setShowBatchDrawer(true);
          }}
          isDarkMode={isDarkMode}
        />

        {/* High-Density Compliance Ledger Container */}
        <div className="glass-box overflow-hidden">
          <VendorTable
            vendors={paginatedVendors}
            isLoading={isLoadingVendors}
            selectedVendorIds={selectedVendorIds}
            sortConfig={sortConfig}
            onSortChange={handleSortChange}
            onToggleSelectAll={toggleSelectAll}
            onToggleSelectRow={toggleSelectRow}
            onSelectVendor={(v) => {
              if (search.trim() && filteredVendors.length > 0) {
                recordRecentSearch(search, filteredVendors.length);
              }
              setSelectedDrawerVendorId(v.id);
            }}
            onViewDoc={handleOpenDoc}
            onOpenNotice={openNoticeModal}
            onToggleHold={togglePaymentHold}
            onNotify={notify}
            filterKey={filter}
            isDarkMode={isDarkMode}
          />
          <VendorMobileCards
            vendors={paginatedVendors}
            isLoading={isLoadingVendors}
            selectedVendorIds={selectedVendorIds}
            onToggleSelectRow={toggleSelectRow}
            onSelectVendor={(v) => setSelectedDrawerVendorId(v.id)}
            onViewDoc={handleOpenDoc}
            onOpenNotice={openNoticeModal}
            onToggleHold={togglePaymentHold}
            filterKey={filter}
            isDarkMode={isDarkMode}
          />

          {/* Table Bottom Bar with SmartDropdown & Compact Pagination */}
          <TablePaginationBar
            totalItems={filteredVendors.length}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            isDarkMode={isDarkMode}
          />
        </div>
      </main>

      {/* 3. MODALS & DRAWERS */}
      <DocumentAuditModal
        isOpen={!!viewingDoc}
        onClose={() => {
          setViewingDoc(null);
          setIsDocMinimized(false);
        }}
        document={viewingDoc?.doc || null}
        vendor={viewingDoc?.vendor || null}
        isMinimized={isDocMinimized}
        setIsMinimized={setIsDocMinimized}
        onToggleHold={(id) => togglePaymentHold(id, { silentToast: true })}
        onOpenNotice={openNoticeModal}
        onSwitchDocument={(nextDoc) =>
          setViewingDoc((curr) => (curr ? { ...curr, doc: nextDoc } : curr))
        }
        isDarkMode={isDarkMode}
        onNotify={notify}
      />

      <IngestDocumentModal
        isOpen={showIngestModal}
        onClose={() => setShowIngestModal(false)}
        stagedDocs={stagedIngestDocs}
        onStagedDocsChange={setStagedIngestDocs}
        onUploadFiles={handleUploadFiles}
        onTriggerPreset={handleTriggerPreset}
        onApplyPreset={handleApplyPreset}
        onRunInBackground={handleRunInBackground}
        onInspectDoc={handleInspectDoc}
        onNotify={notify}
        isDarkMode={isDarkMode}
      />

      <NoticeEmailModal
        isOpen={!!noticeVendor}
        onClose={() => setNoticeVendor(null)}
        vendor={noticeVendor?.vendor || null}
        docType={noticeVendor?.docType || "Compliance Document"}
        initialBody={emailNoticeBody}
        onSendNotice={(v, docType, _emailBody, meta) => {
          const targetRecipient = meta?.recipient?.trim() || v.contactEmail;
          const hasFormatting = Boolean(
            meta?.html && /<(b|strong|i|em|s|strike|code|ul|ol|blockquote)\b/i.test(meta.html)
          );
          const formatLabel = hasFormatting ? "Formatted HTML + Plain Text" : "Standard Text";
          const newLog = {
            id: `log-notice-${Date.now()}`,
            timestamp: new Date().toISOString(),
            event: `Compliance Cure Notice Dispatched (${docType})`,
            actor: "AP Compliance Desk",
            detail: `Sent ${formatLabel} cure notice to ${targetRecipient} • Subject: ${meta?.subject || docType}`,
            severity: "INFO" as const,
          };
          setVendors((prev) =>
            prev.map((item) =>
              item.id === v.id
                ? { ...item, auditLogs: [newLog, ...(item.auditLogs || [])] }
                : item
            )
          );
          notify(
            "Notice Dispatched",
            `Sent ${docType} cure notice (${formatLabel}) to ${targetRecipient}`,
            "success",
            undefined,
            undefined,
            "Inspect Ledger",
            undefined,
            v.id
          );
        }}
        onSaveDraft={(v, docType) => {
          notify(
            "Draft Saved",
            `Saved ${docType} notice draft for ${v.name}`,
            "info"
          );
        }}
        isDarkMode={isDarkMode}
      />

      <BulkNoticeModal
        isOpen={showBulkNoticeModal}
        onClose={() => setShowBulkNoticeModal(false)}
        selectedVendors={selectedVendorsForBulk}
        companyName={appSettings.companyName || "Acme Logistics Inc."}
        defaultSignoff={
          appSettings.defaultApSignoffName?.trim() ||
          `Accounts Payable • ${appSettings.companyName || "Acme Logistics Inc."}`
        }
        onConfirmSend={handleConfirmBulkNotice}
      />

      <SimulatorDrawer
        isOpen={showSimulatorDrawer}
        onClose={() => setShowSimulatorDrawer(false)}
        vendors={vendors}
        onRecalculateVendors={() => {
          setVendors((prev) => recalculateAllVendors(prev as any) as any);
          notify("Ledger Recalculated", "Re-evaluated all rule sets against baseline benchmark", "success");
        }}
        onSimulateLapse={(id) => {
          setVendors((prev) =>
            prev.map((v) =>
              v.id === id ? { ...v, complianceStatus: "EXPIRED", paymentStatus: "HOLD" } : v
            )
          );
          notify("Policy Lapse Enforced", "Vendor flagged as EXPIRED and placed on payment hold", "warning");
        }}
        onSimulateCure={(id) => {
          setVendors((prev) =>
            prev.map((v) =>
              v.id === id ? { ...v, complianceStatus: "COMPLIANT", paymentStatus: "ACTIVE" } : v
            )
          );
          notify("Renewal Certified", "Vendor policy renewed through 2027 and payment hold released", "success");
        }}
        onCertifyW9={(id) => {
          setVendors((prev) =>
            prev.map((v) => {
              if (v.id === id) {
                const updatedDocs = v.documents.map((d) =>
                  d.type === "W9"
                    ? {
                        ...d,
                        status: "VERIFIED" as const,
                        extractedData: {
                          ...d.extractedData,
                          taxIdOrEin: d.extractedData?.taxIdOrEin || "XX-XXX8921",
                          isSigned: true,
                        },
                      }
                    : d
                );
                return { ...v, documents: updatedDocs };
              }
              return v;
            })
          );
          notify("Form W-9 Certified", "IRS Tax Identification Number verified", "success");
        }}
        onAdvanceDays={(days) => {
          setVendors((prev) => {
            const simDate = new Date(BENCHMARK_DATE);
            simDate.setDate(simDate.getDate() + days);
            return prev.map((v) => {
              const evalRes = evaluateVendorCompliance(v as any, undefined, simDate);
              return {
                ...v,
                complianceStatus: evalRes.status,
                paymentStatus: evalRes.paymentHold ? "HOLD" : v.paymentStatus,
              };
            });
          });
          notify("Time Travel Applied", `Simulated audit clock advanced by ${days} days`, "info");
        }}
        onResetToProduction={handleResetBenchmark}
        isDarkMode={isDarkMode}
      />

      <NotificationDrawer
        isOpen={showNotificationDrawer}
        onClose={() => setShowNotificationDrawer(false)}
        notifications={notifications}
        vendors={vendors}
        onClearAll={() => setNotifications([])}
        onDismiss={(id) => setNotifications((prev) => prev.filter((n) => n.id !== id))}
        onInspectVendor={(vendorId) => {
          setSelectedDrawerVendorId(vendorId);
          setShowNotificationDrawer(false);
        }}
        isDarkMode={isDarkMode}
      />

      <BatchResultsDrawer
        isOpen={showBatchDrawer && Boolean(batchResults && batchResults.length > 0)}
        onClose={() => setShowBatchDrawer(false)}
        results={batchResults || []}
        initialFilter={batchDrawerFilter}
        vendors={vendors}
        onDismissAll={() => {
          setShowBatchDrawer(false);
          setBatchResults(null);
        }}
        onOpenVendor={(vendorId) => {
          setShowBatchDrawer(false);
          setSelectedDrawerVendorId(vendorId);
        }}
        onReupload={() => {
          setShowBatchDrawer(false);
          setShowIngestModal(true);
        }}
        onOpenNotice={(vendor, docType) => {
          setShowBatchDrawer(false);
          openNoticeModal(vendor, docType);
        }}
        isDarkMode={isDarkMode}
      />

      <VendorDetailDrawer
        isOpen={!!selectedDrawerVendor}
        onClose={() => setSelectedDrawerVendorId(null)}
        vendor={selectedDrawerVendor}
        companyName={appSettings.companyName || "Acme Logistics Inc."}
        onInspectDoc={handleOpenDoc}
        onOpenNotice={openNoticeModal}
        onToggleHold={(id) => togglePaymentHold(id, { silentToast: true })}
        onUpdateVendor={(vendorId, updates) => {
          let updatedName = updates.name;
          setVendors((prev) =>
            prev.map((v) => {
              if (v.id !== vendorId) return v;
              const changes: string[] = [];
              if (updates.name !== v.name) {
                changes.push(`Name: "${v.name}" → "${updates.name}"`);
              }
              if (updates.contactEmail !== v.contactEmail) {
                changes.push(`Email: ${v.contactEmail} → ${updates.contactEmail}`);
              }
              if (updates.paymentTerms !== v.paymentTerms) {
                changes.push(`Terms: ${v.paymentTerms} → ${updates.paymentTerms}`);
              }
              updatedName = updates.name;
              const newLog = {
                id: `log-edit-${Date.now()}`,
                timestamp: new Date().toISOString(),
                event: "Vendor Profile Updated",
                actor: "AP Compliance Desk",
                detail: changes.join(" · ") || "Updated contact metadata",
                severity: "INFO" as const,
              };
              return {
                ...v,
                ...updates,
                auditLogs: [newLog, ...(v.auditLogs || [])],
              };
            })
          );
          notify("Vendor Profile Updated", `Saved profile changes for ${updatedName}`, "success");
        }}
        onNotify={notify}
        isDarkMode={isDarkMode}
        suppressEscape={Boolean(
          (viewingDoc && !isDocMinimized) ||
            noticeVendor ||
            showSettingsModal ||
            showShortcutsModal
        )}
      />

      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        appSettings={appSettings}
        setAppSettings={setAppSettings}
        onSave={async (s) => {
          setAppSettings(s);
        }}
        notify={notify}
        isDarkMode={isDarkMode}
        setIsDarkMode={toggleTheme}
        isSupportOpen={showSupportModal}
        onOpenSupport={(view) => {
          setSupportContext(view);
          setShowSupportModal(true);
        }}
      />

      <SupportBugModal
        isOpen={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        currentView={supportContext}
        isDarkMode={isDarkMode}
        onSubmitted={(ticketId, category) => {
          const label =
            category === "ui_friction"
              ? "UI feedback"
              : category === "feature"
              ? "Idea"
              : "Bug report";
          notify(
            `${label} submitted`,
            `Thanks for flagging this. Reference ID: ${ticketId}.`,
            "success"
          );
        }}
      />

      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
        isDarkMode={isDarkMode}
        onActionTrigger={(actionId) => {
          switch (actionId) {
            case "search":
              setTimeout(() => {
                if (searchInputRef.current) {
                  searchInputRef.current.focus();
                  searchInputRef.current.select();
                }
              }, 50);
              break;
            case "ingest":
              setShowIngestModal(true);
              break;
            case "notifications":
              setShowNotificationDrawer(true);
              setUnreadNotificationCount(0);
              break;
            case "settings":
              setShowSettingsModal(true);
              break;
            case "simulator":
              setShowSimulatorDrawer(true);
              break;
            case "theme":
              toggleTheme(!isDarkMode);
              break;
            case "help":
              setShowShortcutsModal(true);
              break;
            case "export":
              handleExportCsv();
              break;
            case "clear-selection":
              setSelectedVendorIds(new Set());
              notify("Selection Cleared", "Deselected all active table rows", "info");
              break;
            case "filter-all":
              setFilter("ALL");
              setCurrentPage(1);
              notify("View Filtered", "Active ledger filter: ALL", "info");
              break;
            case "filter-attention":
              setFilter("ACTION");
              setCurrentPage(1);
              notify("View Filtered", "Active ledger filter: NEEDS ATTENTION", "info");
              break;
            case "filter-hold":
              setFilter("HOLD");
              setCurrentPage(1);
              notify("View Filtered", "Active ledger filter: PAYMENT HOLD", "info");
              break;
            case "filter-expiring":
              setFilter("EXPIRING");
              setCurrentPage(1);
              notify("View Filtered", "Active ledger filter: EXPIRING SOON", "info");
              break;
            case "filter-compliant":
              setFilter("COMPLIANT");
              setCurrentPage(1);
              notify("View Filtered", "Active ledger filter: VERIFIED COMPLIANT", "info");
              break;
            default:
              break;
          }
        }}
      />

      {/* Dashboard-Wide File Drop Overlay */}
      <AnimatePresence>
        {isDashboardDragActive && !showIngestModal && !isProtectedDropWindowOpen && (
          <motion.div
            key="dashboard-file-drop-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            aria-hidden="true"
            className="fixed inset-0 z-[60] pointer-events-none flex items-center justify-center p-6 bg-slate-900/25 dark:bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.96, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 8 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="modal-surface border-2 border-dashed border-emerald-500/80 dark:border-emerald-400/75 px-8 py-7 max-w-md w-full text-center shadow-2xl"
            >
              <div className="w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <UploadCloud className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Drop to Open Inbound Ingestion
              </h3>
              <p className="text-xs font-mono text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Loads supported PDFs &amp; certified carrier scans (up to 15 MB). Irrelevant files are filtered out automatically.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Navigation Overflow Sheet */}
      <BottomSheet
        open={showMobileMenu}
        onClose={() => setShowMobileMenu(false)}
        ariaLabel="Navigation menu"
        maxWidthClass="sm:max-w-sm"
        zIndexClass="z-50"
      >
        <MobileMenuContent
          companyName={appSettings.companyName}
          isDarkMode={isDarkMode}
          isNavigatingToReports={isNavigatingToReports}
          onOpenReports={() => {
            recordAction("Opened Reports");
            if (!isNavigatingToReports) setIsNavigatingToReports(true);
            router.push("/reports");
          }}
          onReportsTimeout={() => setIsNavigatingToReports(false)}
          onOpenSettings={() => setShowSettingsModal(true)}
          onToggleTheme={(e) => toggleTheme(!isDarkMode, e)}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
          onOpenSupport={() => {
            setSupportContext("Vendor Ledger");
            setShowSupportModal(true);
          }}
        />
      </BottomSheet>

      {/* Floating Obsidian Toast Notifications */}
      <ToastContainer
        toasts={activeToasts}
        onDismiss={dismissToast}
        onDismissAll={() => setActiveToasts([])}
      />
    </div>
  );
}
