import { generate148Vendors } from "./seedVendors";
import { evaluateVendorCompliance } from "./complianceEngine";
import { Vendor as ComplianceVendor, Document as ComplianceDoc } from "@/types/compliance";

function generateVendorAuditLogs(raw: any, evalResult: any, vendorIdx = 0): any[] {
  const isHold = (raw as any).paymentStatus === "HOLD" || evalResult.paymentHold;
  const status = (raw as any).complianceStatus || (raw.status as any) || evalResult.status;
  const nowMs = Date.now();
  const staggerMs = vendorIdx * 4 * 60 * 1000;

  if (isHold || status === "EXPIRED") {
    return [
      {
        id: `log-${raw.id}-1`,
        timestamp: new Date(nowMs - (2 * 60 * 1000 + staggerMs)).toISOString(),
        event: vendorIdx % 2 === 0 ? "Manual AP Payment Freeze Enforced" : "Payment Freeze Enforced",
        actor: vendorIdx % 2 === 0 ? "Finance Controller" : "AP Compliance Bot",
        detail: "Inbound disbursement frozen pending renewed ACORD 25 or IRS Form W-9 verification.",
        severity: "CRITICAL",
      },
      {
        id: `log-${raw.id}-2`,
        timestamp: new Date(nowMs - (18 * 60 * 1000 + staggerMs)).toISOString(),
        event: "Certificate Policy Expired",
        actor: "Automated Underwriter",
        detail: "General liability coverage lapsed past statutory grace period.",
        severity: "WARN",
      },
      {
        id: `log-${raw.id}-3`,
        timestamp: new Date(nowMs - (2 * 3600 * 1000 + staggerMs)).toISOString(),
        event: "Renewal Notice Dispatched",
        actor: "Notification Sentinel",
        detail: `Cure notice sent to ${raw.contactEmail || "vendor contact"} requesting updated ACORD 25 certificate.`,
        severity: "INFO",
      },
      {
        id: `log-${raw.id}-4`,
        timestamp: new Date(nowMs - 3 * 86400 * 1000).toISOString(),
        event: "OCR Document Extraction",
        actor: "OCR Engine v1.36",
        detail: "Extracted TIN and policy limits with 98% confidence score.",
        severity: "INFO",
      },
    ];
  }

  if (status === "EXPIRING_SOON") {
    return [
      {
        id: `log-${raw.id}-1`,
        timestamp: new Date(nowMs - (5 * 60 * 1000 + staggerMs)).toISOString(),
        event: "30-Day Expiry Notice Queued",
        actor: "Compliance Sentinel",
        detail: "General Liability policy expires in less than 30 days. Advance renewal workflow triggered.",
        severity: "WARN",
      },
      {
        id: `log-${raw.id}-2`,
        timestamp: new Date(nowMs - (45 * 60 * 1000 + staggerMs)).toISOString(),
        event: "Underwriting Threshold Check",
        actor: "System Underwriter",
        detail: "Coverage limits verified against $1,000,000 corporate requirement.",
        severity: "SUCCESS",
      },
      {
        id: `log-${raw.id}-3`,
        timestamp: new Date(nowMs - 2 * 86400 * 1000).toISOString(),
        event: "Document Hash Verified",
        actor: "Audit Ledger",
        detail: "SHA-256 cryptographic signature matched on uploaded COI PDF.",
        severity: "INFO",
      },
    ];
  }

  if (status === "ACTION_REQUIRED" || status === "INCOMPLETE") {
    return [
      {
        id: `log-${raw.id}-1`,
        timestamp: new Date(nowMs - (8 * 60 * 1000 + staggerMs)).toISOString(),
        event: "Compliance Defect Flagged",
        actor: "Audit Ledger",
        detail: "Missing signature block or tax identification number on IRS Form W-9.",
        severity: "WARN",
      },
      {
        id: `log-${raw.id}-2`,
        timestamp: new Date(nowMs - (2 * 3600 * 1000 + staggerMs)).toISOString(),
        event: "Cure Notice Dispatched",
        actor: "AP Compliance Engine",
        detail: `Outbound cure notification queued for delivery to ${raw.contactEmail}.`,
        severity: "INFO",
      },
      {
        id: `log-${raw.id}-3`,
        timestamp: new Date(nowMs - 4 * 86400 * 1000).toISOString(),
        event: "Inbound Intake Scanned",
        actor: "OCR Engine v1.36",
        detail: "Partial document scanned; secondary certification required.",
        severity: "INFO",
      },
    ];
  }

  // COMPLIANT / VERIFIED
  return [
    {
      id: `log-${raw.id}-1`,
      timestamp: new Date(nowMs - (10 * 60 * 1000 + staggerMs)).toISOString(),
      event: vendorIdx % 3 === 0 ? "Manual AP Hold Override: Released" : "Compliance Certified",
      actor: vendorIdx % 3 === 0 ? "Finance Controller" : "Compliance Sentinel",
      detail:
        vendorIdx % 3 === 0
          ? "Payment hold lifted and invoice disbursements authorized after renewed policy verification."
          : "All statutory policies and tax documentation certified compliant. Payment clearance active.",
      severity: "SUCCESS",
    },
    {
      id: `log-${raw.id}-2`,
      timestamp: new Date(nowMs - (3 * 3600 * 1000 + staggerMs)).toISOString(),
      event: "IRS Form W-9 Verified",
      actor: "IRS Verification API",
      detail: "Tax identification number and legal entity name verified with 99% confidence.",
      severity: "SUCCESS",
    },
    {
      id: `log-${raw.id}-3`,
      timestamp: new Date(nowMs - 5 * 86400 * 1000).toISOString(),
      event: "COI Coverage Clear",
      actor: "Automated Underwriter",
      detail: "Policy limits meet or exceed $1,000,000 General Liability threshold.",
      severity: "INFO",
    },
  ];
}

