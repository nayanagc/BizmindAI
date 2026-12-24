import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { CalendarDays, UploadCloud, FileSpreadsheet, FileText, ImageIcon, CheckCircle2, X, Loader2, AlertTriangle, Sparkles, Database, Download, RefreshCw, Settings2, FileCheck2 } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/lib/hooks";
import { commitAnalysis, saveDatasetType, useWorkspace } from "@/lib/workspace-store";
import { ACCEPTED_EXTENSIONS, MAX_FILE_MB, analyzeDataset, fileKind, inferColumnMappings, uid, validateFile, validateRows } from "@/lib/services/analysis.service";
import { extractDocumentWithOcr, runPythonAnomalyAnalysis, type OcrResult } from "@/lib/services/ai-api.service";
import type { Dataset, DatasetColumnMapping, DatasetTypeConfig } from "@/lib/types";

export const Route = createFileRoute("/upload")({
  head: () => ({ meta: [{ title: "Upload Center — BizMind AI" }] }),
  component: UploadPage,
});

type PendingFile = {
  id: string;
  file: File;
  rows: Record<string, unknown>[];
  columns: string[];
  validation: ReturnType<typeof validateRows>;
  ocr?: OcrResult;
};

type MappingRole = Exclude<keyof DatasetColumnMapping, "subjectColumns">;
const MAPPING_ROLES: { key: MappingRole; label: string }[] = [
  { key: "date", label: "Date / timestamp" },
  { key: "primaryMetric", label: "Primary measure" },
  { key: "amount", label: "Amount / money" },
  { key: "percentage", label: "Percentage / rate" },
  { key: "quantityPurchased", label: "Quantity purchased" },
  { key: "quantitySold", label: "Quantity sold" },
  { key: "remainingQuantity", label: "Remaining / stock" },
  { key: "debit", label: "Debit / expenses" },
  { key: "credit", label: "Credit / income" },
  { key: "vendor", label: "Vendor / supplier" },
  { key: "customer", label: "Customer / buyer" },
  { key: "invoiceNumber", label: "Invoice number" },
  { key: "gstNumber", label: "GST number" },
  { key: "weather", label: "Weather / condition" },
  { key: "location", label: "Location / place" },
  { key: "createdBy", label: "Created / submitted by" },
  { key: "approvedBy", label: "Approved by" },
  { key: "maximumMarks", label: "Maximum marks / denominator" },
];

const asDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const displayDate = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function uniqueHeaders(headers: string[]) {
  const seen = new Map<string, number>();
  return headers.map((raw, index) => {
    const base = raw.trim() || `Column ${index + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });
}

function excelDateToLocalKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function coerce(v: string): string | number {
  const cleaned = v.replace(/[₹$,%]/g, "").trim();
  const n = Number(cleaned.replace(/,/g, ""));
  return v.trim() !== "" && Number.isFinite(n) ? n : v.trim();
}

function csvFallback(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quote = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quote && text[i + 1] === '"') { cell += '"'; i++; }
      else quote = !quote;
    } else if (ch === "," && !quote) { row.push(cell); cell = ""; }
    else if ((ch === "\n" || ch === "\r") && !quote) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const headers = uniqueHeaders((rows.shift() ?? []).map((h) => h.trim()));
  return rows.filter((r) => r.some((v) => v.trim())).map((r) => Object.fromEntries(headers.map((h, i) => [h, coerce(r[i] ?? "")])));
}

function ocrRows(ocr: OcrResult) {
  const values: Record<string, unknown> = {
    "Invoice Number": ocr.fields.invoiceNumber ?? "",
    "GST Number": ocr.fields.gstNumber ?? "",
    "Invoice Date": ocr.fields.invoiceDate ?? "",
    "Total Amount": ocr.fields.totalAmount ?? "",
    Subtotal: ocr.fields.subtotal ?? "",
    "Tax Amount": ocr.fields.taxAmount ?? "",
    Vendor: ocr.fields.vendorCandidate ?? "",
    "OCR Confidence (%)": ocr.confidence,
  };
  return [values];
}

async function parseFile(file: File): Promise<{ rows: Record<string, unknown>[]; columns: string[]; ocr?: OcrResult }> {
  const kind = fileKind(file.name);
  if (kind === "csv") {
    const rows = csvFallback(await file.text());
    return { rows, columns: Object.keys(rows[0] ?? {}) };
  }
  if (kind === "excel") {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array", cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]!];
    if (!ws) throw new Error("The workbook does not contain a readable worksheet.");
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" }) as unknown[][];
    const headers = uniqueHeaders((matrix.shift() ?? []).map((h) => String(h ?? "")));
    const rows = matrix.filter((r) => r.some((v) => String(v ?? "").trim() !== "")).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] instanceof Date ? excelDateToLocalKey(r[i]!) : (typeof r[i] === "number" ? r[i] : coerce(String(r[i] ?? "")))])));
    return { rows, columns: headers };
  }
  if (kind === "pdf" || kind === "image") {
    const ocr = await extractDocumentWithOcr(file);
    const rows = ocrRows(ocr);
    return { rows, columns: Object.keys(rows[0] ?? {}), ocr };
  }
  throw new Error("This file type is not supported.");
}

function iconFor(name: string) {
  const kind = fileKind(name);
  if (kind === "csv" || kind === "excel") return FileSpreadsheet;
  if (kind === "pdf") return FileText;
  return ImageIcon;
}

function SelectMapping({ label, value, columns, onChange }: { label: string; value?: string | null; columns: string[]; onChange: (value: string | null) => void }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Select value={value || "__none__"} onValueChange={(next) => onChange(next === "__none__" ? null : next)}>
        <SelectTrigger className="h-9"><SelectValue placeholder="Not mapped" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">Not mapped</SelectItem>
          {columns.map((column) => <SelectItem value={column} key={column}>{column}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function UploadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { state, refresh, ready } = useWorkspace(user?.workspaceId, user?.demo === true);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [pending, setPending] = useState<PendingFile | null>(null);
  const [datasetType, setDatasetType] = useState("");
  const [newDatasetType, setNewDatasetType] = useState("");
  const [description, setDescription] = useState("");
  const [approvalLimit, setApprovalLimit] = useState("");
  const [categoryColumn, setCategoryColumn] = useState("");
  const [columnMappings, setColumnMappings] = useState<DatasetColumnMapping>({});
  const [processing, setProcessing] = useState(false);
  const [reprocessingDatasetId, setReprocessingDatasetId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const dateKey = asDateKey(selectedDate);
  const selectedDatasets = useMemo(() => (state?.datasets ?? []).filter((dataset) => dataset.reportDate === dateKey), [state?.datasets, dateKey]);
  const uploadedDates = useMemo(() => new Set((state?.datasets ?? []).map((dataset) => dataset.reportDate).filter(Boolean) as string[]), [state?.datasets]);
  const configs = state?.datasetTypes ?? [];

  const applyMapping = (role: MappingRole, value: string | null) => {
    setColumnMappings((current) => ({ ...current, [role]: value }));
  };

  const onTypeChange = (value: string) => {
    const config = configs.find((item) => item.name === value);
    setDatasetType(value);
    if (config) {
      setDescription(config.description);
      setApprovalLimit(config.approvalLimit ? String(config.approvalLimit) : "");
      setCategoryColumn(config.categoryColumn ?? "");
      setColumnMappings(config.columnMappings ?? {});
      setNewDatasetType("");
    }
  };

  const handleDateChange = (date: Date | undefined) => {
    if (!date) return;
    setSelectedDate(date);
    setPending(null);
    setDatasetType("");
    setNewDatasetType("");
    setDescription("");
    setApprovalLimit("");
    setCategoryColumn("");
    setColumnMappings({});
  };

  const handleFile = async (file: File) => {
    if (!user) return;
    const issues = validateFile(file);
    if (issues.length) { toast.error(issues[0]!.message); return; }
    try {
      const parsed = await parseFile(file);
      const validation = validateRows(parsed.rows);
      if (!validation.ok) { toast.error(validation.issues[0]?.message ?? "Unable to read dataset"); return; }
      if (parsed.ocr && !Object.values(parsed.ocr.fields).some((value) => value !== null && value !== undefined && value !== "")) {
        throw new Error("OCR did not extract recognisable invoice fields. Try a clearer document or enter the fields in a structured spreadsheet.");
      }
      const existingType = configs.find((item) => item.name.toLowerCase() === datasetType.trim().toLowerCase());
      const inferred = inferColumnMappings(parsed.columns);
      const savedMapping = existingType?.columnMappings ?? inferred;
      const savedCategory = existingType?.categoryColumn && parsed.columns.includes(existingType.categoryColumn) ? existingType.categoryColumn : (inferred.category ?? parsed.columns[0] ?? "");
      setPending({ id: uid("upl"), file, rows: parsed.rows, columns: parsed.columns, validation, ...(parsed.ocr ? { ocr: parsed.ocr } : {}) });
      setCategoryColumn(savedCategory);
      setColumnMappings({ ...inferred, ...savedMapping });
      if (existingType) {
        setDatasetType(existingType.name);
        setDescription(existingType.description);
        setApprovalLimit(existingType.approvalLimit ? String(existingType.approvalLimit) : "");
      }
      toast.success(`${file.name} loaded — ${validation.checkedRows.toLocaleString("en-IN")} row(s)`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to read the selected file.");
    }
  };

  const updateOcrValue = (field: string, value: string) => {
    setPending((current) => current ? { ...current, rows: current.rows.map((row, index) => index === 0 ? { ...row, [field]: value } : row) } : current);
  };

  const saveAndAnalyze = async () => {
    if (!user || !pending) return;
    const finalType = newDatasetType.trim() || datasetType.trim();
    if (!finalType) { toast.error("Enter or select a dataset type."); return; }
    if (!description.trim()) { toast.error("Add a description so BizMind knows how to interpret this data."); return; }
    const parsedApprovalLimit = approvalLimit.trim() ? Number(approvalLimit.replace(/[,₹\s]/g, "")) : undefined;
    if (approvalLimit.trim() && (!Number.isFinite(parsedApprovalLimit) || (parsedApprovalLimit ?? 0) <= 0)) { toast.error("Approval threshold must be a positive number."); return; }
    if (categoryColumn && !pending.columns.includes(categoryColumn)) { toast.error("Choose a category column from the uploaded file."); return; }
    const mappings = Object.fromEntries(Object.entries({ ...columnMappings, category: categoryColumn || null }).filter(([key, value]) => key === "subjectColumns" ? Array.isArray(value) : Boolean(value) && pending.columns.includes(String(value)))) as DatasetColumnMapping;
    mappings.subjectColumns = (columnMappings.subjectColumns ?? []).filter((field) => pending.columns.includes(field));
    setProcessing(true);
    try {
      await saveDatasetType(user.workspaceId, { name: finalType, description: description.trim(), categoryColumn: categoryColumn || null, columnMappings: mappings, approvalLimit: parsedApprovalLimit ?? null });
      const dataset: Dataset = {
        id: uid("ds"), workspaceId: user.workspaceId, fileName: pending.file.name, fileType: fileKind(pending.file.name), sizeBytes: pending.file.size,
        uploadedAt: new Date().toISOString(), rows: pending.rows.length, reportDate: dateKey, datasetType: finalType, description: description.trim(),
        detectedColumns: pending.columns, categoryColumn: categoryColumn || null, columnMappings: mappings, approvalLimit: parsedApprovalLimit ?? null, rawRows: pending.rows,
        validationStatus: pending.validation.issues.some((issue) => issue.level === "warning") ? "warning" : "passed", processingStatus: pending.ocr ? "manual_review" : "completed", analysisStatus: "completed",
        originalFile: pending.file, processingSource: pending.ocr ? "ocr" : "browser", ...(pending.ocr ? { ocrText: pending.ocr.text } : {}),
      };
      let analysis = analyzeDataset(dataset, pending.validation);
      let anomalyNotice = "";
      try {
        const anomaly = await runPythonAnomalyAnalysis(dataset, state?.datasets ?? []);
        analysis = {
          ...analysis,
          anomalies: anomaly.anomalies,
          anomalyStatus: "completed",
          anomalyCount: anomaly.anomalyCount,
          normalCount: anomaly.normalCount,
          anomalyRate: anomaly.anomalyRate,
          anomalyEngine: anomaly.engine,
          anomalyByCategory: anomaly.byCategory,
          anomalyNotes: anomaly.notes,
        };
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Unknown Python anomaly service error.";
        analysis = { ...analysis, anomalyStatus: "unavailable", anomalyNotes: [detail] };
        anomalyNotice = ` Python anomaly detection did not complete: ${detail} The dataset is saved; start/check the backend and use Run anomaly checks to retry.`;
      }
      await commitAnalysis(user.workspaceId, dataset, analysis);
      await refresh();
      setPending(null);
      setDatasetType(finalType);
      setNewDatasetType("");
      if (anomalyNotice) toast.warning(`${pending.file.name} saved and analysed. ${anomalyNotice}`);
      else toast.success(`${pending.file.name} saved, analysed and anomaly-scored for ${displayDate(dateKey)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save and analyse the dataset.");
    } finally {
      setProcessing(false);
    }
  };

  const rerunAnomalyAnalysis = async (dataset: Dataset) => {
    if (!user || !dataset.rawRows?.length || reprocessingDatasetId) return;
    setReprocessingDatasetId(dataset.id);
    try {
      const existing = state?.analyses.find((item) => item.datasetId === dataset.id);
      const base = existing ?? analyzeDataset(dataset, validateRows(dataset.rawRows));
      const result = await runPythonAnomalyAnalysis(dataset, state?.datasets ?? []);
      const updated = {
        ...base,
        anomalies: result.anomalies,
        anomalyStatus: "completed" as const,
        anomalyCount: result.anomalyCount,
        normalCount: result.normalCount,
        anomalyRate: result.anomalyRate,
        anomalyEngine: result.engine,
        anomalyByCategory: result.byCategory,
        anomalyNotes: result.notes,
      };
      await commitAnalysis(user.workspaceId, dataset, updated);
      await refresh();
      toast.success(`Anomaly analysis completed: ${result.anomalyCount} flagged of ${result.totalRecords} records (${result.anomalyRate.toFixed(2)}%).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Python anomaly analysis failed.");
    } finally {
      setReprocessingDatasetId(null);
    }
  };

  const downloadDataset = (dataset: Dataset) => {
    const rows = dataset.rawRows ?? [];
    if (!rows.length) return;
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Processed Data");
    XLSX.writeFile(workbook, `${dataset.fileName.replace(/\.[^.]+$/, "")}_processed.xlsx`);
  };

  if (!ready) return <AppShell title="Upload Center" description="Loading IndexedDB workspace…"><Progress value={60} /></AppShell>;

  return (
    <AppShell title="Upload Center" description="Choose a data date, upload a dataset, map its fields and analyse the actual records." backTo="/dashboard">
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Panel title="1. Select data date" subtitle="Green dates already contain data in this workspace.">
          <div className="rounded-2xl border border-border p-2">
            <Calendar mode="single" selected={selectedDate} onSelect={handleDateChange} modifiers={{ uploaded: (date) => uploadedDates.has(asDateKey(date)) }} modifiersClassNames={{ uploaded: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" }} className="w-full" />
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="size-4" /> Data date: <strong>{displayDate(dateKey)}</strong></div>
          {selectedDatasets.length > 0 && <div className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">{selectedDatasets.length} dataset(s) already uploaded on this date.</div>}
          <div className="mt-4 rounded-xl border border-border bg-muted/20 p-3 text-xs text-muted-foreground">The selected date is the dataset/report date. If a transaction date column is mapped, BizMind can also filter the rows by their internal dates.</div>
        </Panel>

        <div className="space-y-4">
          <Panel title="2. Upload dataset" subtitle="CSV, XLS and XLSX are parsed in the browser. PDF/image files use the local Tesseract OCR service.">
            <div
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files[0]; if (file) void handleFile(file); }}
              className={`glass flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-colors ${dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary"}`}
            >
              <span className="gradient-brand mb-4 flex size-12 items-center justify-center rounded-2xl"><UploadCloud className="size-6 text-brand-foreground" /></span>
              <p className="font-display text-lg font-semibold">Drop a file here or browse</p>
              <p className="mt-1 text-sm text-muted-foreground">CSV · XLS · XLSX · PDF · JPG · PNG · up to {MAX_FILE_MB} MB</p>
              <Button className="mt-5" type="button">Browse files</Button>
              <input ref={inputRef} type="file" accept={ACCEPTED_EXTENSIONS.join(",")} className="hidden" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void handleFile(file); }} />
            </div>

            {pending && <div className="mt-4 rounded-2xl border border-border bg-muted/30 p-4">
              <div className="flex items-center gap-3"><FileSpreadsheet className="size-5" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{pending.file.name}</p><p className="text-xs text-muted-foreground">{pending.rows.length.toLocaleString("en-IN")} row(s) · {pending.columns.length} column(s)</p></div><Badge variant="secondary">Ready to review</Badge><Button size="icon" variant="ghost" onClick={() => setPending(null)}><X className="size-4" /></Button></div>

              {pending.ocr && <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="flex items-center gap-2 text-sm font-medium"><FileCheck2 className="size-4 text-amber-600" /> OCR extraction requires human verification</div>
                <p className="mt-1 text-xs text-muted-foreground">Tesseract confidence: {pending.ocr.confidence.toFixed(1)}%. {pending.ocr.reviewMessage}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {pending.columns.filter((field) => field !== "OCR Confidence (%)").map((field) => <div key={field} className="space-y-1"><Label className="text-xs">{field}</Label><Input value={String(pending.rows[0]?.[field] ?? "")} onChange={(event) => updateOcrValue(field, event.target.value)} /></div>)}
                </div>
                <details className="mt-3"><summary className="cursor-pointer text-xs font-medium">View extracted OCR text</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-background p-3 text-xs text-muted-foreground">{pending.ocr.text}</pre></details>
              </div>}

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>3. Dataset type</Label>
                  <Select value={datasetType} onValueChange={onTypeChange}><SelectTrigger><SelectValue placeholder="Select a saved type" /></SelectTrigger><SelectContent>{configs.map((config: DatasetTypeConfig) => <SelectItem key={config.id} value={config.name}>{config.name}</SelectItem>)}</SelectContent></Select>
                  <div className="flex gap-2"><Input value={newDatasetType} onChange={(event) => setNewDatasetType(event.target.value)} placeholder="Create new type, e.g. Inventory" /><Button variant="outline" type="button" onClick={() => { const value = newDatasetType.trim(); if (!value) return; setDatasetType(value); const config = configs.find((item) => item.name.toLowerCase() === value.toLowerCase()); if (config) { setDescription(config.description); setCategoryColumn(config.categoryColumn ?? ""); setColumnMappings(config.columnMappings ?? {}); } }}>Use</Button></div>
                  <p className="text-xs text-muted-foreground">Configurations are saved separately for each workspace and reused on later dates.</p>
                </div>
                <div className="space-y-2"><Label>5. Category / grouping column</Label><Select value={categoryColumn || "__none__"} onValueChange={(value) => { const next = value === "__none__" ? "" : value; setCategoryColumn(next); applyMapping("category", next || null); }}><SelectTrigger><SelectValue placeholder="Choose category" /></SelectTrigger><SelectContent><SelectItem value="__none__">No Category Column</SelectItem>{pending.columns.map((column) => <SelectItem key={column} value={column}>{column}</SelectItem>)}</SelectContent></Select><p className="text-xs text-muted-foreground">Examples: item, student, disease, vendor, transaction or weather condition.</p></div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2"><div className="space-y-2"><Label>4. Describe this dataset</Label><Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Explain what the data represents, its units, and how the business uses it." /></div><div className="space-y-2"><Label>Optional approval threshold (₹)</Label><Input inputMode="decimal" value={approvalLimit} onChange={(event) => setApprovalLimit(event.target.value)} placeholder="e.g. 50000" /><p className="text-xs text-muted-foreground">Used only for possible split-payment checks when vendor, amount and date fields are mapped. Leave blank when no approval limit applies.</p></div></div>

              <details className="mt-4 rounded-xl border border-border p-3" open>
                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold"><Settings2 className="size-4" /> 6. Map business fields <span className="ml-auto text-xs font-normal text-muted-foreground">Auto-detected · editable</span></summary>
                <p className="mb-3 mt-2 text-xs text-muted-foreground">Mapping makes calculations and anomaly rules safer. Leave fields unmapped when they do not exist; do not map unrelated columns just to fill every field.</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {MAPPING_ROLES.map((role) => <SelectMapping key={role.key} label={role.label} value={columnMappings[role.key]} columns={pending.columns} onChange={(value) => applyMapping(role.key, value)} />)}
                </div>
                <div className="mt-4 rounded-lg bg-muted/30 p-3">
                  <Label className="text-xs">Subject score columns (school / exam datasets)</Label>
                  <p className="mb-2 mt-1 text-xs text-muted-foreground">Select the subject marks columns that should be used to calculate each student's percentage. Leave these unchecked for other dataset types.</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {pending.columns.filter((column) => column !== categoryColumn && !/id|roll|phone|date|year|month/i.test(column)).map((column) => <label key={column} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={(columnMappings.subjectColumns ?? []).includes(column)} onChange={(event) => setColumnMappings((current) => ({ ...current, subjectColumns: event.target.checked ? [...(current.subjectColumns ?? []), column] : (current.subjectColumns ?? []).filter((item) => item !== column) }))} />{column}</label>)}
                  </div>
                </div>
              </details>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{pending.columns.length} detected columns · {pending.validation.checkedRows.toLocaleString("en-IN")} rows validated</span><Button onClick={() => void saveAndAnalyze()} disabled={processing}>{processing ? <><Loader2 className="mr-2 size-4 animate-spin" /> Processing & analysing…</> : <><Sparkles className="mr-2 size-4" /> Save & Analyse</>}</Button></div>
            </div>}
          </Panel>

          <Panel title={`Datasets for ${displayDate(dateKey)}`} subtitle="Stored in this workspace's IndexedDB. Datasets remain separate even when they share a date.">
            {selectedDatasets.length === 0 ? <div className="py-10 text-center text-sm text-muted-foreground"><Database className="mx-auto mb-2 size-7" />No data uploaded for this date.</div> : <div className="space-y-3">{selectedDatasets.map((dataset) => { const Icon = iconFor(dataset.fileName); const analysis = state?.analyses.find((item) => item.datasetId === dataset.id); return <div key={dataset.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/40 p-3"><Icon className="size-5" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{dataset.datasetType ?? "Dataset"} · {dataset.fileName}</p><p className="text-xs text-muted-foreground">{dataset.rows.toLocaleString("en-IN")} rows · category: {dataset.categoryColumn || "none"} · {dataset.processingSource === "ocr" ? "OCR processed" : "table processed"}</p></div><Badge variant={analysis?.anomalyStatus === "completed" ? "secondary" : "outline"}>{analysis?.anomalyStatus === "completed" ? `${analysis.anomalyRate?.toFixed(2) ?? "0.00"}% anomaly` : "Anomaly analysis pending"}</Badge>{dataset.rawRows?.length ? <Button size="sm" variant="outline" onClick={() => downloadDataset(dataset)}><Download className="mr-1.5 size-4" />Excel</Button> : null}<Button size="sm" variant="outline" disabled={reprocessingDatasetId === dataset.id || Boolean(reprocessingDatasetId)} onClick={() => void rerunAnomalyAnalysis(dataset)}>{reprocessingDatasetId === dataset.id ? <><Loader2 className="mr-1.5 size-4 animate-spin" />Analysing</> : <><RefreshCw className="mr-1.5 size-4" />{analysis?.anomalyStatus === "completed" ? "Re-run checks" : "Run anomaly checks"}</>}</Button><Button size="sm" onClick={() => navigate({ to: "/analysis" })}>View analysis</Button></div>; })}</div>}
          </Panel>

          {pending && pending.validation.issues.length > 0 && <Panel title="Validation"><ul className="space-y-2 text-sm">{pending.validation.issues.map((issue, index) => <li key={index} className="flex gap-2"><AlertTriangle className="size-4 text-warning" />{issue.message}</li>)}</ul></Panel>}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><CheckCircle2 className="size-4 text-success" /> Real uploaded rows are persisted in IndexedDB. No synthetic data is added to a real workspace.<span className="ml-auto inline-flex items-center gap-1"><RefreshCw className="size-3.5" /> IndexedDB persistence</span></div>
        </div>
      </div>
    </AppShell>
  );
}
