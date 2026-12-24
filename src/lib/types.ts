/**
 * Domain models for BizMind AI.
 *
 * These interfaces are the browser-first domain models for the standalone build.
 * IndexedDB is the current persistence layer; future services can consume these models
 * without requiring a data-model rewrite in the UI.
 * Every entity carries an `id` and, where relevant, a `workspaceId` so data
 * isolation per workspace is enforceable end-to-end.
 */

export type ID = string;

export type Role = "Admin";

export interface User {
  id: ID;
  name: string;
  email: string;
  role: Role;
  workspaceId: ID;
  demo?: boolean | undefined;
}

export interface Workspace {
  id: ID;
  name: string;
  ownerId: ID;
  currency: "INR";
  createdAt: string;
  demo?: boolean | undefined;
}

export type AnalysisState =
  | "Uploaded"
  | "Validating"
  | "Validation Failed"
  | "Ready for Analysis"
  | "Analyzing"
  | "Completed"
  | "Failed";

export interface ValidationIssue {
  level: "error" | "warning";
  field: string;
  message: string;
  rows?: number | undefined;
}

export interface ValidationResult {
  ok: boolean;
  checkedRows: number;
  issues: ValidationIssue[];
}

export interface DatasetColumnMapping {
  category?: string | null;
  date?: string | null;
  primaryMetric?: string | null;
  percentage?: string | null;
  amount?: string | null;
  quantityPurchased?: string | null;
  quantitySold?: string | null;
  remainingQuantity?: string | null;
  debit?: string | null;
  credit?: string | null;
  vendor?: string | null;
  customer?: string | null;
  invoiceNumber?: string | null;
  gstNumber?: string | null;
  weather?: string | null;
  location?: string | null;
  employee?: string | null;
  createdBy?: string | null;
  approvedBy?: string | null;
  subjectColumns?: string[];
  maximumMarks?: string | null;
}

