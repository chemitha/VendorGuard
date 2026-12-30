import { INITIAL_VENDORS } from "@/lib/mockVendors";
import { Vendor, Document } from "@/types/compliance";

/**
 * Generates a deterministic audit checksum for a document verification certificate.
 */
export function generateVerificationHash(docId: string, vendorId: string): string {
  let hashNum = 0x811c9dc5;
  const input = `${docId}:${vendorId}:apex-compliance-ledger-v1`;
  for (let i = 0; i < input.length; i++) {
    hashNum ^= input.charCodeAt(i);
    hashNum = (hashNum * 0x01000193) >>> 0;
  }
  const hex = hashNum.toString(16).toUpperCase().padStart(8, "0");
  const subHex = Math.abs((hashNum ^ 0x5a5a5a5a) * 31).toString(16).toUpperCase().padStart(4, "0").slice(0, 4);
  return `APX-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${subHex}`;
}

/**
 * Builds the canonical public verification URL for a document.
 */
export function buildVerificationUrl(docId: string, vendorId: string, origin?: string): string {
  const base =
    origin ||
    (typeof window !== "undefined" ? window.location.origin : "https://compliance.apexledger.internal");
  const hash = generateVerificationHash(docId, vendorId);
  return `${base}/verify/${encodeURIComponent(docId)}?vendorId=${encodeURIComponent(vendorId)}&hash=${hash}`;
}

export interface VerifiedDocumentPayload {
  vendor: Vendor;
  document: Document;
  verificationHash: string;
  verifiedAt: string;
  issuerAuthority: string;
  carrierName: string;
  policyNumber: string;
  effectiveDate: string;
  expirationDate: string;
  generalLiabilityLimit: string;
  autoLiabilityLimit: string;
  umbrellaLimit: string;
  workersCompStatus: string;
  isCompliant: boolean;
  complianceRating: string;
}

/**
 * Resolves a verified document payload by docId and optional vendorId.
 */
export function resolveVerifiedDocument(
  docId: string,
  vendorId?: string
): VerifiedDocumentPayload {
  let matchedVendor: Vendor | undefined;
  let matchedDoc: Document | undefined;

  if (vendorId) {
    matchedVendor = INITIAL_VENDORS.find((v) => v.id === vendorId);
    if (matchedVendor) {
      matchedDoc = matchedVendor.documents.find((d) => d.id === docId);
    }
  }

  if (!matchedDoc) {
    for (const v of INITIAL_VENDORS) {
      const d = v.documents.find((doc) => doc.id === docId);
      if (d) {
        matchedDoc = d;
        matchedVendor = v;
        break;
      }
    }
  }

  // Fallback to first vendor / doc if specific ID is a dynamic test ID
  if (!matchedVendor || !matchedDoc) {
    matchedVendor = INITIAL_VENDORS[0];
    matchedDoc = matchedVendor?.documents[0] || {
      id: docId || "doc-coi-default",
      type: "COI",
      fileName: "ACORD_25_Certificate_of_Liability.pdf",
      status: "COMPLIANT",
      createdAt: new Date().toISOString(),
      extractedData: {
        vendorName: matchedVendor?.name || "Apex Freight Systems LLC",
        taxIdOrEin: "12-3456789",
        coverageAmount: 1000000,
        coverageLabel: "$1,000,000 General Liability",
        expirationDate: "2026-11-30",
        isSigned: true,
        confidenceScore: 99.4,
      },
    };
  }

  const isCompliant =
    matchedDoc.status === "VERIFIED" ||
    matchedDoc.status === "COMPLIANT" ||
    matchedVendor.complianceStatus === "VERIFIED" ||
    matchedVendor.complianceStatus === "COMPLIANT";

  const verificationHash = generateVerificationHash(matchedDoc.id, matchedVendor.id);

  return {
    vendor: matchedVendor,
    document: matchedDoc,
    verificationHash,
    verifiedAt: new Date().toISOString(),
    issuerAuthority: "Apex Ledger Underwriting & AP Compliance Division",
    carrierName: matchedDoc.type === "COI" ? "Travelers Property Casualty of America" : "Internal Revenue Service",
    policyNumber: `POL-${matchedDoc.id.replace(/\D/g, "").slice(0, 6) || "948210"}-US`,
    effectiveDate: "2025-11-01",
    expirationDate: matchedDoc.extractedData.expirationDate || "2026-11-30",
    generalLiabilityLimit: matchedDoc.extractedData.coverageLabel || "$1,000,000 Each Occurrence",
    autoLiabilityLimit: "$1,000,000 Combined Single Limit",
    umbrellaLimit: "$5,000,000 Excess Liability",
    workersCompStatus: "Statutory Limits Verified ($500,000)",
    isCompliant,
    complianceRating: isCompliant ? "Grade A (Audit Passed)" : "Action Required / Payment Hold",
  };
}