export const INITIAL_VENDORS: ComplianceVendor[] = generate148Vendors().map((raw, idx) => {
  const evalResult = evaluateVendorCompliance(raw as any);

  const rawLogs = (raw as any).auditLogs;
  const auditLogs =
    Array.isArray(rawLogs) && rawLogs.length > 0
      ? rawLogs.map((l: any) => ({
          id: l.id || `log-${Math.random()}`,
          timestamp: l.timestamp || new Date().toISOString(),
          event: l.action || l.event || "Audit Log Entry",
          actor: l.actor || "System Underwriter",
          detail: l.details || l.detail || "",
          severity: l.severity || "INFO",
        }))
      : generateVendorAuditLogs(raw, evalResult, idx);

  return {
    id: raw.id,
    name: raw.name,
    contactEmail: raw.contactEmail,
    paymentTerms: (raw as any).paymentTerms || "Net 30",
    paymentStatus: (raw as any).paymentStatus || (evalResult.paymentHold ? "HOLD" : "ACTIVE"),
    complianceStatus: (raw as any).complianceStatus || (raw.status as any) || evalResult.status,
    documents: raw.documents.map((d) => ({
      id: d.id,
      type: d.type as any,
      fileName: d.fileName,
      fileUrl: d.fileUrl,
      status: d.status as any,
      createdAt: d.createdAt,
      extractedData: {
        vendorName: d.extractedData?.vendorName,
        taxIdOrEin: d.extractedData?.taxIdOrEin,
        expirationDate: d.extractedData?.expirationDate,
        coverageAmount: d.extractedData?.coverageAmount,
        coverageLabel: d.extractedData?.coverageLabel,
        isSigned: d.extractedData?.isSigned,
        confidenceScore: d.extractedData?.confidenceScore
          ? Math.round(d.extractedData.confidenceScore * 100)
          : 95,
        missingFields: d.extractedData?.missingFields,
      },
    })),
    auditLogs,
    archived: (raw as any).archived || false,
  };
});
