export type ComplianceStatus =
  | "VERIFIED"
  | "COMPLIANT"
  | "EXPIRING_SOON"
  | "EXPIRED"
  | "INCOMPLETE"
  | "ACTION_REQUIRED";

export interface ExtractedData {
  vendorName?: string;
  taxIdOrEin?: string;
  expirationDate?: string;
  coverageAmount?: number;
  coverageLabel?: string;
  isSigned?: boolean;
  missingFields?: string[];
  confidenceScore?: number;
}

export interface Document {
  id: string;
  type: "W9" | "COI" | "INVOICE" | "OTHER";
  fileName: string;
  fileUrl?: string;
  extractedData: ExtractedData;
  status: ComplianceStatus;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  event: string;
  actor: string;
  detail: string;
  severity?: "INFO" | "WARN" | "CRITICAL" | "SUCCESS";
}

export interface Vendor {
  id: string;
  name: string;
  contactEmail: string;
  paymentTerms: string;
  paymentStatus: "ACTIVE" | "HOLD";
  complianceStatus: ComplianceStatus;
  documents: Document[];
  auditLogs: AuditLog[];
  type?: string;
  status?: ComplianceStatus;
  createdAt?: string;
  updatedAt?: string;
  archived?: boolean;
}

export interface BatchScannedResult {
  fileName: string;
  vendorName: string;
  docType: "COI" | "W9" | "INVOICE" | "OTHER" | "UNRECOGNIZED";
  details: string;
  coiCoverage: string;
  coverageAmount: number;
  expirationDate: string;
  taxIdOrEin: string;
  isSigned: boolean;
  status: "VERIFIED" | "EXPIRED" | "INCOMPLETE" | "REJECTED";
  statusNote: string;
  actionRequired: boolean;
  isExistingVendor: boolean;
  confidenceScore?: number;
  refusalCategory?: string;
  refusalReason?: string;
  demandAction?: string;
}

export interface AppNotification {
  id: string;
  type: "success" | "warning" | "error" | "info";
  title: string;
  message: string;
  timestamp: string;
  badge?: string;
  actionLabel?: string;
  onAction?: () => void;
  vendorId?: string;
  repeatCount?: number;
  durationMs?: number;
  lastUpdatedAt?: number;
}

export type FilterType = "ALL" | "ACTION" | "HOLD" | "EXPIRING" | "COMPLIANT";

export type VendorSortKey = "name" | "complianceStatus" | "expirationDate";

export type SortDirection = "asc" | "desc";

export interface VendorSortConfig {
  key: VendorSortKey;
  direction: SortDirection;
}

export interface RecentSearchItem {
  query: string;
  count: number;
}
