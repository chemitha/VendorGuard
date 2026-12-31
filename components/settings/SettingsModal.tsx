"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Bell,
  Scale,
  Mail,
  X,
  Check,
  Copy,
  Lock,
  Send,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Users,
  User,
  SlidersHorizontal,
  Code,
  ArrowLeft,
  Monitor,
  Sun,
  Moon,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Activity,
  FileText,
  CheckCircle2,
  AlertCircle,
  Terminal,
  Eye,
  Clock,
  Zap,
  Trash2,
  Unlink,
  RotateCcw,
  Bug,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeLayer } from "@/lib/escapeStack";
import { useSwipeRightToClose } from "@/components/ui/useSwipeRightToClose";
import { SmartDropdown, DropdownOption } from "@/components/ui/SmartDropdown";
import { EmojiInput } from "@/components/ui/EmojiInput";
import { ActionButton, ActionButtonStatus } from "@/components/ui/ActionButton";
import { HoldConfirmButton } from "@/components/ui/HoldConfirmButton";
import { Tooltip } from "@/components/ui/Tooltip";
import { PWAInstallButton } from "@/components/pwa/PWAInstallButton";
import { PlansAndTiersTab } from "./PlansAndTiersTab";

export interface DeliveryLogItem {
  id: string;
  timestamp: string;
  channel: "slack" | "teams" | "email";
  triggerType: "expired_coi" | "missing_w9" | "upcoming_expiry";
  vendorName: string;
  target: string;
  statusCode: number;
  statusText: string;
  latencyMs: number;
  requestHeaders: Record<string, string>;
  payload: any;
  responseBody: any;
}

const DEFAULT_DELIVERY_LOGS: DeliveryLogItem[] = [
  {
    id: "log-seed-1",
    timestamp: "Today at 01:14 PM",
    channel: "slack",
    triggerType: "expired_coi",
    vendorName: "Apex Freight Systems LLC",
    target: "#ap-compliance",
    statusCode: 200,
    statusText: "OK",
    latencyMs: 118,
    requestHeaders: {
      "Content-Type": "application/json",
      "User-Agent": "Acme-Compliance-Bot/2.4 (Enterprise)",
      "X-Acme-Tenant-ID": "acme-logistics-us-east-1",
      "X-Compliance-Event": "expired_coi",
    },
    payload: {
      channel: "#ap-compliance",
      username: "Acme Compliance Bot",
      blocks: [
        {
          type: "header",
          text: { type: "plain_text", text: "⚠️ ACME AP COMPLIANCE VIOLATION INTERCEPTED" },
        },
        {
          type: "section",
          fields: [
            { type: "mrkdwn", text: "*Vendor Entity:*\nApex Freight Systems LLC" },
            { type: "mrkdwn", text: "*Trigger Event:*\nPolicy Lapsed (Expired Sep 30, 2026)" },
            { type: "mrkdwn", text: "*Required GL:*\n$1,000,000 Minimum" },
            { type: "mrkdwn", text: "*Status:*\n🔴 AUTOMATIC AP PAYMENT FREEZE APPLIED" },
          ],
        },
      ],
    },
    responseBody: { ok: true, channel: "#ap-compliance", messageId: "msg_9f28a8d1", mode: "enterprise_sandbox" },
  },
  {
    id: "log-seed-2",
    timestamp: "Today at 12:45 PM",
    channel: "email",
    triggerType: "missing_w9",
    vendorName: "Beacon Security Systems",
    target: "ap-alerts@acmelogistics.com",
    statusCode: 200,
    statusText: "OK",
    latencyMs: 94,
    requestHeaders: {
      "Content-Type": "application/json",
      "User-Agent": "Acme-Compliance-Bot/2.4 (Enterprise)",
    },
    payload: {
      to: "ap-alerts@acmelogistics.com",
      from: "Acme Compliance Controller <compliance-alerts@acmelogistics.com>",
      subject: "[ACTION REQUIRED] Compliance Action Required: Missing Form W-9 - Beacon Security Systems",
      template: "compliance_violation_notice_v1",
    },
    responseBody: { ok: true, messageId: "email_b47c01ee" },
  },
  {
    id: "log-seed-3",
    timestamp: "Yesterday at 04:32 PM",
    channel: "teams",
    triggerType: "upcoming_expiry",
    vendorName: "Titan Facility Solutions",
    target: "Finance / AP Teams Channel",
    statusCode: 200,
    statusText: "OK",
    latencyMs: 142,
    requestHeaders: {
      "Content-Type": "application/json",
      "User-Agent": "Acme-Compliance-Bot/2.4 (Enterprise)",
    },
    payload: {
      type: "message",
      attachments: [
        {
          contentType: "application/vnd.microsoft.card.adaptive",
          content: {
            $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
            type: "AdaptiveCard",
            version: "1.5",
            body: [
              {
                type: "TextBlock",
                text: "⚠️ ADVANCE NOTICE: COI EXPIRING IN 30 DAYS",
                weight: "Bolder",
                size: "Medium",
                color: "Warning",
              },
              {
                type: "FactSet",
                facts: [
                  { title: "Vendor:", value: "Titan Facility Solutions" },
                  { title: "Expiration Date:", value: "Nov 14, 2026" },
                  { title: "Coverage:", value: "$1,000,000 General Liability" },
                ],
              },
            ],
          },
        },
      ],
    },
    responseBody: { ok: true, mode: "enterprise_sandbox" },
  },
];

export interface ChannelSettings {
  enabled: boolean;
  webhookUrl?: string;
  channelTarget?: string;
  recipients?: string;
  mode?: "single" | "multi";
  frequency?: "realtime" | "daily_summary" | "both";
}

export interface AppSettings {
  slackWebhookUrl: string;
  teamsWebhookUrl?: string;
  alertEmail?: string;
  alertDestination: "slack" | "teams" | "email";
  channels?: {
    slack: {
      enabled: boolean;
      webhookUrl: string;
      channelTarget: string;
    };
    teams: {
      enabled: boolean;
      webhookUrl: string;
      channelTarget: string;
    };
    email: {
      enabled: boolean;
      recipients: string;
      mode: "single" | "multi";
      frequency: "realtime" | "daily_summary" | "both";
    };
  };
  triggers: {
    expiredCoi: boolean;
    missingW9: boolean;
    upcomingExpiry: boolean;
  };
  companyName: string;
  requireSignedW9: boolean;
  minCoiCoverage: number;
  noticeLeadDays: number;
  autoHoldEnforcement: boolean;
  inboundEmailAlias: string;
  defaultApSignoffName?: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  slackWebhookUrl: "https://hooks.slack.com/services/T00/B00/XXXX",
  teamsWebhookUrl: "https://acme.webhook.office.com/webhookb2/XXXX",
  alertEmail: "ap-alerts@acmelogistics.com, controller@acmelogistics.com",
  alertDestination: "slack",
  channels: {
    slack: {
      enabled: true,
      webhookUrl: "https://hooks.slack.com/services/T00/B00/XXXX",
      channelTarget: "#ap-compliance (Shared AP & Procurement Team)",
    },
    teams: {
      enabled: false,
      webhookUrl: "https://acme.webhook.office.com/webhookb2/XXXX",
      channelTarget: "Finance / AP Teams channel via Power Automate",
    },
    email: {
      enabled: true,
      recipients: "ap-alerts@acmelogistics.com, controller@acmelogistics.com",
      mode: "multi",
      frequency: "both",
    },
  },
  triggers: {
    expiredCoi: true,
    missingW9: true,
    upcomingExpiry: true,
  },
  companyName: "Acme Logistics Inc.",
  requireSignedW9: true,
  minCoiCoverage: 1000000,
  noticeLeadDays: 30,
  autoHoldEnforcement: true,
  inboundEmailAlias: "intake@compliance.acmelogistics.com",
  defaultApSignoffName: "Acme AP Compliance Division",
};

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  onSave: (updatedSettings: AppSettings) => Promise<void>;
  notify: (
    title: string,
    message: string,
    type?: "success" | "warning" | "error" | "info",
    badge?: string,
    autoDismissMs?: number,
    actionLabel?: string,
    onAction?: () => void,
    vendorId?: string
  ) => void;
  isDarkMode: boolean;
  setIsDarkMode?: (dark: boolean, e?: React.MouseEvent | { clientX?: number; clientY?: number }) => void;
  onOpenSupport?: (currentView: string) => void;
  isSupportOpen?: boolean;
}