export interface VerificationScanEvent {
  id: string;
  docId: string;
  vendorId: string;
  timestamp: string;
  accessType: "QR_SCAN" | "PORTAL_HIT" | "GATE_CHECK" | "FIELD_AUDIT";
  deviceInfo: string;
  userAgentFull?: string;
  scannerAgent: string;
  location: string;
  statusReturned: "VERIFIED_COMPLIANT" | "PAYMENT_HOLD" | "EXPIRED_ACTION_REQ";
  failureReason?: string;
  clearanceNote?: string;
  ipAddress: string;
  checksum: string;
}

// In-memory store for newly logged runtime scan events
const runtimeScanLogs: VerificationScanEvent[] = [];

// Simulation State Machine Scenarios
export const SIMULATION_SCENARIOS = [
  {
    accessType: "QR_SCAN" as const,
    scannerAgent: "Field Auditor: M. Vance (Badge #TX-4821)",
    location: "Dallas Logistics Center · Gate 3 Inbound",
    deviceInfo: "Apple iPhone 16 Pro · iOS 18.2",
    userAgentFull: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
    ipPrefix: "198.51.100.42",
  },
  {
    accessType: "GATE_CHECK" as const,
    scannerAgent: "Receiving Inspector: D. Kowalski (Dock Ops)",
    location: "Chicago Warehouse Terminal · Dock Bay 14",
    deviceInfo: "Zebra TC58 Touch Computer · Android 14 Enterprise",
    userAgentFull: "Mozilla/5.0 (Linux; U; Android 14; TC58 Build/14.00.08-U00-STD-GMS) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.6613.88 Mobile Safari/537.36",
    ipPrefix: "198.51.100.89",
  },
  {
    accessType: "FIELD_AUDIT" as const,
    scannerAgent: "Safety Supervisor: T. Chen (OSHA Lead)",
    location: "Austin Construction Site #4 · Safety Trailer",
    deviceInfo: "Google Pixel 9 Pro · Android 15",
    userAgentFull: "Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro Build/AP3A.241005.015) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.39 Mobile Safari/537.36",
    ipPrefix: "203.0.113.15",
  },
  {
    accessType: "GATE_CHECK" as const,
    scannerAgent: "Intermodal Gate Marshall: J. Rivera",
    location: "Atlanta Intermodal Yard · Rail Security Checkpoint",
    deviceInfo: "Honeywell CT47 Rugged Mobile · Android 13 Enterprise",
    userAgentFull: "Mozilla/5.0 (Linux; U; Android 13; CT47 Build/HON-Android13-R02.04) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.182 Mobile Safari/537.36",
    ipPrefix: "192.0.2.77",
  },
  {
    accessType: "FIELD_AUDIT" as const,
    scannerAgent: "Compliance Risk Officer: S. Patel",
    location: "Regional AP Processing Hub · Vendor Intake Desk",
    deviceInfo: "Apple iPad Pro 11 · iPadOS 18.1 Safari",
    userAgentFull: "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    ipPrefix: "198.51.100.104",
  },
  {
    accessType: "PORTAL_HIT" as const,
    scannerAgent: "Automated AP Kiosk #2 (Self-Check Scanner)",
    location: "Los Angeles Distribution Center · Gate 1 Turnstile",
    deviceInfo: "Panasonic Toughbook G2 · Windows 11 Enterprise",
    userAgentFull: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0",
    ipPrefix: "203.0.113.88",
  },
];

