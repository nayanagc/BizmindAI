import type { Invoice } from "@/lib/types";
import { uid } from "./analysis.service";

/**
 * Convert OCR values that a user has reviewed and approved into an invoice.
 * Extraction itself is performed by the local FastAPI + Tesseract service.
 * This helper intentionally has no demo/random extraction behaviour.
 */
export interface VerifiedInvoiceFields {
  number: string;
  party: string;
  gst?: string;
  date: string;
  dueDate?: string;
  subtotal?: number;
  tax?: number;
  discount?: number;
  total: number;
}

export function extractionToInvoice(fields: VerifiedInvoiceFields, workspaceId: string): Invoice {
  if (!fields.number.trim() || !fields.party.trim() || !fields.date || !Number.isFinite(fields.total)) {
    throw new Error("Invoice number, vendor/customer, date and a valid total are required after OCR review.");
  }
  return {
    id: uid("inv"),
    workspaceId,
    number: fields.number.trim(),
    party: fields.party.trim(),
    direction: "Payable",
    gst: fields.gst?.trim() ?? "",
    date: fields.date,
    dueDate: fields.dueDate || fields.date,
    subtotal: fields.subtotal ?? fields.total,
    tax: fields.tax ?? 0,
    discount: fields.discount ?? 0,
    total: fields.total,
    status: "Pending",
    ocr: "Review",
  };
}