export function SettingsModal({
  isOpen,
  onClose,
  appSettings,
  setAppSettings,
  onSave,
  notify,
  isDarkMode,
  setIsDarkMode,
  onOpenSupport,
  isSupportOpen = false,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<"alerts" | "rules" | "inbound" | "plans">("alerts");
  const tabContentRef = useRef<HTMLDivElement>(null);
  const [aliasCopied, setAliasCopied] = useState(false);
  const [payloadCopied, setPayloadCopied] = useState(false);
  const [curlCopied, setCurlCopied] = useState(false);
  const [expandedChannel, setExpandedChannel] = useState<"slack" | "teams" | "email" | null>(null);
  const [disconnectConfirmApp, setDisconnectConfirmApp] = useState<"teams" | "slack" | null>(null);
  const [disconnectInputText, setDisconnectInputText] = useState("");
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [showRawPayload, setShowRawPayload] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<ActionButtonStatus>("idle");
  const [channelTestStatus, setChannelTestStatus] = useState<
    Record<"slack" | "teams" | "email", ActionButtonStatus>
  >({
    slack: "idle",
    teams: "idle",
    email: "idle",
  });
  const [selectedThemeMode, setSelectedThemeMode] = useState<"system" | "light" | "dark" | null>(null);
  const activeThemeMode: "system" | "light" | "dark" = selectedThemeMode ?? (isDarkMode ? "dark" : "light");

  const [draftSettings, setDraftSettings] = useState<AppSettings>(appSettings);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [wasOpen, setWasOpen] = useState(isOpen);

  // Custom Underwriting & Notice Rules state
  const [isCustomCoverage, setIsCustomCoverage] = useState<boolean>(() => {
    return ![1000000, 2000000, 5000000].includes(appSettings.minCoiCoverage || 1000000);
  });
  const [customCoverageInput, setCustomCoverageInput] = useState<string>(() => {
    return String(appSettings.minCoiCoverage || 1000000);
  });
  const [isCustomNotice, setIsCustomNotice] = useState<boolean>(() => {
    return ![30, 60, 90].includes(appSettings.noticeLeadDays || 30);
  });
  const [customNoticeInput, setCustomNoticeInput] = useState<string>(() => {
    return String(appSettings.noticeLeadDays || 30);
  });

  const syncCustomInputs = useCallback((settings: AppSettings) => {
    const cov = settings.minCoiCoverage || 1000000;
    const days = settings.noticeLeadDays || 30;
    setIsCustomCoverage(![1000000, 2000000, 5000000].includes(cov));
    setCustomCoverageInput(String(cov));
    setIsCustomNotice(![30, 60, 90].includes(days));
    setCustomNoticeInput(String(days));
  }, []);

  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setDraftSettings(appSettings);
      setShowUnsavedConfirm(false);
      syncCustomInputs(appSettings);
    }
  }

  const isDirty = useMemo(
    () => JSON.stringify(draftSettings) !== JSON.stringify(appSettings),
    [draftSettings, appSettings]
  );

  const isTriggersModified = useMemo(
    () =>
      draftSettings.triggers.expiredCoi !== DEFAULT_APP_SETTINGS.triggers.expiredCoi ||
      draftSettings.triggers.missingW9 !== DEFAULT_APP_SETTINGS.triggers.missingW9 ||
      draftSettings.triggers.upcomingExpiry !== DEFAULT_APP_SETTINGS.triggers.upcomingExpiry,
    [draftSettings.triggers]
  );

  const isRulesModified = useMemo(
    () =>
      draftSettings.minCoiCoverage !== DEFAULT_APP_SETTINGS.minCoiCoverage ||
      draftSettings.noticeLeadDays !== DEFAULT_APP_SETTINGS.noticeLeadDays ||
      draftSettings.autoHoldEnforcement !== DEFAULT_APP_SETTINGS.autoHoldEnforcement ||
      draftSettings.requireSignedW9 !== DEFAULT_APP_SETTINGS.requireSignedW9 ||
      (draftSettings.defaultApSignoffName || "") !== (DEFAULT_APP_SETTINGS.defaultApSignoffName || ""),
    [draftSettings]
  );

  const attemptClose = useCallback(() => {
    if (isDirty) {
      setShowUnsavedConfirm(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  const handleDiscardChanges = useCallback(() => {
    setDraftSettings(appSettings);
    syncCustomInputs(appSettings);
  }, [appSettings, syncCustomInputs]);

  const handleConfirmDiscardAndClose = useCallback(() => {
    setDraftSettings(appSettings);
    syncCustomInputs(appSettings);
    setShowUnsavedConfirm(false);
    onClose();
  }, [appSettings, syncCustomInputs, onClose]);

  const handleResetTriggersToDefault = useCallback(() => {
    setDraftSettings((prev) => ({
      ...prev,
      triggers: { ...DEFAULT_APP_SETTINGS.triggers },
    }));
  }, []);

  const handleResetRulesToDefault = useCallback(() => {
    setDraftSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        minCoiCoverage: DEFAULT_APP_SETTINGS.minCoiCoverage,
        noticeLeadDays: DEFAULT_APP_SETTINGS.noticeLeadDays,
        autoHoldEnforcement: DEFAULT_APP_SETTINGS.autoHoldEnforcement,
        requireSignedW9: DEFAULT_APP_SETTINGS.requireSignedW9,
        defaultApSignoffName: DEFAULT_APP_SETTINGS.defaultApSignoffName,
      };
      syncCustomInputs(next);
      return next;
    });
  }, [syncCustomInputs]);

  // Advanced Alert Channels state
  const [previewPlatform, setPreviewPlatform] = useState<"slack" | "teams" | "email">("slack");
  const [previewTrigger, setPreviewTrigger] = useState<"expired_coi" | "missing_w9" | "upcoming_expiry">("expired_coi");
  const [testingChannel, setTestingChannel] = useState<"slack" | "teams" | "email" | null>(null);
  const [channelLatency, setChannelLatency] = useState<Record<string, number | null>>({
    slack: 118,
    teams: 142,
    email: 94,
  });
  const [channelHealth, setChannelHealth] = useState<
    Record<string, { code: number; text: string; latency: number; isSuccess: boolean }>
  >({
    slack: { code: 200, text: "OK", latency: 118, isSuccess: true },
    teams: { code: 200, text: "OK", latency: 142, isSuccess: true },
    email: { code: 200, text: "Verified", latency: 94, isSuccess: true },
  });
  const [deliveryLogs, setDeliveryLogs] = useState<DeliveryLogItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("acme_alert_delivery_logs");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {}
    }
    return DEFAULT_DELIVERY_LOGS;
  });
  const [selectedInspectLog, setSelectedInspectLog] = useState<DeliveryLogItem | null>(null);

  // Close SettingsModal & child dialogs in strict top-to-bottom order on Escape
  useEscapeLayer(isOpen && !isSupportOpen, attemptClose, 50);
  useEscapeLayer(
    isOpen && !isSupportOpen && Boolean(selectedInspectLog),
    () => setSelectedInspectLog(null),
    60
  );
  useEscapeLayer(
    isOpen && !isSupportOpen && Boolean(disconnectConfirmApp),
    () => {
      setDisconnectConfirmApp(null);
      setDisconnectInputText("");
      setDisconnectError(null);
    },
    60
  );
  useEscapeLayer(
    isOpen && !isSupportOpen && showUnsavedConfirm,
    () => setShowUnsavedConfirm(false),
    70
  );

  const { x: swipeX, swipeTouchHandlers } = useSwipeRightToClose({
    onClose: attemptClose,
    isOpen,
    maxBreakpointPx: 1024,
    disabled:
      !isOpen ||
      isSupportOpen ||
      showUnsavedConfirm ||
      Boolean(disconnectConfirmApp) ||
      Boolean(selectedInspectLog),
  });

  // Always start from the top of the tab content when switching tabs
  useEffect(() => {
    if (!isOpen) return;
    if (tabContentRef.current) {
      tabContentRef.current.scrollTop = 0;
    }
  }, [activeTab, isOpen]);

  // Safe accessor for channels
  const channels = draftSettings.channels || {
    slack: {
      enabled: true,
      webhookUrl: draftSettings.slackWebhookUrl || "https://hooks.slack.com/services/T00/B00/XXXX",
      channelTarget: "#ap-compliance (Shared AP & Procurement Team)",
    },
    teams: {
      enabled: Boolean(
        draftSettings.teamsWebhookUrl &&
          draftSettings.teamsWebhookUrl.length > 0 &&
          draftSettings.teamsWebhookUrl !== "https://acme.webhook.office.com/webhookb2/XXXX"
      ),
      webhookUrl: draftSettings.teamsWebhookUrl || "https://acme.webhook.office.com/webhookb2/XXXX",
      channelTarget: "Finance / AP Teams channel via Power Automate",
    },
    email: {
      enabled: true,
      recipients: draftSettings.alertEmail || "ap-alerts@acmelogistics.com, controller@acmelogistics.com",
      mode: "multi",
      frequency: "both",
    },
  };

  const activeChannelsCount = [
    channels.slack.enabled,
    channels.teams.enabled,
    channels.email.enabled,
  ].filter(Boolean).length;

  const updateChannel = (
    channel: "slack" | "teams" | "email",
    updates: Partial<ChannelSettings>
  ) => {
    setDraftSettings((prev) => {
      const currentChannels = prev.channels || channels;
      const updated = {
        ...currentChannels,
        [channel]: {
          ...currentChannels[channel],
          ...updates,
        },
      };

      // Also keep backward-compatible top-level keys in sync
      const legacyUpdates: Partial<AppSettings> = {};
      if (channel === "slack" && updates.webhookUrl !== undefined) {
        legacyUpdates.slackWebhookUrl = updates.webhookUrl;
      }
      if (channel === "teams" && updates.webhookUrl !== undefined) {
        legacyUpdates.teamsWebhookUrl = updates.webhookUrl;
      }
      if (channel === "email" && updates.recipients !== undefined) {
        legacyUpdates.alertEmail = updates.recipients;
      }

      return {
        ...prev,
        ...legacyUpdates,
        channels: updated,
      };
    });
  };

  const handleExecuteDisconnect = () => {
    if (!disconnectConfirmApp) return;
    const targetApp = disconnectConfirmApp;
    const appDisplayName = targetApp === "teams" ? "Microsoft Teams" : "Slack";
    const requiredPhrase = targetApp === "teams" ? "confirm disconnect teams" : "confirm disconnect slack";
    const normalized = disconnectInputText.trim().toLowerCase();

    const isMatch =
      normalized === requiredPhrase ||
      normalized === `confirm disconnecting ${targetApp}` ||
      normalized === `confirm disconnecting ${appDisplayName.toLowerCase()}` ||
      normalized === `confirm disconnect ${appDisplayName.toLowerCase()}` ||
      normalized === `disconnect ${targetApp}` ||
      normalized === `disconnect ${appDisplayName.toLowerCase()}` ||
      normalized === "confirm disconnect";

    if (!isMatch) {
      setDisconnectError(`Please type "${requiredPhrase}" to proceed with disconnection.`);
      return;
    }

    // 1. Disable channel in settings
    updateChannel(targetApp, { enabled: false });

    // 2. Collapse drawer if open so webhooks and parameters are hidden
    if (expandedChannel === targetApp) {
      setExpandedChannel(null);
    }

    // 3. Reset confirmation modal state
    setDisconnectConfirmApp(null);
    setDisconnectInputText("");
    setDisconnectError(null);

    // 4. Notify user
    notify(
      `${appDisplayName} Disconnected`,
      `Outbound notifications are now disabled. The button has been reset to "Connect".`,
      "info"
    );
  };

  const toggleTrigger = (triggerKey: keyof AppSettings["triggers"]) => {
    setDraftSettings((prev) => ({
      ...prev,
      triggers: {
        ...prev.triggers,
        [triggerKey]: !prev.triggers[triggerKey],
      },
    }));
  };

  const handleThemeChange = (mode: "system" | "light" | "dark", e?: React.MouseEvent) => {
    setSelectedThemeMode(mode);
    if (setIsDarkMode) {
      if (mode === "dark") {
        setIsDarkMode(true, e);
      } else if (mode === "light") {
        setIsDarkMode(false, e);
      } else {
        // System preference
        const prefersDark =
          typeof window !== "undefined" &&
          window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: dark)").matches;
        setIsDarkMode(prefersDark, e);
      }
    }
  };

  // Real Webhook Test Dispatch with HTTP post or high-fidelity simulation
  const handleTestDispatch = async (
    channel: "slack" | "teams" | "email",
    trigger: "expired_coi" | "missing_w9" | "upcoming_expiry" = previewTrigger
  ) => {
    setTestingChannel(channel);
    setChannelTestStatus((prev) => ({ ...prev, [channel]: "loading" }));

    const targetDesc =
      channel === "slack"
        ? channels.slack.channelTarget || "#ap-compliance"
        : channel === "teams"
        ? channels.teams.channelTarget || "Finance / AP Teams Channel"
        : channels.email.recipients || "ap-alerts@acmelogistics.com";

    const webhookUrl =
      channel === "slack"
        ? channels.slack.webhookUrl
        : channel === "teams"
        ? channels.teams.webhookUrl
        : undefined;

    const vendorName =
      trigger === "expired_coi"
        ? "Apex Freight Systems LLC"
        : trigger === "missing_w9"
        ? "Beacon Security Systems"
        : "Titan Facility Solutions";

    try {
      const res = await fetch("/api/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          webhookUrl,
          channelTarget: targetDesc,
          recipients: channels.email.recipients,
          triggerType: trigger,
          vendorName,
        }),
      });

      const data = await res.json();
      const latency = data.latencyMs || Math.floor(Math.random() * 45) + 90;
      const isOk = Boolean(data.success && data.statusCode >= 200 && data.statusCode < 300);
      const statusCode = data.statusCode || (isOk ? 200 : 500);
      const statusText = data.statusText || (isOk ? "OK" : "Error");
      const channelLabel = channel === "slack" ? "Slack" : channel === "teams" ? "Teams" : "Email";

      setChannelLatency((prev) => ({ ...prev, [channel]: latency }));
      setChannelHealth((prev) => ({
        ...prev,
        [channel]: {
          code: statusCode,
          text: statusText,
          latency,
          isSuccess: isOk,
        },
      }));

      const now = new Date();
      const timeStr = `Today at ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

      const newLogItem: DeliveryLogItem = {
        id: `log-${Date.now()}`,
        timestamp: timeStr,
        channel,
        triggerType: trigger,
        vendorName,
        target: targetDesc,
        statusCode,
        statusText,
        latencyMs: latency,
        requestHeaders: data.requestHeaders || {
          "Content-Type": "application/json",
          "User-Agent": "Acme-Compliance-Bot/2.4 (Enterprise)",
          "X-Acme-Tenant-ID": "acme-logistics-us-east-1",
          "X-Compliance-Event": trigger,
        },
        payload: data.payload,
        responseBody: data.responseBody || { ok: isOk, channel: targetDesc, statusCode },
      };

      setDeliveryLogs((prev) => {
        const updated = [newLogItem, ...prev].slice(0, 15);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("acme_alert_delivery_logs", JSON.stringify(updated));
          } catch {}
        }
        return updated;
      });

      if (isOk) {
        setChannelTestStatus((prev) => ({ ...prev, [channel]: "success" }));
        notify(
          `${channelLabel} Dispatch Delivered`,
          `HTTP ${statusCode} ${statusText} (${latency}ms) delivered to ${targetDesc}. Recorded in delivery log.`,
          "success",
          channel.toUpperCase(),
          4500
        );
      } else {
        setChannelTestStatus((prev) => ({ ...prev, [channel]: "error" }));
        const failureReason =
          typeof data.error === "string" && data.error.trim()
            ? data.error.trim()
            : `Endpoint returned HTTP ${statusCode} ${statusText}.`;
        notify(
          `${channelLabel} Dispatch Failed`,
          `HTTP ${statusCode} ${statusText} (${latency}ms) — ${failureReason}`,
          "error",
          channel.toUpperCase(),
          6000
        );
      }
    } catch (err: any) {
      setChannelTestStatus((prev) => ({ ...prev, [channel]: "error" }));
      notify("Dispatch Ping Error", `Unable to deliver test payload: ${err.message}`, "error");
    } finally {
      setTestingChannel(null);
      window.setTimeout(() => {
        setChannelTestStatus((prev) =>
          prev[channel] === "loading" ? prev : { ...prev, [channel]: "idle" }
        );
      }, 1600);
    }
  };

  const handleClearLogs = () => {
    setDeliveryLogs([]);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("acme_alert_delivery_logs");
      } catch {}
    }
    notify("Delivery History Cleared", "Recent webhook dispatch logs removed.", "info");
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus("loading");
    try {
      setAppSettings(draftSettings);
      await onSave(draftSettings);
      setSaveStatus("success");
      notify(
        "System Configuration Saved",
        `Saved: ${activeChannelsCount} alert channel(s) active, $${((draftSettings.minCoiCoverage || 1000000) / 1000000).toFixed(0)}M GL threshold, ${draftSettings.noticeLeadDays || 30}-day notice window.`,
        "success",
        "SETTINGS"
      );
      await new Promise((r) => window.setTimeout(r, 420));
      setSaveStatus("idle");
    } catch {
      setSaveStatus("error");
      notify("Failed to save settings", "Please try again.", "error");
      window.setTimeout(() => setSaveStatus("idle"), 1500);
    } finally {
      setIsSaving(false);
    }
  };

  const saveShortcutRef = useRef<{
    canSave: boolean;
    save: () => void;
  }>({ canSave: false, save: () => {} });

  useEffect(() => {
    saveShortcutRef.current = {
      canSave: isDirty && !isSaving && saveStatus === "idle",
      save: () => {
        void handleSave();
      },
    };
  });

  useEffect(() => {
    if (
      !isOpen ||
      isSupportOpen ||
      showUnsavedConfirm ||
      Boolean(disconnectConfirmApp) ||
      Boolean(selectedInspectLog)
    ) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === "Enter") {
        e.preventDefault();
        if (saveShortcutRef.current.canSave) {
          saveShortcutRef.current.save();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSupportOpen, showUnsavedConfirm, disconnectConfirmApp, selectedInspectLog]);

  // Helper to generate live JSON payload based on selected platform & trigger
  const getDynamicJsonPayload = () => {
    const vendor =
      previewTrigger === "expired_coi"
        ? "Apex Freight Systems LLC"
        : previewTrigger === "missing_w9"
        ? "Beacon Security Systems"
        : "Titan Facility Solutions";

    if (previewPlatform === "slack") {
      return JSON.stringify(
        {
          channel: channels.slack.channelTarget || "#ap-compliance",
          username: "Acme Compliance Bot",
          icon_emoji: ":shield:",
          blocks: [
            {
              type: "header",
              text: {
                type: "plain_text",
                text:
                  previewTrigger === "expired_coi"
                    ? "⚠️ ACME AP COMPLIANCE VIOLATION INTERCEPTED"
                    : previewTrigger === "missing_w9"
                    ? "📋 ACTION REQUIRED: MISSING FORM W-9"
                    : "⏳ 30-DAY ADVANCE NOTICE: COI EXPIRING",
                emoji: true,
              },
            },
            {
              type: "section",
              fields: [
                { type: "mrkdwn", text: `*Vendor Entity:*\n${vendor}` },
                {
                  type: "mrkdwn",
                  text:
                    previewTrigger === "expired_coi"
                      ? "*Deficiency:*\nGeneral Liability Policy Lapsed"
                      : previewTrigger === "missing_w9"
                      ? "*Deficiency:*\nMissing IRS Form W-9 (TIN)"
                      : "*Notice Window:*\nExpires in 28 Days (Nov 14)",
                },
                { type: "mrkdwn", text: "*Policy Requirement:*\n$1,000,000 GL Coverage Required" },
                {
                  type: "mrkdwn",
                  text:
                    previewTrigger === "expired_coi"
                      ? "*AP Status:*\n🔴 PAYMENT FREEZE APPLIED"
                      : previewTrigger === "missing_w9"
                      ? "*AP Status:*\n🟡 1099 WITHHOLDING HOLD"
                      : "*AP Status:*\n🟢 ACTIVE (Notice Queued)",
                },
              ],
            },
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  text: { type: "plain_text", text: "Inspect in Audit Ledger" },
                  style: "primary",
                },
                {
                  type: "button",
                  text: { type: "plain_text", text: "Request Renewal Document" },
                },
              ],
            },
          ],
        },
        null,
        2
      );
    } else if (previewPlatform === "teams") {
      return JSON.stringify(
        {
          type: "message",
          attachments: [
            {
              contentType: "application/vnd.microsoft.card.adaptive",
              content: {
                $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
                type: "AdaptiveCard",
                version: "1.5",
                body: [
                  {
                    type: "TextBlock",
                    text:
                      previewTrigger === "expired_coi"
                        ? "⚠️ AP COMPLIANCE HOLD: POLICY DEFICIENCY"
                        : previewTrigger === "missing_w9"
                        ? "📋 ACTION REQUIRED: MISSING TAX ID / W-9"
                        : "⏳ ADVANCE NOTICE: POLICY EXPIRATION",
                    weight: "Bolder",
                    size: "Medium",
                    color: previewTrigger === "expired_coi" ? "Attention" : "Warning",
                  },
                  {
                    type: "FactSet",
                    facts: [
                      { title: "Vendor:", value: vendor },
                      {
                        title: "Trigger:",
                        value:
                          previewTrigger === "expired_coi"
                            ? "COI Policy Lapsed (Sep 30, 2026)"
                            : previewTrigger === "missing_w9"
                            ? "IRS Form W-9 Missing Signature / TIN"
                            : "COI Expiring in 28 Days",
                      },
                      { title: "GL Requirement:", value: "$1,000,000 Minimum" },
                      {
                        title: "AP Enforcement:",
                        value:
                          previewTrigger === "expired_coi"
                            ? "Automatic Invoice Freeze Active"
                            : "Standard Notice Queued",
                      },
                    ],
                  },
                ],
                actions: [
                  {
                    type: "Action.OpenUrl",
                    title: "Open Compliance Ledger",
                    url: "https://compliance.acmelogistics.com/ledger",
                  },
                ],
              },
            },
          ],
        },
        null,
        2
      );
    } else {
      return JSON.stringify(
        {
          to: channels.email.recipients || "ap-alerts@acmelogistics.com",
          from: "Acme Compliance Controller <compliance-alerts@acmelogistics.com>",
          subject: `[ACTION REQUIRED] Compliance Alert: ${vendor}`,
          template: "compliance_violation_notice_v1",
          data: {
            vendorName: vendor,
            trigger: previewTrigger,
            coverageRequired: "$1,000,000 GL",
            paymentHoldEnforced: previewTrigger === "expired_coi",
            effectiveDate: "2026-10-15",
          },
        },
        null,
        2
      );
    }
  };

  const sampleJsonPayload = getDynamicJsonPayload();

  const isDisconnectInputValid = Boolean(
    disconnectConfirmApp &&
      (() => {
        const requiredPhrase =
          disconnectConfirmApp === "teams" ? "confirm disconnect teams" : "confirm disconnect slack";
        const targetApp = disconnectConfirmApp;
        const appName = targetApp === "teams" ? "Microsoft Teams" : "Slack";
        const norm = disconnectInputText.trim().toLowerCase();
        return (
          norm === requiredPhrase ||
          norm === `confirm disconnecting ${targetApp}` ||
          norm === `confirm disconnecting ${appName.toLowerCase()}` ||
          norm === `confirm disconnect ${appName.toLowerCase()}` ||
          norm === `disconnect ${targetApp}` ||
          norm === `disconnect ${appName.toLowerCase()}` ||
          norm === "confirm disconnect"
        );
      })()
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="settings-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={attemptClose}
          className="fixed inset-0 bg-slate-900/40 dark:bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-0 lg:p-4 cursor-default"
        >
          <motion.div
            style={{ x: swipeX }}
            {...swipeTouchHandlers}
            className="w-full h-full lg:w-[95vw] lg:max-w-[1580px] lg:h-[90vh] lg:max-h-[94vh] flex items-center justify-center"
          >
            <motion.div
              key="settings-modal-card"
              initial={{ opacity: 0, scale: 0.98, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 10 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="w-full h-full rounded-none lg:rounded-2xl border-0 lg:border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#17181f] text-slate-900 dark:text-zinc-100 shadow-none lg:shadow-2xl shadow-slate-900/10 dark:shadow-black/60 flex flex-col lg:flex-row overflow-hidden cursor-default font-sans antialiased transition-all duration-200 ease-in-out"
            >
          {/* ========================================================= */}
          {/* DESKTOP DYNAMIC SIDEBAR (scales 20% to 26%, collapses on tablet and mobile < 1024px) */}
          {/* ========================================================= */}
          <aside className="hidden lg:flex lg:w-[24%] lg:min-w-[260px] lg:max-w-[340px] xl:w-[22%] xl:max-w-[360px] shrink-0 flex-col justify-between border-r border-slate-200/80 dark:border-zinc-800/80 bg-slate-50/90 dark:bg-[#131419] p-4 lg:p-6 select-none transition-all duration-200 ease-in-out">
            {/* Top Navigation */}
            <div>
              <div className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-zinc-400 uppercase mb-4 px-3 truncate transition-colors duration-200">
                SYSTEM SETTINGS
              </div>

              <nav className="space-y-1.5">
                {/* 1. Alert Channels */}
                <button
                  type="button"
                  onClick={() => setActiveTab("alerts")}
                  className={cn(
                    "w-full flex items-center justify-between px-3.5 py-2.5 rounded-full text-xs font-medium transition-all duration-200 ease-in-out cursor-pointer",
                    activeTab === "alerts"
                      ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-xs font-semibold"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200/60 dark:hover:bg-zinc-800/70"
                  )}
                >
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <Bell className="w-4 h-4 shrink-0" />
                    <span className="truncate">Alert Channels</span>
                  </div>
                  <span
                    className={cn(
                      "w-5 h-5 rounded-full text-[10px] font-mono flex items-center justify-center font-bold shrink-0 ml-1.5 transition-colors duration-200",
                      activeTab === "alerts"
                        ? "bg-white/20 text-white dark:bg-zinc-900/15 dark:text-zinc-950"
                        : "bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200"
                    )}
                  >
                    {activeChannelsCount}
                  </span>
                </button>

                {/* 2. Compliance Rules */}
                <button
                  type="button"
                  onClick={() => setActiveTab("rules")}
                  className={cn(
                    "w-full flex items-center justify-between px-3.5 py-2.5 rounded-full text-xs font-medium transition-all duration-200 ease-in-out cursor-pointer",
                    activeTab === "rules"
                      ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-xs font-semibold"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200/60 dark:hover:bg-zinc-800/70"
                  )}
                >
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <Scale className="w-4 h-4 shrink-0" />
                    <span className="truncate">Compliance Rules</span>
                  </div>
                </button>

                {/* 3. Inbound Mail Routing */}
                <button
                  type="button"
                  onClick={() => setActiveTab("inbound")}
                  className={cn(
                    "w-full flex items-center justify-between px-3.5 py-2.5 rounded-full text-xs font-medium transition-all duration-200 ease-in-out cursor-pointer",
                    activeTab === "inbound"
                      ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-xs font-semibold"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200/60 dark:hover:bg-zinc-800/70"
                  )}
                >
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <Mail className="w-4 h-4 shrink-0" />
                    <span className="truncate">Inbound Mail Routing</span>
                  </div>
                </button>

                {/* 4. Plans & Tiers */}
                <button
                  type="button"
                  onClick={() => setActiveTab("plans")}
                  className={cn(
                    "w-full flex items-center justify-between px-3.5 py-2.5 rounded-full text-xs font-medium transition-all duration-200 ease-in-out cursor-pointer",
                    activeTab === "plans"
                      ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-xs font-semibold"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200/60 dark:hover:bg-zinc-800/70"
                  )}
                >
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <Layers className="w-4 h-4 shrink-0" />
                    <span className="truncate">Plans & Tiers</span>
                  </div>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[9px] font-mono font-semibold uppercase tracking-wide shrink-0 ml-1.5 transition-colors duration-200",
                      activeTab === "plans"
                        ? "bg-white/20 text-white dark:bg-zinc-900/15 dark:text-zinc-950"
                        : "bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"
                    )}
                  >
                    Mock
                  </span>
                </button>
              </nav>
            </div>

            {/* Bottom Controls of Sidebar: Support, Install App, Security Badge & Theme Switcher */}
            <div className="space-y-3 pt-5 border-t border-slate-200/80 dark:border-zinc-800/80 transition-colors duration-200">
              <div className="space-y-1.5">
                <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Workspace
                </div>
                <PWAInstallButton variant="settings-sidebar" />
                {onOpenSupport && (
                  <button
                    type="button"
                    onClick={() => {
                      const tabLabel =
                        activeTab === "alerts"
                          ? "Alert Channels"
                          : activeTab === "rules"
                          ? "Compliance Rules"
                          : activeTab === "plans"
                          ? "Plans & Tiers"
                          : "Inbound Mail Routing";
                      onOpenSupport(`Settings / ${tabLabel}`);
                    }}
                    className="w-full flex items-center justify-between gap-2.5 px-4 py-2 rounded-2xl bg-white dark:bg-[#1f2029] border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-100 dark:hover:bg-[#2b2d38] text-left transition-all duration-150 cursor-pointer shadow-2xs group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-tight">
                        Submit bug
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        Report an issue
                      </div>
                    </div>
                    <Bug className="w-4 h-4 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-200 transition-colors shrink-0" />
                  </button>
                )}
              </div>

              {/* Admin Access Badge */}
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-[#1f2029] border border-slate-200 dark:border-zinc-800 text-[11px] text-slate-600 dark:text-zinc-300 font-medium shadow-2xs transition-all duration-200">
                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0" />
                <span className="truncate">Admin Access: Finance Controller</span>
              </div>

              {/* Theme Switcher Segmented Control */}
              <div className="flex items-center justify-between bg-slate-200/70 dark:bg-[#111216] border border-slate-200 dark:border-zinc-800 rounded-full p-1 text-[11px] text-slate-500 dark:text-zinc-400 transition-colors duration-200">
                <button
                  type="button"
                  onClick={(e) => handleThemeChange("system", e)}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-full transition-all duration-200 ease-in-out cursor-pointer font-medium",
                    activeThemeMode === "system"
                      ? "bg-white dark:bg-zinc-100 text-slate-900 dark:text-zinc-950 shadow-xs font-semibold"
                      : "hover:text-slate-900 dark:hover:text-zinc-200 text-slate-600 dark:text-zinc-400"
                  )}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>System</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleThemeChange("light", e)}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-full transition-all duration-200 ease-in-out cursor-pointer font-medium",
                    activeThemeMode === "light"
                      ? "bg-white dark:bg-zinc-100 text-slate-900 dark:text-zinc-950 shadow-xs font-semibold"
                      : "hover:text-slate-900 dark:hover:text-zinc-200 text-slate-600 dark:text-zinc-400"
                  )}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleThemeChange("dark", e)}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-full transition-all duration-200 ease-in-out cursor-pointer font-medium",
                    activeThemeMode === "dark"
                      ? "bg-white dark:bg-zinc-100 text-slate-900 dark:text-zinc-950 shadow-xs font-semibold"
                      : "hover:text-slate-900 dark:hover:text-zinc-200 text-slate-600 dark:text-zinc-400"
                  )}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </div>
          </aside>

          {/* ========================================================= */}
          {/* COMPACT MOBILE & TABLET HEADER & TABS (< 1024px) */}
          {/* ========================================================= */}
          <div className="lg:hidden sticky top-0 z-30 border-b border-slate-200 dark:border-zinc-800/80 bg-white/95 dark:bg-[#131419]/95 backdrop-blur-md pt-3 pb-3 px-4 shrink-0 transition-colors duration-200 ease-in-out">
            {/* Category Kicker */}
            <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 dark:text-zinc-500 font-semibold mb-1 transition-colors duration-200">
              SYSTEM SETTINGS
            </div>

            {/* Top Bar with Back Button & Status - NO X BUTTON */}
            <div className="flex items-center justify-between gap-3 mb-2.5">
              <button
                type="button"
                onClick={attemptClose}
                className="inline-flex items-center gap-2 -ml-1.5 px-2.5 py-1 rounded-full text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-all duration-200 ease-in-out cursor-pointer group"
              >
                <ArrowLeft className="w-5 h-5 text-slate-700 dark:text-zinc-200 group-hover:text-black dark:group-hover:text-white transition-colors duration-200" />
                <span className="text-base sm:text-lg font-bold tracking-tight">Settings</span>
              </button>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium shrink-0 transition-colors duration-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>{activeChannelsCount} of 3 active</span>
              </div>
            </div>

            {/* Admin User Chip */}
            <div className="flex items-center gap-2 mb-3">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 text-[11px] font-medium transition-colors duration-200">
                <User className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 transition-colors duration-200" />
                <span>Admin: Finance Controller</span>
              </div>
            </div>

            {/* Elevated 4-Column Pill Segmented Tabs (Zero clipping or scroll arrows on mobile) */}
            <div
              role="tablist"
              aria-label="Settings sections"
              className="grid grid-cols-4 gap-1 p-1 rounded-full bg-slate-100/90 dark:bg-[#111216] border border-slate-200/80 dark:border-zinc-800/80 w-full transition-colors duration-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "alerts"}
                onClick={() => setActiveTab("alerts")}
                className={cn(
                  "flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-in-out cursor-pointer min-w-0",
                  activeTab === "alerts"
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <span className="truncate">Channels</span>
                <span
                  className={cn(
                    "hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none transition-colors duration-200 shrink-0",
                    activeTab === "alerts"
                      ? "bg-white/20 text-white dark:bg-zinc-900/15 dark:text-zinc-950"
                      : "bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"
                  )}
                >
                  {activeChannelsCount}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "rules"}
                onClick={() => setActiveTab("rules")}
                className={cn(
                  "flex items-center justify-center px-1.5 sm:px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-in-out cursor-pointer min-w-0",
                  activeTab === "rules"
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <span className="truncate">Rules</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "inbound"}
                onClick={() => setActiveTab("inbound")}
                className={cn(
                  "flex items-center justify-center px-1.5 sm:px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-in-out cursor-pointer min-w-0",
                  activeTab === "inbound"
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <span className="truncate">Inbound</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "plans"}
                onClick={() => setActiveTab("plans")}
                className={cn(
                  "flex items-center justify-center px-1.5 sm:px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-in-out cursor-pointer min-w-0",
                  activeTab === "plans"
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <span className="truncate">Plans</span>
              </button>
            </div>
          </div>

          {/* ========================================================= */}
          {/* MAIN CONTENT AREA */}
          {/* ========================================================= */}
          <main className="flex-1 flex flex-col min-w-0 bg-white dark:bg-[#17181f] overflow-hidden transition-colors duration-200 ease-in-out">
            {/* Top Header of Main Area (Desktop >= 1024px) */}
            <div className="hidden lg:flex items-center justify-between p-5 lg:p-6 pb-4 border-b border-slate-200/80 dark:border-zinc-800/80 shrink-0 gap-4 transition-colors duration-200">
              <div className="min-w-0 pr-4">
                <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white transition-colors duration-200">
                  {activeTab === "alerts"
                    ? "Connected Alert Channels"
                    : activeTab === "rules"
                    ? "Compliance Rules & Guardrails"
                    : activeTab === "plans"
                    ? "Plans & Tiers"
                    : "Inbound Mail Routing"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 transition-colors duration-200">
                  {activeTab === "alerts"
                    ? "Manage where automated compliance alerts, hold notices, and audit escalations are sent."
                    : activeTab === "rules"
                    ? "Configure minimum COI coverage thresholds, renewal notice windows, and payment hold triggers."
                    : activeTab === "plans"
                    ? "Preview module entitlements across Taldra deployment modes (mock display — no locks enforced)."
                    : "Forward vendor insurance and tax documents to your dedicated automated intake address."}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {/* Active Channels Pill */}
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0 whitespace-nowrap shadow-2xs transition-colors duration-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="whitespace-nowrap font-medium">{activeChannelsCount} of 3 channels active</span>
                </div>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={attemptClose}
                  title="Close settings [Esc]"
                  className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 dark:border-zinc-800 text-slate-400 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors duration-200 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* TAB CONTENT (Scrollable Area) */}
            <div
              ref={tabContentRef}
              className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto overflow-x-hidden pb-6"
            >
              {/* ========================================================= */}
              {/* TAB 1: ALERT CHANNELS */}
              {/* ========================================================= */}
              {activeTab === "alerts" && (
                <div className="space-y-5">
                  {/* Compact Header Label (< 1024px) */}
                  <div className="lg:hidden space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Connected Alert Channels</h4>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {activeChannelsCount} of 3 active
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Manage where automated compliance alerts, hold notices, and audit escalations are sent.
                    </p>
                  </div>

                  {/* 1. STACKED CONNECTOR ROWS */}
                  <div className="space-y-3">
                    {/* -------------------------------------------------- */}
                    {/* CONNECTOR 1: SLACK WEBHOOK */}
                    {/* -------------------------------------------------- */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 overflow-hidden transition-all hover:border-slate-300 dark:hover:border-zinc-700 shadow-2xs">
                      <div className="p-4 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-3.5 min-w-0">
                          {/* Slack 4-Color Flower / Hashtag Icon */}
                          <div className="w-9 h-9 rounded-lg bg-[#4A154B]/10 dark:bg-[#4A154B]/20 border border-[#4A154B]/30 dark:border-[#4A154B]/50 flex items-center justify-center shrink-0">
                            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
                              <path
                                d="M6 15a2 2 0 0 1-2-2 2 2 0 0 1 2-2h2v2a2 2 0 0 1-2 2zm1 0a2 2 0 0 1 2-2 2 2 0 0 1 2 2v5a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-5z"
                                fill="#E01E5A"
                              />
                              <path
                                d="M9 6a2 2 0 0 1-2-2 2 2 0 0 1 2-2h2v2a2 2 0 0 1-2 2zm0 1a2 2 0 0 1 2 2 2 2 0 0 1-2 2H4a2 2 0 0 1-2-2 2 2 0 0 1 2-2h5z"
                                fill="#36C5F0"
                              />
                              <path
                                d="M18 9a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-2v-2a2 2 0 0 1 2-2zm-1 0a2 2 0 0 1-2 2 2 2 0 0 1-2-2V4a2 2 0 0 1 2-2 2 2 0 0 1 2 2v5z"
                                fill="#2EB67D"
                              />
                              <path
                                d="M15 18a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-2v-2a2 2 0 0 1 2-2zm0-1a2 2 0 0 1-2-2 2 2 0 0 1 2-2h5a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-5z"
                                fill="#ECB22E"
                              />
                            </svg>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">Slack Webhook</span>
                              {channels.slack.enabled ? (
                                channelHealth.slack.isSuccess ? (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Active • {channelHealth.slack.latency}ms ({channelHealth.slack.code} {channelHealth.slack.text})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/60">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                    Error • {channelHealth.slack.latency}ms (HTTP {channelHealth.slack.code} {channelHealth.slack.text})
                                  </span>
                                )
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-300 dark:border-zinc-700">
                                  Disconnected
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              Dispatches interactive Block Kit cards to {channels.slack.channelTarget || "#ap-compliance"}
                            </p>
                          </div>
                        </div>

                        {/* Action Buttons: Ping & Configure / Connect */}
                        <div className="w-full sm:w-auto shrink-0 mt-3 sm:mt-0">
                          {channels.slack.enabled ? (
                            <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center">
                              <ActionButton
                                onClick={() => handleTestDispatch("slack")}
                                status={channelTestStatus.slack}
                                disabled={testingChannel === "slack"}
                                icon={<Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                                label="Ping"
                                loadingLabel="Pinging..."
                                successLabel="Verified"
                                errorLabel="Failed"
                                className="py-2 px-3.5 sm:py-1.5 sm:px-3 rounded-full border border-slate-300 dark:border-zinc-700/80 bg-white dark:bg-zinc-800/70 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold sm:font-medium transition-all shadow-2xs"
                                title="Ping Slack webhook"
                              />
                              <button
                                type="button"
                                onClick={() => setExpandedChannel(expandedChannel === "slack" ? null : "slack")}
                                className="flex items-center justify-center gap-1.5 py-2 px-3.5 sm:py-1.5 rounded-full border border-slate-300 dark:border-zinc-700/80 bg-white dark:bg-zinc-800/70 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold sm:font-medium transition-all cursor-pointer shadow-2xs"
                              >
                                <span>Configure</span>
                                {expandedChannel === "slack" ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                updateChannel("slack", { enabled: true });
                                setExpandedChannel("slack");
                                notify(
                                  "Slack Connected",
                                  "Slack connector enabled. Enter your Incoming Webhook URL below to route alerts.",
                                  "success"
                                );
                              }}
                              className="w-full sm:w-auto py-2 sm:py-1.5 px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 text-xs font-semibold shadow-xs transition-colors cursor-pointer text-center"
                            >
                              Connect
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expandable Configuration Drawer */}
                      <AnimatePresence>
                        {expandedChannel === "slack" && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden border-t border-slate-200 dark:border-zinc-800/80 bg-slate-100/70 dark:bg-[#121318]/70"
                          >
                            <div className="p-4 space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800/60">
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                                  Connected to Slack Workspace
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDisconnectConfirmApp("slack");
                                  setDisconnectInputText("");
                                  setDisconnectError(null);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-900/60 transition-colors cursor-pointer shadow-2xs"
                                title="Disconnect Slack Integration"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                                <span>Disconnect</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                                  Incoming Webhook URL
                                </label>
                                <input
                                  type="url"
                                  value={channels.slack.webhookUrl || ""}
                                  onChange={(e) => updateChannel("slack", { webhookUrl: e.target.value })}
                                  placeholder="https://hooks.slack.com/services/..."
                                  className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 font-mono transition-colors"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                                  Target Slack Channel / Topic
                                </label>
                                <EmojiInput
                                  type="text"
                                  value={channels.slack.channelTarget || ""}
                                  onValueChange={(val) => updateChannel("slack", { channelTarget: val })}
                                  placeholder="#ap-compliance"
                                  className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 transition-colors"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-2">
                              <span className="text-[11px] text-slate-500 dark:text-zinc-500">
                                Dispatches Block Kit rich action cards with payment hold triggers.
                              </span>
                              <ActionButton
                                onClick={() => handleTestDispatch("slack")}
                                status={channelTestStatus.slack}
                                disabled={testingChannel === "slack"}
                                icon={<Send className="w-3 h-3" />}
                                label="Send Test Block Kit Card"
                                loadingLabel="Dispatching..."
                                successLabel="Delivered"
                                errorLabel="Failed"
                                className="px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-medium border border-slate-300 dark:border-zinc-700 transition-colors shadow-2xs"
                              />
                            </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* -------------------------------------------------- */}
                    {/* CONNECTOR 2: MICROSOFT TEAMS CONNECTOR */}
                    {/* -------------------------------------------------- */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 overflow-hidden transition-all hover:border-slate-300 dark:hover:border-zinc-700 shadow-2xs">
                      <div className="p-4 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-3.5 min-w-0">
                          {/* Microsoft Teams Vibrant Blue 'T' Icon */}
                          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm shadow-xs shrink-0">
                            T
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">Microsoft Teams Connector</span>
                              {channels.teams.enabled ? (
                                channelHealth.teams.isSuccess ? (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Active • {channelHealth.teams.latency}ms ({channelHealth.teams.code} {channelHealth.teams.text})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/60">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                    Error • {channelHealth.teams.latency}ms (HTTP {channelHealth.teams.code} {channelHealth.teams.text})
                                  </span>
                                )
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-300 dark:border-zinc-700">
                                  Disconnected
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              Adaptive Cards dispatched to {channels.teams.channelTarget || "Finance / AP Teams channel via Power Automate"}
                            </p>
                          </div>
                        </div>

                        {/* Action: Connect / Configure / Ping */}
                        <div className="w-full sm:w-auto shrink-0 mt-3 sm:mt-0">
                          {channels.teams.enabled ? (
                            <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center">
                              <ActionButton
                                onClick={() => handleTestDispatch("teams")}
                                status={channelTestStatus.teams}
                                disabled={testingChannel === "teams"}
                                icon={<Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                                label="Ping"
                                loadingLabel="Pinging..."
                                successLabel="Verified"
                                errorLabel="Failed"
                                className="py-2 px-3.5 sm:py-1.5 sm:px-3 rounded-full border border-slate-300 dark:border-zinc-700/80 bg-white dark:bg-zinc-800/70 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold sm:font-medium transition-all shadow-2xs"
                                title="Ping Teams webhook"
                              />
                              <button
                                type="button"
                                onClick={() => setExpandedChannel(expandedChannel === "teams" ? null : "teams")}
                                className="flex items-center justify-center gap-1.5 py-2 px-3.5 sm:py-1.5 rounded-full border border-slate-300 dark:border-zinc-700/80 bg-white dark:bg-zinc-800/70 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold sm:font-medium transition-all cursor-pointer shadow-2xs"
                              >
                                <span>Configure</span>
                                {expandedChannel === "teams" ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                updateChannel("teams", { enabled: true });
                                setExpandedChannel("teams");
                                notify(
                                  "Microsoft Teams Connected",
                                  "Teams connector enabled. Enter your Power Automate / Teams Webhook URL below to route alerts.",
                                  "success"
                                );
                              }}
                              className="w-full sm:w-auto py-2 sm:py-1.5 px-5 rounded-full bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 text-xs font-semibold shadow-xs transition-colors cursor-pointer text-center"
                            >
                              Connect
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expandable Configuration Drawer */}
                      <AnimatePresence>
                        {expandedChannel === "teams" && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden border-t border-slate-200 dark:border-zinc-800/80 bg-slate-100/70 dark:bg-[#121318]/70"
                          >
                            <div className="p-4 space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800/60">
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                                  Connected to Microsoft Teams
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDisconnectConfirmApp("teams");
                                  setDisconnectInputText("");
                                  setDisconnectError(null);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-900/60 transition-colors cursor-pointer shadow-2xs"
                                title="Disconnect Microsoft Teams Integration"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                                <span>Disconnect</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                                  Power Automate / Teams Webhook URL
                                </label>
                                <input
                                  type="url"
                                  value={channels.teams.webhookUrl || ""}
                                  onChange={(e) => updateChannel("teams", { webhookUrl: e.target.value })}
                                  placeholder="https://acme.webhook.office.com/..."
                                  className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 font-mono transition-colors"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                                  Channel / Team Target
                                </label>
                                <EmojiInput
                                  type="text"
                                  value={channels.teams.channelTarget || ""}
                                  onValueChange={(val) => updateChannel("teams", { channelTarget: val })}
                                  placeholder="Finance / AP Teams channel via Power Automate"
                                  className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 transition-colors"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-2">
                              <span className="text-[11px] text-slate-500 dark:text-zinc-500">
                                Dispatches Adaptive Cards (JSON v1.5) with instant review buttons.
                              </span>
                              <ActionButton
                                onClick={() => handleTestDispatch("teams")}
                                status={channelTestStatus.teams}
                                disabled={testingChannel === "teams"}
                                icon={<Send className="w-3 h-3" />}
                                label="Send Test Adaptive Card"
                                loadingLabel="Dispatching..."
                                successLabel="Delivered"
                                errorLabel="Failed"
                                className="px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-medium border border-slate-300 dark:border-zinc-700 transition-colors shadow-2xs"
                              />
                            </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* -------------------------------------------------- */}
                    {/* CONNECTOR 3: EMAIL DISTRIBUTION ALERTS */}
                    {/* -------------------------------------------------- */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 overflow-hidden transition-all hover:border-slate-300 dark:hover:border-zinc-700 shadow-2xs">
                      <div className="p-4 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-3.5 min-w-0">
                          {/* Navy Rounded Container with Mail Icon */}
                          <div className="w-9 h-9 rounded-lg bg-sky-100 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-800/50 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                            <Mail className="w-4 h-4" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">Email Distribution Alerts</span>
                              {channels.email.enabled ? (
                                channelHealth.email.isSuccess ? (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Active • {channelHealth.email.latency}ms ({channelHealth.email.code} {channelHealth.email.text})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/60">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                    Error • {channelHealth.email.latency}ms (HTTP {channelHealth.email.code} {channelHealth.email.text})
                                  </span>
                                )
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-300 dark:border-zinc-700">
                                  Disabled
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              Multi-person distribution list active ({channels.email.recipients ? channels.email.recipients.split(",").length : 2} addresses)
                            </p>
                          </div>
                        </div>

                        {/* Action: Ping & Configure */}
                        <div className="w-full sm:w-auto shrink-0 mt-3 sm:mt-0">
                          {channels.email.enabled ? (
                            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2">
                              <ActionButton
                                onClick={() => handleTestDispatch("email")}
                                status={channelTestStatus.email}
                                disabled={testingChannel === "email"}
                                icon={<Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                                label="Ping"
                                loadingLabel="Pinging..."
                                successLabel="Verified"
                                errorLabel="Failed"
                                className="py-2 px-3.5 sm:py-1.5 sm:px-3 rounded-full border border-slate-300 dark:border-zinc-700/80 bg-white dark:bg-zinc-800/70 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold sm:font-medium transition-all shadow-2xs"
                                title="Ping Email service"
                              />
                              <button
                                type="button"
                                onClick={() => setExpandedChannel(expandedChannel === "email" ? null : "email")}
                                className="flex items-center justify-center gap-1.5 py-2 px-3.5 sm:py-1.5 rounded-full border border-slate-300 dark:border-zinc-700/80 bg-white dark:bg-zinc-800/70 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold sm:font-medium transition-all cursor-pointer shadow-2xs"
                              >
                                <span>Configure</span>
                                {expandedChannel === "email" ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                updateChannel("email", { enabled: true });
                                setExpandedChannel("email");
                                notify(
                                  "Email Distribution Enabled",
                                  "Email alerts channel enabled. Add recipients below to start routing compliance notices.",
                                  "success"
                                );
                              }}
                              className="w-full sm:w-auto py-2 sm:py-1.5 px-5 rounded-full bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 text-xs font-semibold shadow-xs transition-colors cursor-pointer text-center"
                            >
                              Connect
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expandable Configuration Drawer */}
                      <AnimatePresence>
                        {expandedChannel === "email" && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden border-t border-slate-200 dark:border-zinc-800/80 bg-slate-100/70 dark:bg-[#121318]/70"
                          >
                            <div className="p-4 space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800/60">
                              <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">Email Routing Mode</span>
                              <div className="flex items-center gap-1 p-0.5 rounded-full bg-slate-200/80 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-xs">
                                <button
                                  type="button"
                                  onClick={() => updateChannel("email", { mode: "single" })}
                                  className={cn(
                                    "px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer flex items-center gap-1",
                                    channels.email.mode === "single"
                                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs font-semibold"
                                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                                  )}
                                >
                                  <User className="w-3 h-3" />
                                  <span>Single Person</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateChannel("email", { mode: "multi" })}
                                  className={cn(
                                    "px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer flex items-center gap-1",
                                    channels.email.mode === "multi"
                                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs font-semibold"
                                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                                  )}
                                >
                                  <Users className="w-3 h-3" />
                                  <span>Multi-Person / Distro</span>
                                </button>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                                Distribution Mailbox / Comma-Separated Addresses
                              </label>
                              <EmojiInput
                                type="text"
                                value={channels.email.recipients || ""}
                                onValueChange={(val) => updateChannel("email", { recipients: val })}
                                placeholder="ap-alerts@acmelogistics.com, controller@acmelogistics.com"
                                className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 font-mono transition-colors"
                              />
                              <p className="text-[11px] text-slate-500 dark:text-zinc-500 mt-1">
                                Corporate IT standard: route to a shared distribution group or mailbox to alert the entire AP desk simultaneously.
                              </p>
                            </div>

                            <div className="flex items-center justify-between pt-2">
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-slate-600 dark:text-zinc-400">Cadence:</span>
                                <div className="flex items-center gap-1 text-[11px]">
                                  {(["realtime", "daily_summary", "both"] as const).map((freq) => (
                                    <button
                                      key={freq}
                                      type="button"
                                      onClick={() => updateChannel("email", { frequency: freq })}
                                      className={cn(
                                        "px-2.5 py-0.5 rounded-full border text-[10.5px] transition-all cursor-pointer font-medium",
                                        channels.email.frequency === freq
                                          ? "bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-slate-900 dark:border-zinc-100 shadow-2xs"
                                          : "bg-white dark:bg-zinc-900/60 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800 hover:text-slate-900 dark:hover:text-zinc-200"
                                      )}
                                    >
                                      {freq === "realtime" ? "Real-time" : freq === "daily_summary" ? "Daily Digest" : "Both"}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <ActionButton
                                onClick={() => handleTestDispatch("email")}
                                status={channelTestStatus.email}
                                disabled={testingChannel === "email"}
                                icon={<Send className="w-3 h-3" />}
                                label="Send Test Email"
                                loadingLabel="Dispatching..."
                                successLabel="Delivered"
                                errorLabel="Failed"
                                className="px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-medium border border-slate-300 dark:border-zinc-700 transition-colors shadow-2xs"
                              />
                            </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* -------------------------------------------------- */}
                  {/* 2. DISPATCH TRIGGERS (APPLIED ACROSS ALL CHANNELS) */}
                  {/* -------------------------------------------------- */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-zinc-400 uppercase">
                        DISPATCH TRIGGERS (APPLIED ACROSS ALL ACTIVE CHANNELS)
                      </div>
                      {isTriggersModified && (
                        <button
                          type="button"
                          onClick={handleResetTriggersToDefault}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-zinc-800/80 hover:bg-slate-200/80 dark:hover:bg-zinc-700/80 border border-slate-200 dark:border-zinc-700/70 transition-colors cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset to Defaults</span>
                        </button>
                      )}
                    </div>

                    {/* Desktop View: 3 Side-by-Side Cards */}
                    <div className="hidden sm:grid grid-cols-3 gap-3">
                      {/* Trigger 1: Expired COI / Lapsed Policy */}
                      <div
                        onClick={() => toggleTrigger("expiredCoi")}
                        className={cn(
                          "rounded-xl border p-3.5 cursor-pointer transition-all select-none",
                          draftSettings.triggers.expiredCoi
                            ? "border-slate-400 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 shadow-xs ring-1 ring-slate-900/5 dark:ring-transparent"
                            : "border-slate-200 dark:border-zinc-800/80 bg-slate-50/80 dark:bg-zinc-900/30 opacity-70 hover:opacity-100"
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className={cn(
                              "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                              draftSettings.triggers.expiredCoi
                                ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-zinc-950"
                                : "border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800"
                            )}
                          >
                            {draftSettings.triggers.expiredCoi && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">Expired COI / Lapsed Policy</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 leading-snug pl-6">
                          Instant hold notice on policy expiration.
                        </p>
                      </div>

                      {/* Trigger 2: Missing / Invalid W-9 */}
                      <div
                        onClick={() => toggleTrigger("missingW9")}
                        className={cn(
                          "rounded-xl border p-3.5 cursor-pointer transition-all select-none",
                          draftSettings.triggers.missingW9
                            ? "border-slate-400 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 shadow-xs ring-1 ring-slate-900/5 dark:ring-transparent"
                            : "border-slate-200 dark:border-zinc-800/80 bg-slate-50/80 dark:bg-zinc-900/30 opacity-70 hover:opacity-100"
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className={cn(
                              "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                              draftSettings.triggers.missingW9
                                ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-zinc-950"
                                : "border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800"
                            )}
                          >
                            {draftSettings.triggers.missingW9 && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">Missing / Invalid W-9</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 leading-snug pl-6">
                          Dispatches alert on missing TIN/EIN or uncertified forms.
                        </p>
                      </div>

                      {/* Trigger 3: 30-Day Expiration Warning */}
                      <div
                        onClick={() => toggleTrigger("upcomingExpiry")}
                        className={cn(
                          "rounded-xl border p-3.5 cursor-pointer transition-all select-none",
                          draftSettings.triggers.upcomingExpiry
                            ? "border-slate-400 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 shadow-xs ring-1 ring-slate-900/5 dark:ring-transparent"
                            : "border-slate-200 dark:border-zinc-800/80 bg-slate-50/80 dark:bg-zinc-900/30 opacity-70 hover:opacity-100"
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className={cn(
                              "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                              draftSettings.triggers.upcomingExpiry
                                ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-zinc-950"
                                : "border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800"
                            )}
                          >
                            {draftSettings.triggers.upcomingExpiry && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">30-Day Expiration Warning</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 leading-snug pl-6">
                          Advance renewal notice for proactive outreach.
                        </p>
                      </div>
                    </div>

                    {/* Mobile View: 2+1 Checkbox Cards matching image_d5452266.png & image_41c48d2b.png */}
                    <div className="sm:hidden grid grid-cols-2 gap-2.5">
                      {/* Trigger 1 */}
                      <button
                        type="button"
                        onClick={() => toggleTrigger("expiredCoi")}
                        className={cn(
                          "flex items-center gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer select-none",
                          draftSettings.triggers.expiredCoi
                            ? "border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 shadow-2xs"
                            : "border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/30 opacity-70"
                        )}
                      >
                        <div
                          className={cn(
                            "w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors",
                            draftSettings.triggers.expiredCoi
                              ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                              : "border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800"
                          )}
                        >
                          {draftSettings.triggers.expiredCoi && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </div>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                          Expired COI / Lapsed Policy
                        </span>
                      </button>

                      {/* Trigger 2 */}
                      <button
                        type="button"
                        onClick={() => toggleTrigger("missingW9")}
                        className={cn(
                          "flex items-center gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer select-none",
                          draftSettings.triggers.missingW9
                            ? "border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 shadow-2xs"
                            : "border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/30 opacity-70"
                        )}
                      >
                        <div
                          className={cn(
                            "w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors",
                            draftSettings.triggers.missingW9
                              ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                              : "border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800"
                          )}
                        >
                          {draftSettings.triggers.missingW9 && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </div>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                          Missing / Invalid W-9
                        </span>
                      </button>

                      {/* Trigger 3 - Full Width */}
                      <button
                        type="button"
                        onClick={() => toggleTrigger("upcomingExpiry")}
                        className={cn(
                          "col-span-2 flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer select-none",
                          draftSettings.triggers.upcomingExpiry
                            ? "border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/90 shadow-2xs"
                            : "border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/30 opacity-70"
                        )}
                      >
                        <div
                          className={cn(
                            "w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors",
                            draftSettings.triggers.upcomingExpiry
                              ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                              : "border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800"
                          )}
                        >
                          {draftSettings.triggers.upcomingExpiry && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </div>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                          30-Day Expiration Warning
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* -------------------------------------------------- */}
                  {/* 3. RECENT DISPATCH DELIVERY LOGS (ENTERPRISE AUDIT TRAIL) */}
                  {/* -------------------------------------------------- */}
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#14151c]/90 overflow-hidden shadow-2xs">
                    {/* Header */}
                    <div className="px-4 py-3 bg-slate-50 dark:bg-zinc-900/70 border-b border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-emerald-500 shrink-0" />
                        <div>
                          <h5 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                            Recent Dispatch Delivery Logs
                          </h5>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            Real-time webhook handshake records and broker delivery receipts
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <ActionButton
                          onClick={() => handleTestDispatch("slack")}
                          status={channelTestStatus.slack}
                          disabled={testingChannel === "slack"}
                          icon={<Send className="w-3 h-3" />}
                          label="Dispatch Test Alert"
                          loadingLabel="Dispatching..."
                          successLabel="Delivered"
                          errorLabel="Failed"
                          className="px-3 py-1.5 rounded-full text-xs font-medium bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90 transition-opacity shadow-2xs"
                        />
                        {deliveryLogs.length > 0 && (
                          <HoldConfirmButton
                            onConfirm={handleClearLogs}
                            holdDurationMs={1200}
                            variant="ring"
                            tone="rose"
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Clear delivery history"
                            aria-label="Clear delivery history"
                          />
                        )}
                      </div>
                    </div>

                    {/* Mobile Log Cards List (matching image_d5452266.png & image_41c48d2b.png) */}
                    <div className="lg:hidden divide-y divide-slate-100 dark:divide-zinc-800/60">
                      {deliveryLogs.length === 0 ? (
                        <div className="py-8 px-4 text-center text-xs text-slate-400 dark:text-zinc-500">
                          No recent dispatch events. Click &ldquo;Dispatch Test Alert&rdquo; or &ldquo;Ping&rdquo; on any channel to test.
                        </div>
                      ) : (
                        deliveryLogs.slice(0, 8).map((log, idx) => (
                          <div
                            key={`mob-log-${log.id}-${idx}`}
                            className="p-3.5 space-y-2 hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            {/* Top Row: Title + Channel Badge + Status + Inspect */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {log.triggerType === "expired_coi"
                                    ? "Expired COI (AP Hold)"
                                    : log.triggerType === "missing_w9"
                                    ? "Missing Form W-9"
                                    : "30-Day Expiry Warning"}
                                </span>
                                <span
                                  className={cn(
                                    "px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize shrink-0",
                                    log.channel === "slack"
                                      ? "bg-rose-100/70 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50"
                                      : log.channel === "teams"
                                      ? "bg-indigo-100/70 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/50"
                                      : "bg-sky-100/70 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-900/50"
                                  )}
                                >
                                  {log.channel}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold",
                                    log.statusCode >= 200 && log.statusCode < 300
                                      ? "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70"
                                      : "bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/70"
                                  )}
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  {log.statusCode} {log.statusText}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedInspectLog(log)}
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-sans font-medium text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 transition-colors cursor-pointer border border-slate-200 dark:border-zinc-700/60"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Inspect</span>
                                </button>
                              </div>
                            </div>

                            {/* Bottom Row: Timestamp + Target + Latency */}
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 font-mono">
                              <span className="truncate">{log.timestamp} • {log.target}</span>
                              <span className="shrink-0 ml-2 font-medium">{log.latencyMs}ms</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Desktop Table of delivery records */}
                    <div className="hidden lg:block overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse min-w-[620px]">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-zinc-800/80 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider bg-slate-50/50 dark:bg-zinc-900/40">
                            <th className="py-2.5 px-3.5">Time</th>
                            <th className="py-2.5 px-3.5">Channel</th>
                            <th className="py-2.5 px-3.5">Trigger Event &amp; Target</th>
                            <th className="py-2.5 px-3.5">Status</th>
                            <th className="py-2.5 px-3.5">Latency</th>
                            <th className="py-2.5 px-3.5 text-right">Inspect</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/60 font-mono text-[11.5px]">
                          {deliveryLogs.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-xs text-slate-400 dark:text-zinc-500 font-sans">
                                No recent dispatch events. Click &ldquo;Dispatch Test Alert&rdquo; or &ldquo;Ping&rdquo; on any channel to test.
                              </td>
                            </tr>
                          ) : (
                            deliveryLogs.slice(0, 8).map((log, idx) => (
                              <tr
                                key={`desk-log-${log.id}-${idx}`}
                                className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                              >
                                <td className="py-2.5 px-3.5 text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                                  {log.timestamp}
                                </td>
                                <td className="py-2.5 px-3.5 whitespace-nowrap font-sans font-medium text-slate-800 dark:text-zinc-200">
                                  <div className="flex items-center gap-1.5">
                                    {log.channel === "slack" && (
                                      <span className="w-2 h-2 rounded-full bg-[#E01E5A]" />
                                    )}
                                    {log.channel === "teams" && (
                                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                                    )}
                                    {log.channel === "email" && (
                                      <span className="w-2 h-2 rounded-full bg-sky-500" />
                                    )}
                                    <span className="capitalize">{log.channel}</span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3.5 font-sans min-w-[200px]">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                                    {log.triggerType === "expired_coi"
                                      ? "Expired COI (AP Hold)"
                                      : log.triggerType === "missing_w9"
                                      ? "Missing Form W-9"
                                      : "30-Day Expiry Warning"}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 font-mono truncate">
                                    {log.target}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3.5 whitespace-nowrap">
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold",
                                      log.statusCode >= 200 && log.statusCode < 300
                                        ? "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70"
                                        : "bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/70"
                                    )}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    {log.statusCode} {log.statusText}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                                  {log.latencyMs}ms
                                </td>
                                <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedInspectLog(log)}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-sans font-medium text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 transition-colors cursor-pointer border border-slate-200 dark:border-zinc-700/60"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Inspect</span>
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* -------------------------------------------------- */}
                  {/* 4. DYNAMIC MULTI-PLATFORM LIVE PAYLOAD PREVIEW */}
                  {/* -------------------------------------------------- */}
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#14151c]/90 shadow-2xs">
                    {/* Header Bar */}
                    <div
                      className={cn(
                        "p-3 sm:px-4 sm:py-3 bg-slate-50 dark:bg-zinc-900/70 space-y-2.5",
                        showLivePreview
                          ? "rounded-t-xl border-b border-slate-200 dark:border-zinc-800/80"
                          : "rounded-xl"
                      )}
                    >
                      {/* Row 1: Full-width collapsible title bar */}
                      <button
                        type="button"
                        onClick={() => setShowLivePreview(!showLivePreview)}
                        className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer select-none group"
                      >
                        <span className="uppercase tracking-wider text-[11px] font-bold text-slate-700 dark:text-zinc-300 group-hover:text-slate-900 dark:group-hover:text-white">
                          Live Alert Payload Preview
                        </span>
                        {showLivePreview ? (
                          <ChevronUp className="w-4 h-4 text-slate-400 dark:text-zinc-400 group-hover:text-slate-600 dark:group-hover:text-zinc-200 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 dark:text-zinc-400 group-hover:text-slate-600 dark:group-hover:text-zinc-200 shrink-0" />
                        )}
                      </button>

                      {/* Row 2: Responsive controls — Platform Switcher + Event Dropdown + Raw Toggle */}
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                        {/* Equal-width 3-tab platform selector on mobile */}
                        <div
                          role="tablist"
                          aria-label="Preview platform"
                          className="grid grid-cols-3 lg:inline-flex gap-1 p-1 rounded-full bg-slate-200/80 dark:bg-[#121318] border border-slate-300/80 dark:border-zinc-800 text-xs w-full lg:w-auto"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={previewPlatform === "slack"}
                            onClick={() => setPreviewPlatform("slack")}
                            className={cn(
                              "px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap text-center transition-all cursor-pointer",
                              previewPlatform === "slack"
                                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs font-semibold"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                            )}
                          >
                            <span className="sm:hidden">Slack</span>
                            <span className="hidden sm:inline">Slack Block Kit</span>
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={previewPlatform === "teams"}
                            onClick={() => setPreviewPlatform("teams")}
                            className={cn(
                              "px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap text-center transition-all cursor-pointer",
                              previewPlatform === "teams"
                                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs font-semibold"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                            )}
                          >
                            <span className="sm:hidden">Teams</span>
                            <span className="hidden sm:inline">MS Teams Card</span>
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={previewPlatform === "email"}
                            onClick={() => setPreviewPlatform("email")}
                            className={cn(
                              "px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap text-center transition-all cursor-pointer",
                              previewPlatform === "email"
                                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs font-semibold"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                            )}
                          >
                            <span className="sm:hidden">Email</span>
                            <span className="hidden sm:inline">Email Digest</span>
                          </button>
                        </div>

                        {/* Right controls: Trigger Selector & Visual/Raw toggle */}
                        <div className="flex items-center gap-2 w-full lg:w-auto min-w-0">
                          <SmartDropdown<string>
                            value={previewTrigger}
                            onChange={(val) => setPreviewTrigger(val as any)}
                            options={[
                              { value: "expired_coi", label: "Event: Expired COI (Hold)" },
                              { value: "missing_w9", label: "Event: Missing Form W-9" },
                              { value: "upcoming_expiry", label: "Event: 30-Day Warning" },
                            ]}
                            isDarkMode={isDarkMode}
                            fullWidth={true}
                            className="flex-1 min-w-0 lg:flex-none lg:w-auto"
                            defaultPlacement="down"
                            ariaLabel="Select event trigger"
                          />

                          <button
                            type="button"
                            onClick={() => {
                              if (!showLivePreview) setShowLivePreview(true);
                              setShowRawPayload(!showRawPayload);
                            }}
                            className={cn(
                              "flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-mono transition-all border cursor-pointer whitespace-nowrap shrink-0",
                              showRawPayload
                                ? "bg-slate-900 text-white border-slate-900 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700 shadow-2xs"
                                : "bg-white text-slate-600 border-slate-300 hover:text-slate-900 dark:bg-zinc-900/90 dark:text-zinc-400 dark:border-zinc-800 dark:hover:text-zinc-200 dark:hover:border-zinc-700"
                            )}
                          >
                            <Code className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0" />
                            <span className="font-medium">{showRawPayload ? "Visual" : "Raw JSON"}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Preview Body */}
                    <AnimatePresence>
                      {showLivePreview && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden"
                        >
                          <div className="p-4">
                          {showRawPayload ? (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(sampleJsonPayload);
                                  setPayloadCopied(true);
                                  setTimeout(() => setPayloadCopied(false), 2000);
                                  notify("Payload Copied", "Raw Block Kit / Adaptive Card JSON copied to clipboard.", "success");
                                }}
                                className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-mono font-medium bg-slate-200/90 hover:bg-slate-300 text-slate-800 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 dark:text-zinc-200 border border-slate-300 dark:border-zinc-700 transition-all cursor-pointer shadow-2xs"
                                title="Copy JSON payload"
                              >
                                {payloadCopied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                              <pre className="text-[11.55px] font-mono text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#121318] p-3.5 pt-9 rounded-lg border border-slate-200 dark:border-zinc-800 overflow-x-auto leading-relaxed max-h-56 shadow-inner">
                                {sampleJsonPayload}
                              </pre>
                            </div>
                          ) : (
                            /* Visual Rendering of Selected Platform */
                            <div>
                              {previewPlatform === "slack" && (
                                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 sm:p-4 space-y-3 shadow-2xs">
                                  {/* Slack Bot Header */}
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-7 h-7 rounded-lg bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 flex items-center justify-center shrink-0">
                                      <ShieldCheck className="w-4 h-4" />
                                    </div>
                                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
                                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">Acme Compliance Bot</span>
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300 leading-none shrink-0">
                                        APP
                                      </span>
                                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 shrink-0">1:14 PM</span>
                                    </div>
                                  </div>

                                  {/* Message Body (full width on mobile, indented on sm+) */}
                                  <div className="sm:pl-9 space-y-2.5">
                                    <div className="text-xs font-bold text-red-600 dark:text-red-400 flex items-start gap-1.5 leading-snug">
                                      {previewTrigger === "expired_coi" ? (
                                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                      ) : previewTrigger === "missing_w9" ? (
                                        <FileText className="w-4 h-4 shrink-0 mt-0.5" />
                                      ) : (
                                        <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                                      )}
                                      <span>
                                        {previewTrigger === "expired_coi"
                                          ? "ACME AP COMPLIANCE VIOLATION INTERCEPTED"
                                          : previewTrigger === "missing_w9"
                                          ? "ACTION REQUIRED: MISSING FORM W-9"
                                          : "30-DAY ADVANCE NOTICE: COI EXPIRING"}
                                      </span>
                                    </div>

                                    {/* Responsive Field Grid */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs bg-slate-50 dark:bg-[#121318]/70 p-3 rounded-lg border border-slate-200 dark:border-zinc-800">
                                      <div className="min-w-0">
                                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 block font-medium">Vendor Entity</span>
                                        <span className="font-semibold text-slate-900 dark:text-white break-words">
                                          {previewTrigger === "expired_coi"
                                            ? "Apex Freight Systems LLC"
                                            : previewTrigger === "missing_w9"
                                            ? "Beacon Security Systems"
                                            : "Titan Facility Solutions"}
                                        </span>
                                      </div>
                                      <div className="min-w-0">
                                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 block font-medium">Deficiency Status</span>
                                        <span className="font-semibold text-red-600 dark:text-red-400 break-words">
                                          {previewTrigger === "expired_coi"
                                            ? "Lapsed Policy (Sep 30, 2026)"
                                            : previewTrigger === "missing_w9"
                                            ? "TIN Certification Missing"
                                            : "Expiring in 28 Days"}
                                        </span>
                                      </div>
                                      <div className="min-w-0">
                                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 block font-medium">Policy Requirement</span>
                                        <span className="text-slate-700 dark:text-zinc-300 font-medium">$1,000,000 GL Coverage</span>
                                      </div>
                                      <div className="min-w-0">
                                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 block font-medium">AP Ledger Action</span>
                                        <span className="font-semibold text-red-600 dark:text-red-400">
                                          {previewTrigger === "expired_coi" ? "AUTOMATIC AP FREEZE APPLIED" : "Action Item Queued"}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Interactive Action Buttons (full-width stacked on mobile) */}
                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                                      <button
                                        type="button"
                                        onClick={() => notify("Inspection Action", "Routing to vendor compliance audit ledger.", "info")}
                                        className="px-3.5 py-2 sm:py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer shadow-2xs text-center whitespace-nowrap"
                                      >
                                        Inspect in Audit Ledger
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => notify("Document Request", "Dispatching renewal email to vendor primary contact.", "info")}
                                        className="px-3.5 py-2 sm:py-1.5 rounded-full bg-white dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-700 text-xs font-medium transition-colors cursor-pointer shadow-2xs text-center whitespace-nowrap"
                                      >
                                        Request Renewal Document
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {previewPlatform === "teams" && (
                                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-2xs">
                                  {/* Teams Blue Accent Top Bar */}
                                  <div className="h-1.5 bg-blue-600 w-full" />
                                  <div className="p-3.5 sm:p-4 space-y-3">
                                    <div className="flex items-start sm:items-center justify-between gap-2 flex-wrap">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-5 h-5 rounded bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                          T
                                        </div>
                                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                          Microsoft Teams Adaptive Card (v1.5)
                                        </span>
                                      </div>
                                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 font-semibold border border-blue-200 dark:border-blue-900 whitespace-nowrap shrink-0">
                                        Power Automate
                                      </span>
                                    </div>

                                    <div className="space-y-1">
                                      <h5 className="text-xs font-bold text-red-600 dark:text-red-400 flex items-start gap-1.5 leading-snug">
                                        {previewTrigger === "expired_coi" ? (
                                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        ) : previewTrigger === "missing_w9" ? (
                                          <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        ) : (
                                          <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        )}
                                        <span>
                                          {previewTrigger === "expired_coi"
                                            ? "AP COMPLIANCE HOLD: POLICY DEFICIENCY"
                                            : previewTrigger === "missing_w9"
                                            ? "ACTION REQUIRED: MISSING TAX ID / W-9"
                                            : "ADVANCE NOTICE: POLICY EXPIRATION"}
                                        </span>
                                      </h5>
                                      <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 leading-snug">
                                        Automated AP compliance checkpoint flagged a vendor deficit. Invoices scheduled for disbursement require review.
                                      </p>
                                    </div>

                                    {/* FactSet Table */}
                                    <div className="border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden text-xs">
                                      <div className="grid grid-cols-3 p-2 bg-slate-50 dark:bg-[#121318]/70 border-b border-slate-200 dark:border-zinc-800 text-[11px] font-medium text-slate-500">
                                        <span>Field</span>
                                        <span className="col-span-2">Value</span>
                                      </div>
                                      <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 p-2 text-[11.5px] space-y-1.5">
                                        <div className="grid grid-cols-3 gap-2 pt-1">
                                          <span className="font-medium text-slate-500">Vendor</span>
                                          <span className="col-span-2 font-semibold text-slate-900 dark:text-white break-words">Apex Freight Systems LLC</span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 pt-1">
                                          <span className="font-medium text-slate-500">Required GL</span>
                                          <span className="col-span-2 text-slate-700 dark:text-zinc-300">$1,000,000 Minimum</span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 pt-1">
                                          <span className="font-medium text-slate-500">Action</span>
                                          <span className="col-span-2 font-bold text-red-600 dark:text-red-400">Automatic Invoice Freeze Active</span>
                                        </div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => notify("Action.OpenUrl", "Opening vendor record in compliance ledger.", "info")}
                                      className="w-full py-2 sm:py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer shadow-2xs text-center"
                                    >
                                      Open Compliance Ledger
                                    </button>
                                  </div>
                                </div>
                              )}

                              {previewPlatform === "email" && (
                                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 sm:p-4 space-y-3 shadow-2xs">
                                  {/* Envelope Info */}
                                  <div className="border-b border-slate-200 dark:border-zinc-800 pb-2.5 space-y-1.5 text-xs">
                                    <div className="flex items-start gap-2 min-w-0">
                                      <span className="text-slate-400 dark:text-zinc-500 font-medium w-12 shrink-0">From:</span>
                                      <span className="text-slate-800 dark:text-zinc-200 font-mono text-[11px] break-all min-w-0">
                                        Acme Compliance Controller &lt;compliance-alerts@acmelogistics.com&gt;
                                      </span>
                                    </div>
                                    <div className="flex items-start gap-2 min-w-0">
                                      <span className="text-slate-400 dark:text-zinc-500 font-medium w-12 shrink-0">To:</span>
                                      <span className="text-slate-800 dark:text-zinc-200 font-mono text-[11px] break-all min-w-0">
                                        {channels.email.recipients || "ap-alerts@acmelogistics.com"}
                                      </span>
                                    </div>
                                    <div className="flex items-start gap-2 min-w-0">
                                      <span className="text-slate-400 dark:text-zinc-500 font-medium w-12 shrink-0">Subject:</span>
                                      <span className="text-slate-900 dark:text-white font-semibold break-words min-w-0">
                                        [ACTION REQUIRED] Compliance Alert: Apex Freight Systems LLC
                                      </span>
                                    </div>
                                  </div>

                                  {/* Email Card Container */}
                                  <div className="border border-red-200 dark:border-red-950/80 bg-red-50/70 dark:bg-red-950/20 p-3.5 rounded-lg space-y-2 text-xs">
                                    <div className="flex items-start gap-2 font-bold text-red-600 dark:text-red-400 leading-snug">
                                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                      <span>Vendor Compliance Deficiency Intercepted</span>
                                    </div>
                                    <p className="text-[11.5px] text-slate-700 dark:text-zinc-300 leading-snug">
                                      The compliance engine detected that <strong>Apex Freight Systems LLC</strong> has lapsed General Liability coverage as of Sep 30, 2026. Pursuant to Acme procurement policy, pending invoice disbursements have been automatically held.
                                    </p>
                                    <div className="pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] text-slate-500">
                                      <span>Tenant ID: acme-logistics-us-east-1</span>
                                      <span className="font-mono">IRS Audit ID: ACME-SEC-9921</span>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* -------------------------------------------------- */}
                  {/* 5. INTERACTIVE PAYLOAD INSPECTOR MODAL */}
                  {/* -------------------------------------------------- */}
                  <AnimatePresence>
                    {selectedInspectLog && (
                      <motion.div
                        key="inspect-log-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        onClick={() => setSelectedInspectLog(null)}
                        className="fixed inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs z-60 flex items-center justify-center p-3 sm:p-4 cursor-pointer"
                      >
                        <motion.div
                          key="inspect-log-card"
                          initial={{ opacity: 0, scale: 0.96, y: 10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96, y: 8 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full max-w-2xl bg-white dark:bg-[#17181f] rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden cursor-default text-slate-900 dark:text-zinc-100 flex flex-col max-h-[85vh]"
                        >
                          {/* Modal Header */}
                          <div className="p-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between bg-slate-50 dark:bg-zinc-900/80">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-lg bg-slate-200 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200">
                                <Terminal className="w-4 h-4" />
                              </div>
                              <div>
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                  <span>Webhook Payload &amp; Handshake Inspector</span>
                                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                    HTTP {selectedInspectLog.statusCode} {selectedInspectLog.statusText}
                                  </span>
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono mt-0.5">
                                  POST &rarr; {selectedInspectLog.target} • {selectedInspectLog.latencyMs}ms roundtrip
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedInspectLog(null)}
                              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Modal Body */}
                          <div className="p-4 space-y-4 overflow-y-auto flex-1 font-sans text-xs">
                            {/* Request Headers */}
                            <div>
                              <div className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-zinc-400 uppercase mb-1.5">
                                Outbound Request Headers
                              </div>
                              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#121318] border border-slate-200 dark:border-zinc-800 font-mono text-[11px] text-slate-800 dark:text-zinc-300 leading-relaxed overflow-x-auto">
                                {Object.entries(selectedInspectLog.requestHeaders || {})
                                  .map(([k, v]) => `${k}: ${v}`)
                                  .join("\n")}
                              </pre>
                            </div>

                            {/* Raw JSON Payload */}
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-zinc-400 uppercase">
                                  Dispatched JSON Body
                                </span>
                                <span className="text-[11px] text-slate-400 font-mono">
                                  {JSON.stringify(selectedInspectLog.payload).length} bytes
                                </span>
                              </div>
                              <pre className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#121318] border border-slate-200 dark:border-zinc-800 font-mono text-[11.5px] text-slate-900 dark:text-slate-100 leading-relaxed overflow-x-auto max-h-48 shadow-inner">
                                {JSON.stringify(selectedInspectLog.payload, null, 2)}
                              </pre>
                            </div>

                            {/* Remote Broker Response Handshake */}
                            <div>
                              <div className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-zinc-400 uppercase mb-1.5">
                                Remote Endpoint Acknowledgment
                              </div>
                              <pre className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 font-mono text-[11px] text-emerald-900 dark:text-emerald-300 leading-relaxed overflow-x-auto">
                                {JSON.stringify(selectedInspectLog.responseBody, null, 2)}
                              </pre>
                            </div>
                          </div>

                          {/* Modal Footer */}
                          <div className="p-3.5 border-t border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/60 flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                const curlCmd = `curl -X POST "${selectedInspectLog.target}" \\\n  -H "Content-Type: application/json" \\\n  -H "User-Agent: Acme-Compliance-Bot/2.4" \\\n  -d '${JSON.stringify(selectedInspectLog.payload)}'`;
                                navigator.clipboard.writeText(curlCmd);
                                setCurlCopied(true);
                                setTimeout(() => setCurlCopied(false), 2000);
                                notify("cURL Copied", "Command copied to clipboard.", "success");
                              }}
                              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 border border-slate-300 dark:border-zinc-700 text-xs font-mono font-medium transition-colors cursor-pointer shadow-2xs"
                            >
                              {curlCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">cURL Copied</span>
                                </>
                              ) : (
                                <>
                                  <Terminal className="w-3.5 h-3.5" />
                                  <span>Copy cURL Command</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectedInspectLog(null)}
                              className="px-4 py-1.5 rounded-full bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer shadow-2xs"
                            >
                              Close Inspector
                            </button>
                          </div>
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Compact Screen Theme Selector (< 1024px) */}
                  <div className="lg:hidden pt-4 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between transition-colors duration-200 ease-in-out">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white transition-colors duration-200">Theme</span>
                    <div className="flex items-center p-1 rounded-full bg-slate-200/90 dark:bg-zinc-800/95 border border-slate-300/80 dark:border-zinc-700/80 shadow-2xs text-xs transition-colors duration-200 ease-in-out">
                      <button
                        type="button"
                        onClick={(e) => handleThemeChange("dark", e)}
                        className={cn(
                          "px-3.5 py-1 rounded-full text-xs transition-all duration-200 ease-in-out cursor-pointer",
                          activeThemeMode === "dark" || (activeThemeMode === "system" && isDarkMode)
                            ? "bg-slate-900 text-white dark:bg-zinc-900 dark:text-white shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-medium"
                        )}
                      >
                        Dark
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleThemeChange("light", e)}
                        className={cn(
                          "px-3.5 py-1 rounded-full text-xs transition-all duration-200 ease-in-out cursor-pointer flex items-center gap-1.5",
                          activeThemeMode === "light" || (activeThemeMode === "system" && !isDarkMode)
                            ? "bg-white text-slate-900 shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-medium"
                        )}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>Light</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 2: COMPLIANCE RULES */}
              {/* ========================================================= */}
              {activeTab === "rules" && (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Portfolio Compliance Rules &amp; Guardrails
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                        Set automated underwriting thresholds for Certificate of Insurance coverage limits and payment hold triggers.
                      </p>
                    </div>
                    {isRulesModified && (
                      <button
                        type="button"
                        onClick={handleResetRulesToDefault}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-zinc-800/80 hover:bg-slate-200/80 dark:hover:bg-zinc-700/80 border border-slate-200 dark:border-zinc-700/70 transition-colors cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset to Defaults</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-4">
                    {/* General Liability Threshold */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            Minimum General Liability Coverage Limit
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            Vendors submitting COIs below this threshold are automatically flagged for AP payment freeze.
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[1000000, 2000000, 5000000].map((amount) => {
                          const isSelected = !isCustomCoverage && draftSettings.minCoiCoverage === amount;
                          return (
                            <button
                              key={amount}
                              type="button"
                              onClick={() => {
                                setIsCustomCoverage(false);
                                setDraftSettings((prev) => ({ ...prev, minCoiCoverage: amount }));
                                setCustomCoverageInput(String(amount));
                              }}
                              className={cn(
                                "py-2 px-3 rounded-full border text-xs font-medium transition-all cursor-pointer text-center flex items-center justify-center gap-1",
                                isSelected
                                  ? "bg-slate-900 text-white border-slate-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold shadow-xs"
                                  : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:border-zinc-700"
                              )}
                            >
                              <span>${(amount / 1000000).toFixed(0)}M</span>
                              <span className="hidden sm:inline">GL Limit</span>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomCoverage(true);
                            if ([1000000, 2000000, 5000000].includes(draftSettings.minCoiCoverage)) {
                              setCustomCoverageInput(String(draftSettings.minCoiCoverage));
                            }
                          }}
                          className={cn(
                            "py-2 px-3 rounded-full border text-xs font-medium transition-all cursor-pointer text-center flex items-center justify-center gap-1",
                            isCustomCoverage
                              ? "bg-slate-900 text-white border-slate-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold shadow-xs"
                              : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:border-zinc-700"
                          )}
                        >
                          <span>Custom</span>
                          {isCustomCoverage && ![1000000, 2000000, 5000000].includes(draftSettings.minCoiCoverage) && (
                            <span className="text-[11px] font-mono">
                              (${draftSettings.minCoiCoverage >= 1000000 ? `${(draftSettings.minCoiCoverage / 1000000).toFixed(1)}M` : `${(draftSettings.minCoiCoverage / 1000).toFixed(0)}k`})
                            </span>
                          )}
                        </button>
                      </div>

                      {isCustomCoverage && (
                        <div className="pt-1 flex items-center gap-2">
                          <div className="relative flex-1">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-zinc-500 font-mono">
                              $
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={50000}
                              value={customCoverageInput}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCustomCoverageInput(val);
                                const num = Number(val);
                                if (!isNaN(num) && num >= 0) {
                                  setDraftSettings((prev) => ({ ...prev, minCoiCoverage: num }));
                                }
                              }}
                              placeholder="Enter custom minimum limit (e.g. 3000000)"
                              className="w-full pl-7 pr-3 py-2 rounded-lg bg-white dark:bg-[#121318] border border-slate-300 dark:border-zinc-700 text-xs font-mono font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 transition-colors"
                            />
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap px-1">
                            {Number(customCoverageInput) > 0 ? (
                              <span>= ${Number(customCoverageInput).toLocaleString()} GL</span>
                            ) : (
                              <span>Custom Policy Minimum</span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Expiration Notice Lead Window */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            Advance Expiration Notice Window
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            Number of days prior to policy expiration when automated renewal reminders are queued.
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[30, 60, 90].map((days) => {
                          const isSelected = !isCustomNotice && draftSettings.noticeLeadDays === days;
                          return (
                            <button
                              key={days}
                              type="button"
                              onClick={() => {
                                setIsCustomNotice(false);
                                setDraftSettings((prev) => ({ ...prev, noticeLeadDays: days }));
                                setCustomNoticeInput(String(days));
                              }}
                              className={cn(
                                "py-2 px-3 rounded-full border text-xs font-medium transition-all cursor-pointer text-center flex items-center justify-center gap-1",
                                isSelected
                                  ? "bg-slate-900 text-white border-slate-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold shadow-xs"
                                  : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:border-zinc-700"
                              )}
                            >
                              <span>{days} Days</span>
                              <span className="hidden sm:inline">Notice</span>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomNotice(true);
                            if ([30, 60, 90].includes(draftSettings.noticeLeadDays)) {
                              setCustomNoticeInput(String(draftSettings.noticeLeadDays));
                            }
                          }}
                          className={cn(
                            "py-2 px-3 rounded-full border text-xs font-medium transition-all cursor-pointer text-center flex items-center justify-center gap-1",
                            isCustomNotice
                              ? "bg-slate-900 text-white border-slate-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold shadow-xs"
                              : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:border-zinc-700"
                          )}
                        >
                          <span>Custom</span>
                          {isCustomNotice && ![30, 60, 90].includes(draftSettings.noticeLeadDays) && (
                            <span className="text-[11px] font-mono">
                              ({draftSettings.noticeLeadDays}d)
                            </span>
                          )}
                        </button>
                      </div>

                      {isCustomNotice && (
                        <div className="pt-1 flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              type="number"
                              min={1}
                              max={365}
                              step={1}
                              value={customNoticeInput}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCustomNoticeInput(val);
                                const num = Number(val);
                                if (!isNaN(num) && num >= 1 && num <= 365) {
                                  setDraftSettings((prev) => ({ ...prev, noticeLeadDays: num }));
                                }
                              }}
                              placeholder="Enter advance days (e.g. 14, 45, 120)"
                              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#121318] border border-slate-300 dark:border-zinc-700 text-xs font-mono font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 transition-colors"
                            />
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap px-1">
                            {Number(customNoticeInput) > 0 ? (
                              <span>= {Number(customNoticeInput)} Days Prior</span>
                            ) : (
                              <span>Days Advance</span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Auto-Hold Enforcement Toggle */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          Automated AP Payment Hold Enforcement
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          Immediately marks vendor status as &quot;AP PAYMENT FREEZE&quot; upon COI expiration or uncertified Form W-9 TIN.
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            autoHoldEnforcement: !prev.autoHoldEnforcement,
                          }))
                        }
                        className={cn(
                          "w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0",
                          draftSettings.autoHoldEnforcement ? "bg-emerald-500" : "bg-slate-300 dark:bg-zinc-700"
                        )}
                      >
                        <span
                          className={cn(
                            "w-5 h-5 rounded-full bg-white transition-transform absolute top-0.5 left-0.5 shadow-xs",
                            draftSettings.autoHoldEnforcement ? "translate-x-5" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>

                    {/* Require Signed W-9 Toggle */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          Mandate IRS Form W-9 Part II Signature &amp; TIN Match
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          Flags unsigned W-9 documents or missing 9-digit EINs as non-compliant under IRS penalties.
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            requireSignedW9: !prev.requireSignedW9,
                          }))
                        }
                        className={cn(
                          "w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0",
                          draftSettings.requireSignedW9 ? "bg-emerald-500" : "bg-slate-300 dark:bg-zinc-700"
                        )}
                      >
                        <span
                          className={cn(
                            "w-5 h-5 rounded-full bg-white transition-transform absolute top-0.5 left-0.5 shadow-xs",
                            draftSettings.requireSignedW9 ? "translate-x-5" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>

                    {/* Default AP Sign-off Name */}
                    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            Default AP Sign-off Name
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            Appended as the official signature to all automated and 1-click compliance re-request notices.
                          </div>
                        </div>
                      </div>
                      <EmojiInput
                        type="text"
                        value={draftSettings.defaultApSignoffName || ""}
                        onValueChange={(val) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            defaultApSignoffName: val,
                          }))
                        }
                        placeholder="e.g. Acme AP Compliance Division"
                        className="w-full text-xs px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-slate-500 dark:focus:border-zinc-500 transition-colors"
                      />
                    </div>
                  </div>

                  {/* Compact Screen Theme Selector (< 1024px) */}
                  <div className="lg:hidden pt-4 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between transition-colors duration-200 ease-in-out">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white transition-colors duration-200">Theme</span>
                    <div className="flex items-center p-1 rounded-full bg-slate-200/90 dark:bg-zinc-800/95 border border-slate-300/80 dark:border-zinc-700/80 shadow-2xs text-xs transition-colors duration-200 ease-in-out">
                      <button
                        type="button"
                        onClick={(e) => handleThemeChange("dark", e)}
                        className={cn(
                          "px-3.5 py-1 rounded-full text-xs transition-all duration-200 ease-in-out cursor-pointer",
                          activeThemeMode === "dark" || (activeThemeMode === "system" && isDarkMode)
                            ? "bg-slate-900 text-white dark:bg-zinc-900 dark:text-white shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-medium"
                        )}
                      >
                        Dark
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleThemeChange("light", e)}
                        className={cn(
                          "px-3.5 py-1 rounded-full text-xs transition-all duration-200 ease-in-out cursor-pointer flex items-center gap-1.5",
                          activeThemeMode === "light" || (activeThemeMode === "system" && !isDarkMode)
                            ? "bg-white text-slate-900 shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-medium"
                        )}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>Light</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 3: INBOUND MAIL ROUTING */}
              {/* ========================================================= */}
              {activeTab === "inbound" && (
                <div className="space-y-5">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Inbound Document Intake &amp; Mail Routing
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      Direct vendor COIs and W-9 PDFs to your dedicated ingestion address. Incoming attachments are extracted and audit-stamped via OCR.
                    </p>
                  </div>

                  {/* Mailbox Alias Card */}
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 p-4 space-y-3">
                    <label className="block text-xs font-semibold text-slate-900 dark:text-white">
                      Dedicated Inbound Compliance Intake Alias
                    </label>
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex-1 min-w-0 overflow-hidden flex items-center px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full bg-white dark:bg-[#121318] border border-slate-300 dark:border-zinc-700 font-mono text-[11px] sm:text-xs text-sky-600 dark:text-sky-400">
                        <Mail className="w-4 h-4 text-sky-500 dark:text-sky-400 mr-1.5 sm:mr-2 shrink-0" />
                        <span className="truncate">{appSettings.inboundEmailAlias || "intake@compliance.acmelogistics.com"}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            appSettings.inboundEmailAlias || "intake@compliance.acmelogistics.com"
                          );
                          setAliasCopied(true);
                          setTimeout(() => setAliasCopied(false), 2000);
                          notify("Alias Copied", "Inbound compliance email address copied to clipboard", "success");
                        }}
                        className="px-4 py-2 sm:py-2.5 rounded-full bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold border border-slate-300 dark:border-zinc-700 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-2xs"
                      >
                        {aliasCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Configure your ERP / accounting system (NetSuite, QuickBooks, SAP) to forward vendor onboarding emails to this address.
                    </p>
                  </div>

                  {/* Attachment Rules (Read-Only Spec Strip) */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800/80 bg-slate-50/50 dark:bg-zinc-900/40 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Supported Attachments &amp; Ingestion Engine
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500 shrink-0">
                        Reference
                      </span>
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-zinc-800/80 border-t border-slate-200/80 dark:border-zinc-800/80 pt-3">
                      <div className="pb-2.5 sm:pb-0 sm:pr-4 space-y-0.5">
                        <dt className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Documents
                        </dt>
                        <dd className="text-xs text-slate-700 dark:text-zinc-300 leading-snug">
                          <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">.PDF</span>
                          <span className="text-slate-400 dark:text-zinc-600 mx-1.5">&middot;</span>
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">ACORD 25 &amp; Form W-9</span>
                        </dd>
                      </div>
                      <div className="py-2.5 sm:py-0 sm:px-4 space-y-0.5">
                        <dt className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Images
                        </dt>
                        <dd className="text-xs text-slate-700 dark:text-zinc-300 leading-snug">
                          <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">.PNG / .JPG</span>
                          <span className="text-slate-400 dark:text-zinc-600 mx-1.5">&middot;</span>
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">Scanned Policy Declarations</span>
                        </dd>
                      </div>
                      <div className="pt-2.5 sm:pt-0 sm:pl-4 space-y-0.5">
                        <dt className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Engine
                        </dt>
                        <dd className="text-xs text-slate-700 dark:text-zinc-300 leading-snug flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">Multimodal OCR Verification</span>
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Compact Screen Theme Selector (< 1024px) */}
                  <div className="lg:hidden pt-4 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between transition-colors duration-200 ease-in-out">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white transition-colors duration-200">Theme</span>
                    <div className="flex items-center p-1 rounded-full bg-slate-200/90 dark:bg-zinc-800/95 border border-slate-300/80 dark:border-zinc-700/80 shadow-2xs text-xs transition-colors duration-200 ease-in-out">
                      <button
                        type="button"
                        onClick={(e) => handleThemeChange("dark", e)}
                        className={cn(
                          "px-3.5 py-1 rounded-full text-xs transition-all duration-200 ease-in-out cursor-pointer",
                          activeThemeMode === "dark" || (activeThemeMode === "system" && isDarkMode)
                            ? "bg-slate-900 text-white dark:bg-zinc-900 dark:text-white shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-medium"
                        )}
                      >
                        Dark
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleThemeChange("light", e)}
                        className={cn(
                          "px-3.5 py-1 rounded-full text-xs transition-all duration-200 ease-in-out cursor-pointer flex items-center gap-1.5",
                          activeThemeMode === "light" || (activeThemeMode === "system" && !isDarkMode)
                            ? "bg-white text-slate-900 shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-medium"
                        )}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>Light</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 4: PLANS & TIERS (MOCK DISPLAY) */}
              {/* ========================================================= */}
              {activeTab === "plans" && <PlansAndTiersTab />}

              {/* Mobile / Tablet Workspace & Support Rows (visible on all Settings tabs) */}
              <div className="lg:hidden pt-4 border-t border-slate-200 dark:border-zinc-800/80 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Workspace
                </div>
                <PWAInstallButton variant="settings-mobile" />
                {onOpenSupport && (
                  <button
                    type="button"
                    onClick={() => {
                      const tabLabel =
                        activeTab === "alerts"
                          ? "Alert Channels"
                          : activeTab === "rules"
                          ? "Compliance Rules"
                          : activeTab === "plans"
                          ? "Plans & Tiers"
                          : "Inbound Mail Routing";
                      onOpenSupport(`Settings / ${tabLabel}`);
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50/70 dark:bg-[#1f2029] border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-[#2b2d38] text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        Submit bug
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        Report an issue with this app
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-200/70 dark:bg-zinc-800/90 text-slate-600 dark:text-zinc-300 shrink-0">
                      <Bug className="w-4 h-4" />
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* ========================================================= */}
            {/* CONTEXTUAL DIRTY-STATE FOOTER BAR */}
            {/* ========================================================= */}
            <AnimatePresence>
              {(isDirty || saveStatus !== "idle") && (
                <motion.div
                  key="settings-dirty-bar"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="border-t border-slate-200 dark:border-zinc-800/80 px-4 sm:px-6 py-3 bg-white/95 dark:bg-[#16171d]/95 backdrop-blur-md flex items-center justify-between shrink-0 sticky bottom-0 z-20 transition-colors gap-3 shadow-lg"
                >
                  {/* Unsaved Indicator */}
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 shrink-0">
                    <span
                      className={cn(
                        "w-2 h-2 rounded-full shrink-0",
                        saveStatus === "success"
                          ? "bg-emerald-500"
                          : "bg-amber-500 animate-pulse"
                      )}
                    />
                    <span className="font-medium whitespace-nowrap">
                      {saveStatus === "success" ? "Changes saved" : "Unsaved changes"}
                    </span>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-2.5 flex-1 sm:flex-initial justify-end">
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      disabled={isSaving || saveStatus === "success"}
                      className="flex-1 sm:flex-initial pill-btn pill-btn-glass text-xs text-center disabled:opacity-40"
                    >
                      Cancel
                    </button>
                    <Tooltip
                      content="Save Configuration"
                      shortcut="Ctrl+Enter"
                      side="top"
                      align="end"
                      disabled={saveStatus !== "idle"}
                      className="flex-1 sm:flex-initial"
                    >
                      <ActionButton
                        onClick={handleSave}
                        status={saveStatus}
                        disabled={isSaving}
                        icon={<Check className="w-3.5 h-3.5" />}
                        label="Save Configuration"
                        loadingLabel="Saving..."
                        successLabel="Saved"
                        errorLabel="Save Failed"
                        className="w-full sm:w-auto pill-btn pill-btn-solid text-xs font-semibold text-center"
                      />
                    </Tooltip>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </main>


            </motion.div>
          </motion.div>

        {/* ========================================================= */}
        {/* UNSAVED CHANGES CONFIRMATION MODAL */}
        {/* ========================================================= */}
        <AnimatePresence>
          {showUnsavedConfirm && (
            <motion.div
              key="unsaved-confirm-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => {
                e.stopPropagation();
                setShowUnsavedConfirm(false);
              }}
              className="fixed inset-0 z-70 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 cursor-default"
            >
              <motion.div
                key="unsaved-confirm-modal"
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm modal-surface p-6 shadow-2xl space-y-4"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900/60 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Discard unsaved changes?
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      You have unapplied changes in Settings. Closing now will revert them to your last saved configuration.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowUnsavedConfirm(false)}
                    className="pill-btn pill-btn-glass text-xs"
                  >
                    Keep Editing
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDiscardAndClose}
                    className="pill-btn px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white shadow-xs"
                  >
                    Discard &amp; Close
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ========================================================= */}
        {/* DISCONNECT CONFIRMATION MODAL */}
        {/* ========================================================= */}
        <AnimatePresence>
          {disconnectConfirmApp && (
            <motion.div
              key="disconnect-confirm-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => {
                e.stopPropagation();
                setDisconnectConfirmApp(null);
                setDisconnectInputText("");
                setDisconnectError(null);
              }}
              className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 cursor-default"
            >
              <motion.div
                key="disconnect-confirm-modal"
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#17181f] p-6 shadow-2xl text-slate-900 dark:text-zinc-100 space-y-4"
              >
                {/* Header Icon + Titles */}
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
                    <Unlink className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Disconnect {disconnectConfirmApp === "teams" ? "Microsoft Teams" : "Slack"}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      Disconnecting will immediately stop dispatching compliance alerts, adaptive cards, and AP payment freeze notifications to this channel.
                    </p>
                  </div>
                </div>

                {/* Prompt & Required confirmation phrase */}
                <div className="rounded-xl p-3.5 bg-slate-50 dark:bg-[#121318] border border-slate-200 dark:border-zinc-800 space-y-2.5">
                  <div className="text-xs text-slate-700 dark:text-zinc-300 leading-snug">
                    To confirm disconnecting, please type{" "}
                    <code className="px-1.5 py-0.5 rounded font-mono text-[11px] font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/80 border border-red-200 dark:border-red-900/60 select-all">
                      {disconnectConfirmApp === "teams" ? "confirm disconnect teams" : "confirm disconnect slack"}
                    </code>{" "}
                    below:
                  </div>

                  <input
                    type="text"
                    autoFocus
                    value={disconnectInputText}
                    onChange={(e) => {
                      setDisconnectInputText(e.target.value);
                      if (disconnectError) setDisconnectError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && isDisconnectInputValid) {
                        handleExecuteDisconnect();
                      }
                    }}
                    placeholder={
                      disconnectConfirmApp === "teams"
                        ? "confirm disconnect teams"
                        : "confirm disconnect slack"
                    }
                    className="w-full text-xs px-3 py-2.5 rounded-lg bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 outline-none focus:border-red-500 dark:focus:border-red-500 font-mono transition-colors"
                  />
                  {disconnectError && (
                    <div className="flex items-center gap-1.5 text-[11px] text-red-600 dark:text-red-400 font-medium pt-0.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{disconnectError}</span>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDisconnectConfirmApp(null);
                      setDisconnectInputText("");
                      setDisconnectError(null);
                    }}
                    className="px-4 py-2 rounded-full text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-300 dark:border-zinc-700 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteDisconnect}
                    disabled={!isDisconnectInputValid}
                    className="px-4 py-2 rounded-full text-xs font-semibold bg-red-600 hover:bg-red-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                  >
                    Disconnect Integration
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      )}
    </AnimatePresence>
  );
}