export interface DatasetTypeConfig {
  id: ID;
  workspaceId: ID;
  name: string;
  description: string;
  categoryColumn: string | null;
  columnMappings?: DatasetColumnMapping;
  approvalLimit?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Dataset {
  id: ID;
  workspaceId: ID;
  fileName: string;
  fileType: "csv" | "excel" | "pdf" | "image" | "other";
  sizeBytes: number;
  uploadedAt: string;
  rows: number;
  reportDate?: string;
  datasetType?: string;
  description?: string;
  detectedColumns?: string[];
  categoryColumn?: string | null;
  rawRows?: Record<string, unknown>[];
  columnMappings?: DatasetColumnMapping;
  approvalLimit?: number | null;
  validationStatus?: "passed" | "warning" | "failed";
  processingStatus?: "completed" | "manual_review" | "failed";
  analysisStatus?: "completed" | "pending" | "failed";
  /** Original browser file retained as a Blob in IndexedDB for local re-download. */
  originalFile?: Blob;
  processingSource?: "browser" | "fastapi" | "ocr";
  ocrText?: string;
}

export interface KpiSnapshot {
  revenue: number;
  expenses: number;
  profit: number;
  cashFlow: number;
  healthScore: number;
  riskScore: number;
  fraudScore: number;
  forecastRevenue: number;
  transactions: number;
  invoices: number;
  customers: number;
  vendors: number;
}

export interface Anomaly {
  id: ID;
  title: string;
  detail: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  amount?: number | undefined;
  rowIndex?: number;
  category?: string;
  field?: string;
  value?: number | string;
  method?: string;
  reasons?: string[];
}

export interface AnomalyCategoryInsight {
  name: string;
  total: number;
  flagged: number;
  normal: number;
  rate: number;
}


export interface Analysis {
  id: ID;
  workspaceId: ID;
  datasetId: ID;
  fileName: string;
  createdAt: string;
  state: AnalysisState;
  sample: boolean;
  validation: ValidationResult;
  kpis: KpiSnapshot;
  monthly: { month: string; revenue: number; expenses: number; profit: number }[];
  categories: { name: string; value: number }[];
  topCustomers: { name: string; value: number; share: number }[];
  topVendors: { name: string; value: number; share: number }[];
  anomalies: Anomaly[];
  recommendations: string[];
  summary: string;
  reportId?: ID | undefined;
  datasetType?: string;
  reportDate?: string;
  categoryColumn?: string | null;
  categoryMetric?: string;
  categoryMetricUnit?: "count" | "amount" | "percentage";
  categoryInsights?: { name: string; value: number; percentage: number }[];
  availableFields?: string[];
  primaryMetric?: string | null;
  primaryMetricLabel?: string;
  primaryMetricUnit?: "count" | "amount" | "percentage";
  numericSummaries?: { field: string; value: number; unit: "count" | "amount" | "percentage"; label: string }[];
  anomalyStatus?: "completed" | "unavailable" | "not_run";
  anomalyCount?: number;
  normalCount?: number;
  anomalyRate?: number;
  anomalyEngine?: string;
  anomalyByCategory?: AnomalyCategoryInsight[];
  anomalyNotes?: string[];
}

export interface Transaction {
  id: ID;
  workspaceId: ID;
  analysisId?: ID | undefined;
  date: string;
  party: string;
  category: string;
  type: "Credit" | "Debit";
  amount: number;
  status: "Completed" | "Pending" | "Flagged" | "Failed";
  risk: "Low" | "Medium" | "High";
}

export interface InvoiceItem {
  description: string;
  qty: number;
  rate: number;
}

export interface Invoice {
  id: ID;
  workspaceId: ID;
  number: string;
  party: string;
  direction: "Payable" | "Receivable";
  gst: string;
  date: string;
  dueDate: string;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  status: "Paid" | "Pending" | "Overdue" | "Partially Paid";
  ocr: "Extracted" | "Queued" | "Review" | "Manual";
  items?: InvoiceItem[] | undefined;
}

export interface Customer {
  id: ID;
  workspaceId: ID;
  name: string;
  revenue: number;
  transactions: number;
  outstanding: number;
  risk: "Low" | "Medium" | "High";
  lastActivity: string;
}

export interface Vendor {
  id: ID;
  workspaceId: ID;
  name: string;
  spend: number;
  transactions: number;
  outstanding: number;
  paymentTerms: string;
  risk: "Low" | "Medium" | "High";
  lastActivity: string;
}

export interface ForecastPoint {
  day: string;
  actual?: number | undefined;
  predicted: number;
  upper: number;
  lower: number;
}

export interface Forecast {
  id: ID;
  workspaceId: ID;
  analysisId?: ID | undefined;
  horizonDays: 30 | 60 | 90;
  revenue: number;
  expenses: number;
  profit: number;
  confidence: number;
  trend: "Up" | "Flat" | "Down";
  series: ForecastPoint[];
}

export interface FraudResult {
  id: ID;
  workspaceId: ID;
  analysisId?: ID | undefined;
  fraudScore: number;
  riskScore: number;
  anomalies: Anomaly[];
  status: "Open" | "Investigating" | "Resolved";
}

export interface BusinessReport {
  id: ID;
  workspaceId: ID;
  analysisId: ID;
  title: string;
  createdAt: string;
  period: string;
  sections: { heading: string; body: string }[];
}

export interface Message {
  id: ID;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface Conversation {
  id: ID;
  workspaceId: ID;
  title: string;
  createdAt: string;
  updatedAt: string;
  analysisId?: ID | undefined;
  messages: Message[];
}

export type NotificationKind =
  | "Analysis"
  | "Report"
  | "Fraud"
  | "Validation"
  | "Forecast"
  | "AI Insight";

export interface AppNotification {
  id: ID;
  workspaceId: ID;
  kind: NotificationKind;
  title: string;
  detail?: string | undefined;
  createdAt: string;
  read: boolean;
  href?: string | undefined;
}
