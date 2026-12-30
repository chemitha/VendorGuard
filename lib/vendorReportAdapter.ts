import { INITIAL_VENDORS } from "@/lib/mockVendors";
import { Vendor } from "@/types/compliance";
import {
  ReportBrandConfig,
  ReportDataAdapter,
  ReportWindowBounds,
} from "@/plugins/automated-report-generator/types";

export interface VendorReportRow extends Record<string, unknown> {
  vendorName: string;
  contactEmail: string;
  complianceStatus: string;
  paymentStatus: string;
  paymentTerms: string;
  coiCoverageAmount: number;
  coiExpirationDate: string;
  w9Tin: string;
}

export const HOST_REPORT_BRAND: ReportBrandConfig = {
  organizationName: "Acme Logistics Inc.",
  reportSystemName: "Automated Report Generator",
  contactEmail: "compliance-ops@acmelogistics.com",
  logoLightSrc: "/taldra-logo-light.png",
  logoDarkSrc: "/taldra-logo-dark.png",
};

function mapVendorToReportRow(v: Vendor): VendorReportRow {
  const coi = v.documents.find((d) => d.type === "COI");
  const w9 = v.documents.find((d) => d.type === "W9");
  return {
    vendorName: v.name,
    contactEmail: v.contactEmail,
    complianceStatus: v.complianceStatus,
    paymentStatus: v.paymentStatus,
    paymentTerms: v.paymentTerms || "Net 30",
    coiCoverageAmount: coi?.extractedData?.coverageAmount || 0,
    coiExpirationDate: coi?.extractedData?.expirationDate || "Missing",
    w9Tin: w9?.extractedData?.taxIdOrEin || "Missing TIN",
  };
}

/**
 * Thin host-side adapter bridging Taldra's ledger into the standalone report generator plugin.
 * Notice the plugin itself never imports from Taldra — only this single bridge file does.
 */
export function createVendorComplianceAdapter(
  sourceVendors: Vendor[] = INITIAL_VENDORS
): ReportDataAdapter<VendorReportRow> {
  const allRows = sourceVendors.map(mapVendorToReportRow);

  return {
    id: "host-vendor-compliance",
    name: "Vendor Compliance Ledger (Host Live)",
    domainLabel: "Accounts Payable & COI Compliance",
    description:
      "Live vendor audit register mapping ACORD 25 insurance coverage, IRS Form W-9 verification, and disbursement hold status.",
    recordLabelPlural: "vendors",
    dateField: "coiExpirationDate",
    groupByField: "complianceStatus",
    groupByLabel: "Compliance Status",
    numericSummaryField: "coiCoverageAmount",
    numericSummaryLabel: "Aggregate GL Coverage",
    exceptionPredicate: (row) =>
      row.paymentStatus === "HOLD" ||
      row.complianceStatus === "EXPIRED" ||
      row.complianceStatus === "ACTION_REQUIRED" ||
      row.complianceStatus === "INCOMPLETE" ||
      row.complianceStatus === "EXPIRING_SOON",
    columns: [
      { key: "vendorName", label: "Vendor Entity", type: "string", align: "left", width: 28 },
      { key: "contactEmail", label: "Contact Email", type: "string", align: "left", width: 26 },
      { key: "w9Tin", label: "Form W-9 / TIN", type: "string", align: "left", width: 16 },
      { key: "coiCoverageAmount", label: "GL Coverage", type: "currency", align: "right", width: 16 },
      { key: "coiExpirationDate", label: "COI Expiration", type: "date", align: "left", width: 15 },
      { key: "paymentStatus", label: "Disbursement", type: "status", align: "center", width: 14 },
      { key: "complianceStatus", label: "Compliance", type: "status", align: "center", width: 18 },
    ],
    kpis: [
      {
        id: "compliance-rate",
        label: "Compliance Rate",
        format: "percent",
        targetLabel: "SLA 90.0%",
        compute: (rows) => {
          const total = rows.length || 1;
          const compliant = rows.filter(
            (r) =>
              (r.complianceStatus === "COMPLIANT" || r.complianceStatus === "VERIFIED") &&
              r.paymentStatus !== "HOLD"
          ).length;
          const rate = Math.round((compliant / total) * 1000) / 10;
          return {
            rawValue: rate,
            formattedValue: `${rate.toFixed(1)}%`,
            deltaLabel: `${compliant} of ${rows.length} cleared`,
            tone: rate >= 90 ? "positive" : rate >= 85 ? "warning" : "danger",
          };
        },
      },
      {
        id: "payment-holds",
        label: "Active Payment Holds",
        format: "number",
        targetLabel: "Target 0 holds",
        compute: (rows) => {
          const holds = rows.filter((r) => r.paymentStatus === "HOLD").length;
          return {
            rawValue: holds,
            formattedValue: String(holds),
            deltaLabel: holds > 0 ? "Disbursements frozen" : "All payouts clear",
            tone: holds > 0 ? "danger" : "positive",
          };
        },
      },
      {
        id: "expiring-soon",
        label: "Expiring Within 30d",
        format: "number",
        targetLabel: "Advance renewal",
        compute: (rows) => {
          const exp = rows.filter((r) => r.complianceStatus === "EXPIRING_SOON").length;
          return {
            rawValue: exp,
            formattedValue: String(exp),
            deltaLabel: "Cure outreach queued",
            tone: exp > 0 ? "warning" : "positive",
          };
        },
      },
      {
        id: "aggregate-coverage",
        label: "Insured GL Exposure",
        format: "currency",
        compute: (rows) => {
          const sum = rows.reduce((acc, r) => acc + r.coiCoverageAmount, 0);
          return {
            rawValue: sum,
            formattedValue: new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: "USD",
              notation: "compact",
              maximumFractionDigits: 1,
            }).format(sum),
            deltaLabel: `${rows.length} audited accounts`,
            tone: "neutral",
          };
        },
      },
    ],
    extract: (window: ReportWindowBounds) => {
      if (window.preset === "all_active") {
        return allRows;
      }
      if (window.preset === "last_7_days") {
        // Focus on immediate priority / recently modified cohort
        return allRows.slice(0, 28);
      }
      if (window.preset === "last_30_days") {
        return allRows.slice(0, 64);
      }
      return allRows.slice(0, 110);
    },
  };
}
