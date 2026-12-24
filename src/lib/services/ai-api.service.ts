import type { Anomaly, AnomalyCategoryInsight, Dataset, Message } from "@/lib/types";

export interface AnomalyServiceResult {
  status: "completed";
  datasetId: string;
  totalRecords: number;
  anomalyCount: number;
  normalCount: number;
  anomalyRate: number;
  engine: string;
  anomalies: Anomaly[];
  byCategory: AnomalyCategoryInsight[];
  notes: string[];
}

export interface PythonChatResult {
  ok: boolean;
  answer: string;
  provider?: "gemini" | "python";
  aiMode?: "gemini" | "deterministic" | "deterministic_fallback";
  warning?: string;
  sourceDatasetId?: string | null;
  sourceDate?: string | null;
  steps?: string[];
}

export interface PythonForecastResult {
  status: "completed" | "insufficient_data";
  message?: string;
  method?: string;
  observations: number;
  dateColumn?: string;
  valueColumn?: string;
  historical?: { date: string; actual: number }[];
  forecast?: { date: string; predicted: number; lower: number; upper: number }[];
  disclaimer?: string;
}

export interface OcrResult {
  status: "completed";
  engine: string;
  text: string;
  pages: { page: number; text: string }[];
  fields: {
    invoiceNumber?: string | null;
    gstNumber?: string | null;
    invoiceDate?: string | null;
    totalAmount?: number | null;
    subtotal?: number | null;
    taxAmount?: number | null;
    vendorCandidate?: string | null;
  };
  confidence: number;
  reviewRequired: boolean;
  reviewMessage: string;
}

const API_TIMEOUTS = {
  anomaly: 160_000,
  chat: 90_000,
  forecast: 90_000,
  ocr: 130_000,
} as const;

async function postJson<T>(path: string, body: unknown, timeoutMs = 90_000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = typeof payload.detail === "string"
        ? payload.detail
        : `BizMind local API returned HTTP ${response.status}.`;
      throw new Error(detail);
    }
    return payload as T;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`The ${path} request timed out after ${Math.round(timeoutMs / 1000)} seconds. Check that the Python backend is running and inspect its terminal for errors.`);
    }
    if (error instanceof TypeError) {
      throw new Error(`Could not reach the BizMind application API at ${path}. Confirm the frontend is running, then try again. Browser network detail: ${error.message}`);
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

function serializableDataset(dataset: Dataset) {
  return {
    id: dataset.id,
    workspaceId: dataset.workspaceId,
    fileName: dataset.fileName,
    reportDate: dataset.reportDate ?? null,
    datasetType: dataset.datasetType ?? null,
    description: dataset.description ?? null,
    categoryColumn: dataset.categoryColumn ?? null,
    columnMappings: dataset.columnMappings ?? {},
    approvalLimit: dataset.approvalLimit ?? null,
    rows: dataset.rawRows ?? [],
  };
}

export async function checkPythonHealth() {
  const response = await fetch("/api/health", { method: "GET" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload.detail === "string" ? payload.detail : `Python service health check failed (${response.status}).`);
  }
  return payload as { status: string; features: Record<string, boolean> };
}

export async function runPythonAnomalyAnalysis(dataset: Dataset, history: Dataset[] = []) {
  const compatibleHistory = history
    .filter((item) => item.workspaceId === dataset.workspaceId && item.datasetType?.toLowerCase() === dataset.datasetType?.toLowerCase() && item.id !== dataset.id && item.rawRows?.length)
    .slice(0, 20);
  const historyRows = compatibleHistory.flatMap((item) => item.rawRows ?? []).slice(0, 50_000);
  return postJson<AnomalyServiceResult>("/api/anomaly", { ...serializableDataset(dataset), historyRows }, API_TIMEOUTS.anomaly);
}

export async function getPythonForecast(rows: Record<string, unknown>[], dateColumn: string, valueColumn: string, horizonDays: 30 | 60 | 90) {
  return postJson<PythonForecastResult>("/api/forecast", { rows, dateColumn, valueColumn, horizonDays }, API_TIMEOUTS.forecast);
}

export async function askPythonAssistant(question: string, workspaceId: string, datasets: Dataset[], activeDatasetId?: string, history: Message[] = []) {
  const serialized = datasets
    .filter((dataset) => dataset.workspaceId === workspaceId && dataset.rawRows?.length)
    .slice(0, 30)
    .map(serializableDataset);
  const safeHistory = history.slice(-8).map((message) => ({ role: message.role, content: message.content.slice(0, 1200) }));
  return postJson<PythonChatResult>("/api/chat", { workspaceId, question, activeDatasetId: activeDatasetId ?? null, datasets: serialized, history: safeHistory }, API_TIMEOUTS.chat);
}

export async function extractDocumentWithOcr(file: File) {
  const form = new FormData();
  form.append("file", file);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_TIMEOUTS.ocr);
  try {
    const response = await fetch("/api/upload", { method: "POST", body: form, signal: controller.signal });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof payload.detail === "string" ? payload.detail : `OCR service returned ${response.status}.`);
    return payload as OcrResult;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("The OCR request timed out. Check that FastAPI and the Tesseract executable are running.");
    if (error instanceof TypeError) throw new Error(`Could not reach the BizMind OCR API. ${error.message}`);
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

export function getPythonServiceBaseUrl() {
  return "same-origin /api proxy → http://127.0.0.1:8000";
}