let simulationIndex = 0;

/**
 * Returns deterministic verification logs combined with any runtime-generated scan events.
 */
export function getDocumentVerificationLogs(
  docId: string,
  vendorId: string
): VerificationScanEvent[] {
  const hash = generateVerificationHash(docId, vendorId);
  const now = Date.now();
  const payload = resolveVerifiedDocument(docId, vendorId);
  const baseMinutesAgo = [12, 85, 240, 720, 1440, 2880];

  const historicalLogs: VerificationScanEvent[] = [
    {
      id: `scan-${docId}-1`,
      docId,
      vendorId,
      timestamp: new Date(now - baseMinutesAgo[0] * 60 * 1000).toISOString(),
      accessType: "QR_SCAN",
      deviceInfo: "Apple iPhone 16 Pro · Mobile Safari 18.2",
      userAgentFull: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
      scannerAgent: "Field Auditor: M. Vance",
      location: "Dallas Logistics Center · Gate 3 Inbound",
      statusReturned: payload.isCompliant ? "VERIFIED_COMPLIANT" : "PAYMENT_HOLD",
      failureReason: payload.isCompliant
        ? undefined
        : `Policy lapsed past statutory audit window (${payload.expirationDate}). Disbursement release held.`,
      clearanceNote: payload.isCompliant
        ? `Statutory General Liability limits verified (${payload.generalLiabilityLimit}). Policy active through ${payload.expirationDate}.`
        : undefined,
      ipAddress: "198.51.100.42",
      checksum: hash,
    },
    {
      id: `scan-${docId}-2`,
      docId,
      vendorId,
      timestamp: new Date(now - baseMinutesAgo[1] * 60 * 1000).toISOString(),
      accessType: "GATE_CHECK",
      deviceInfo: "Zebra TC58 Touch Computer · Android 14 Enterprise",
      userAgentFull: "Mozilla/5.0 (Linux; U; Android 14; TC58 Build/14.00.08-U00-STD-GMS) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.6613.88 Mobile Safari/537.36",
      scannerAgent: "Receiving Inspector: D. Kowalski",
      location: "Chicago Warehouse Terminal · Dock Bay 14",
      statusReturned: payload.isCompliant ? "VERIFIED_COMPLIANT" : "PAYMENT_HOLD",
      failureReason: payload.isCompliant
        ? undefined
        : "Automatic AP payment freeze active. Renewal endorsement demanded prior to gate entry.",
      clearanceNote: payload.isCompliant
        ? "ACORD 25 Certificate authenticated against underwriter ledger. Dock intake authorized."
        : undefined,
      ipAddress: "198.51.100.89",
      checksum: hash,
    },
    {
      id: `scan-${docId}-3`,
      docId,
      vendorId,
      timestamp: new Date(now - baseMinutesAgo[2] * 60 * 1000).toISOString(),
      accessType: "PORTAL_HIT",
      deviceInfo: "Google Pixel 9 · Chrome Mobile 131",
      userAgentFull: "Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/AP3A.241005.015) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.39 Mobile Safari/537.36",
      scannerAgent: "Job Site Safety Supervisor: T. Chen",
      location: "Austin Construction Site #4 · Safety Trailer",
      statusReturned: "VERIFIED_COMPLIANT",
      clearanceNote: "Direct portal link verified by field safety supervisor. Standard clearance granted.",
      ipAddress: "203.0.113.15",
      checksum: hash,
    },
    {
      id: `scan-${docId}-4`,
      docId,
      vendorId,
      timestamp: new Date(now - baseMinutesAgo[3] * 60 * 1000).toISOString(),
      accessType: "FIELD_AUDIT",
      deviceInfo: "Apple iPad Pro 11 · Mobile Safari",
      userAgentFull: "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      scannerAgent: "Compliance Risk Officer: S. Patel",
      location: "Regional AP Hub · Vendor Onboarding Desk",
      statusReturned: "VERIFIED_COMPLIANT",
      clearanceNote: "Periodic underwriter risk inspection confirmed matching EIN/TIN tax records.",
      ipAddress: "198.51.100.104",
      checksum: hash,
    },
    {
      id: `scan-${docId}-5`,
      docId,
      vendorId,
      timestamp: new Date(now - baseMinutesAgo[4] * 60 * 1000).toISOString(),
      accessType: "QR_SCAN",
      deviceInfo: "Samsung Galaxy S24 Ultra · Samsung Internet",
      userAgentFull: "Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36",
      scannerAgent: "Dispatch Marshall: J. Rivera",
      location: "Atlanta Intermodal Yard · Security Checkpoint",
      statusReturned: "VERIFIED_COMPLIANT",
      clearanceNote: "Rail intermodal physical placard scan authenticated via high-res QR stamp.",
      ipAddress: "192.0.2.77",
      checksum: hash,
    },
  ];

  // Filter runtime events for this specific document
  const docRuntimeEvents = runtimeScanLogs.filter(
    (e) => e.docId === docId && e.vendorId === vendorId
  );

  return [...docRuntimeEvents, ...historicalLogs].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

/**
 * Logs a new verification scan event in memory.
 */
export function recordVerificationScan(
  docId: string,
  vendorId: string,
  accessType: VerificationScanEvent["accessType"] = "QR_SCAN",
  scannerAgent: string = "Mobile Camera Scanner",
  location: string = "Mobile Device Scan",
  deviceInfo?: string,
  userAgentFull?: string
): VerificationScanEvent {
  const hash = generateVerificationHash(docId, vendorId);
  const payload = resolveVerifiedDocument(docId, vendorId);

  const isCompliant = payload.isCompliant;
  const failureReason = isCompliant
    ? undefined
    : `Failed: Policy expiration (${payload.expirationDate}) or tax compliance defect active. Automatic AP disbursement hold enforced.`;
  const clearanceNote = isCompliant
    ? `Passed: Statutory coverage limit of ${payload.generalLiabilityLimit} certified. Disbursements approved.`
    : undefined;

  const newEvent: VerificationScanEvent = {
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docId,
    vendorId,
    timestamp: new Date().toISOString(),
    accessType,
    deviceInfo: deviceInfo || (typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 48) : "Mobile Client"),
    userAgentFull: userAgentFull || (typeof navigator !== "undefined" ? navigator.userAgent : undefined),
    scannerAgent,
    location,
    statusReturned: isCompliant ? "VERIFIED_COMPLIANT" : "PAYMENT_HOLD",
    failureReason,
    clearanceNote,
    ipAddress: "198.51.100." + Math.floor(Math.random() * 200 + 10),
    checksum: hash,
  };

  runtimeScanLogs.unshift(newEvent);
  return newEvent;
}

/**
 * State machine: advances to the next simulated enterprise field checkpoint scenario.
 */
export function simulateNextFieldScan(docId: string, vendorId: string): VerificationScanEvent {
  const scenario = SIMULATION_SCENARIOS[simulationIndex % SIMULATION_SCENARIOS.length];
  simulationIndex += 1;

  return recordVerificationScan(
    docId,
    vendorId,
    scenario.accessType,
    scenario.scannerAgent,
    scenario.location,
    scenario.deviceInfo,
    scenario.userAgentFull
  );
}


