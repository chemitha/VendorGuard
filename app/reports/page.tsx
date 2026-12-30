"use client";

import React, { useMemo, useState, useCallback, useEffect, useSyncExternalStore } from "react";
import {
  AutomatedReportWorkspace,
  type ReportDataAdapter,
} from "@/plugins/automated-report-generator";
import {
  createVendorComplianceAdapter,
  HOST_REPORT_BRAND,
} from "@/lib/vendorReportAdapter";

const emptySubscribe = () => () => {};

function readCurrentDomTheme(): boolean {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem("vendorguard_theme");
      if (stored === "dark") return true;
      if (stored === "light") return false;
    } catch {}
  }
  if (typeof document === "undefined") return false;
  return (
    document.documentElement.classList.contains("dark") ||
    document.documentElement.getAttribute("data-theme") === "dark"
  );
}

export default function AutomatedReportsPage() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [isDarkMode, setIsDarkMode] = useState<boolean>(readCurrentDomTheme);

  useEffect(() => {
    const dark = readCurrentDomTheme();
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    if (document.body) {
      document.body.classList.toggle("dark", dark);
    }
  }, [isDarkMode]);

  const handleToggleTheme = useCallback(() => {
    setIsDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next);
        document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
        if (document.body) {
          document.body.classList.toggle("dark", next);
        }
      }
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem("vendorguard_theme", next ? "dark" : "light");
        } catch {}
      }
      return next;
    });
  }, []);

  const hostAdapters = useMemo(
    () => [
      createVendorComplianceAdapter() as unknown as ReportDataAdapter<
        Record<string, unknown>
      >,
    ],
    []
  );

  return (
    <AutomatedReportWorkspace
      hostAdapters={hostAdapters}
      brand={HOST_REPORT_BRAND}
      apiEndpoint="/api/reports/run"
      backHref="/"
      backLabel="Vendor Ledger"
      isDarkMode={isClient ? isDarkMode : false}
      onToggleTheme={handleToggleTheme}
    />
  );
}
