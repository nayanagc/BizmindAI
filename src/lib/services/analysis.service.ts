import type { Analysis, Dataset, DatasetColumnMapping, KpiSnapshot, ValidationIssue, ValidationResult } from "@/lib/types";
import { expenseBreakdown, kpis, monthly as baseMonthly, topCustomers, topVendors } from "@/lib/mock-data";

export const ACCEPTED_EXTENSIONS = [".csv", ".xls", ".xlsx", ".pdf", ".png", ".jpg", ".jpeg"];
export const MAX_FILE_MB = 25;
export const uid = (prefix: string) => `${prefix}_${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;

export function fileKind(name: string): Dataset["fileType"] {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "csv") return "csv";
  if (ext === "xls" || ext === "xlsx") return "excel";
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg"].includes(ext ?? "")) return "image";
  return "other";
}

export function needsOcr(name: string) {
  return ["pdf", "image"].includes(fileKind(name));
}

export function validateFile(file: File) {
  const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
  const issues: ValidationIssue[] = [];
  if (!ACCEPTED_EXTENSIONS.includes(ext)) issues.push({ level: "error", field: "file", message: "Unsupported file type." });
  if (file.size > MAX_FILE_MB * 1024 * 1024) issues.push({ level: "error", field: "file", message: `File exceeds the ${MAX_FILE_MB}MB limit.` });
  if (file.size === 0) issues.push({ level: "error", field: "file", message: "The file appears to be empty." });
  return issues;
}

export function validateRows(rows: Record<string, unknown>[]): ValidationResult {
  const issues: ValidationIssue[] = [];
  const checkedRows = rows.length;
  if (!checkedRows) issues.push({ level: "error", field: "rows", message: "No data rows were found." });
  const headers = Object.keys(rows[0] ?? {});
  if (!headers.length) issues.push({ level: "error", field: "columns", message: "No columns were found." });
  const emptyRows = rows.reduce((count, row) => count + (Object.values(row).every((value) => value === null || value === undefined || String(value).trim() === "") ? 1 : 0), 0);
  if (emptyRows) issues.push({ level: "warning", field: "rows", message: `${emptyRows} empty row(s) were ignored during validation.`, rows: emptyRows });
  const duplicateHeaders = headers.filter((header, index) => headers.indexOf(header) !== index);
  if (duplicateHeaders.length) issues.push({ level: "warning", field: "columns", message: "Duplicate column names were detected. Rename them before mapping if they represent different fields." });
  return { ok: !issues.some((issue) => issue.level === "error"), checkedRows, issues };
}

export function validateDataset(_fileName: string, _sizeBytes: number): ValidationResult {
  return { ok: true, checkedRows: 0, issues: [] };
}

export const numberValue = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const accountingNegative = /^\(.*\)$/.test(trimmed);
    const cleaned = trimmed.replace(/[(),₹$€£%\s]/g, "").replace(/,/g, "");
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return null;
    return accountingNegative ? -n : n;
  }
  return null;
};

export const normalize = (s: string) => s.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");

export function numericFields(rows: Record<string, unknown>[]) {
  const headers = Object.keys(rows[0] ?? {});
  return headers.filter((header) => {
    if (/^(id|.*id|s ?no|serial|phone|mobile|pin|zip|postal|year|month|day|account ?number)$/i.test(normalize(header))) return false;
    const numericCount = rows.reduce((count, row) => count + (numberValue(row[header]) !== null ? 1 : 0), 0);
    return numericCount >= Math.max(1, Math.ceil(rows.length * 0.25));
  });
}

export function findField(rows: Record<string, unknown>[], patterns: RegExp[]) {
  const headers = Object.keys(rows[0] ?? {});
  return headers.find((header) => patterns.some((pattern) => pattern.test(normalize(header))));
}

function fieldScore(field: string) {
  const n = normalize(field);
  let score = 0;
  if (/^sales percentage$|^sell percentage$/.test(n)) score += 190;
  else if (/percentage|percent|%|rate/.test(n)) score += 170;
  if (/^qty sold$|^quantity sold$|^sold quantity$|^saled$/.test(n)) score += 165;
  else if (/sales|sale|sold|cases?|count|number/.test(n)) score += 145;
  if (/amount|money|value|revenue|total amount|price|debit|credit/.test(n)) score += 130;
  if (/marks?|score/.test(n)) score += 115;
  if (/remaining|balance|stock/.test(n)) score += 50;
  if (/id|serial|sno|roll|phone|pin|zip|code|date|time/.test(n)) score -= 120;
  return score;
}

function looksLikeSubjectMarks(rows: Record<string, unknown>[], categoryColumn: string | null | undefined, mappings?: DatasetColumnMapping) {
  if (!categoryColumn) return false;
  if (mappings?.subjectColumns?.length) return mappings.subjectColumns.some((field) => Object.keys(rows[0] ?? {}).includes(field));
  if (!/student|name|roll/.test(normalize(categoryColumn))) return false;
  const fields = numericFields(rows).filter((field) => !/id|serial|sno|roll|phone|code|year|month|date/i.test(field));
  if (fields.length < 2) return false;
  const values = fields.flatMap((field) => rows.map((row) => numberValue(row[field])).filter((value): value is number => value !== null));
  return values.length >= fields.length && values.every((value) => value >= 0 && value <= 100);
}

export function chooseMetricField(rows: Record<string, unknown>[], categoryColumn: string | null | undefined, question?: string, mappings?: DatasetColumnMapping) {
  const fields = numericFields(rows).filter((field) => !categoryColumn || normalize(field) !== normalize(categoryColumn));
  if (!fields.length) return null;
  const valid = (field?: string | null) => field && fields.includes(field) ? field : null;
  const q = normalize(question ?? "");
  if (/remaining|left|balance|stock/.test(q)) return valid(mappings?.remainingQuantity) ?? findField(rows, [/remaining/, /balance/, /stock/]) ?? null;
  if (/percentage|percent|rate|share/.test(q)) return valid(mappings?.percentage) ?? findField(rows, [/percentage/, /percent/, /rate/, /%/]) ?? null;
  if (/sales?|saled|sold|selling|quantity/.test(q)) return valid(mappings?.quantitySold) ?? findField(rows, [/quantity sold/, /qty sold/, /^sold$/, /sales?/, /selling/]) ?? valid(mappings?.primaryMetric) ?? null;
  if (/case|patient/.test(q)) return findField(rows, [/case/, /count/, /patient/]) ?? valid(mappings?.primaryMetric) ?? null;
  if (/mark|score/.test(q)) return valid(mappings?.percentage) ?? findField(rows, [/percentage/, /percent/, /mark/, /score/]) ?? null;
  if (/money|amount|transaction|value|debit|credit|cost|price/.test(q)) return valid(mappings?.amount) ?? findField(rows, [/amount/, /money/, /value/, /debit/, /credit/, /cost/, /price/, /total/]) ?? null;
  return valid(mappings?.primaryMetric) ?? valid(mappings?.quantitySold) ?? valid(mappings?.amount) ?? valid(mappings?.percentage) ?? [...fields].sort((a, b) => fieldScore(b) - fieldScore(a))[0] ?? null;
}

function derivedPercentageForRow(row: Record<string, unknown>, rows: Record<string, unknown>[], categoryColumn: string | null | undefined, mappings?: DatasetColumnMapping) {
  if (!looksLikeSubjectMarks(rows, categoryColumn, mappings)) return null;
  const fields = mappings?.subjectColumns?.length
    ? mappings.subjectColumns
    : numericFields(rows).filter((field) => !/id|serial|sno|roll|phone|code|year|month|date/i.test(field));
  const values = fields.map((field) => numberValue(row[field])).filter((value): value is number => value !== null && value >= 0);
  if (!values.length) return null;
  const maxMarks = mappings?.maximumMarks ? numberValue(row[mappings.maximumMarks]) : null;
  const denominator = maxMarks && maxMarks > 0 ? maxMarks : (values.every((v) => v <= 100) ? 100 * values.length : null);
  return denominator ? (values.reduce((a, b) => a + b, 0) / denominator) * 100 : values.reduce((a, b) => a + b, 0) / values.length;
}

export type CategoryAggregation = "sum" | "average" | "count";
function aggregationFor(metricField: string | null) {
  if (!metricField) return "count" as CategoryAggregation;
  return /percent|percentage|rate|marks?|score/.test(normalize(metricField)) ? "average" as CategoryAggregation : "sum" as CategoryAggregation;
}
function categoryMetricLabel(metricField: string | null, derived: boolean, mappings?: DatasetColumnMapping) {
  if (derived) return "Percentage";
  if (mappings?.quantitySold && metricField === mappings.quantitySold) return "Quantity Sold";
  if (!metricField) return "Records";
  return metricField.trim().replace(/\s+/g, " ");
}
function metricUnit(metricField: string | null, derived = false) {
  if (derived) return "percentage" as const;
  if (!metricField) return "count" as const;
  const n = normalize(metricField);
  if (/percent|percentage|margin|rate/.test(n)) return "percentage" as const;
  if (/amount|money|value|price|revenue|sales|saled|cost|expense|balance|debit|credit/.test(n)) return "amount" as const;
  return "count" as const;
}

export interface CategoryInsight { name: string; value: number; percentage: number; }

export function aggregateCategories(rows: Record<string, unknown>[], categoryColumn: string | null | undefined, metricField: string | null, _mappings?: DatasetColumnMapping): CategoryInsight[] {
  if (!categoryColumn || !rows.length) return [];
  const groups = new Map<string, { total: number; count: number }>();
  for (const row of rows) {
    const name = String(row[categoryColumn] ?? "").trim();
    if (!name) continue;
    const value = metricField ? numberValue(row[metricField]) ?? 0 : 1;
    const current = groups.get(name) ?? { total: 0, count: 0 };
    current.total += value;
    current.count += 1;
    groups.set(name, current);
  }
  const raw = [...groups.entries()].map(([name, item]) => ({ name, value: aggregationFor(metricField) === "average" ? item.total / item.count : item.total }));
  const total = raw.reduce((sum, item) => sum + item.value, 0);
  return raw.map((item) => ({ name: item.name, value: Number(item.value.toFixed(2)), percentage: metricUnit(metricField) === "percentage" ? Number(item.value.toFixed(2)) : total ? Number(((item.value / total) * 100).toFixed(2)) : 0 })).sort((a, b) => b.value - a.value).slice(0, 20);
}

function aggregateMappedCategories(rows: Record<string, unknown>[], categoryColumn: string | null, mappings: DatasetColumnMapping | undefined, metricField: string | null): CategoryInsight[] {
  if (!categoryColumn || !rows.length) return [];
  const inventoryMapping = Boolean(mappings?.quantitySold && mappings?.quantityPurchased);
  const bankTransactionMapping = Boolean(mappings?.debit && mappings?.credit);
  const derivedMarks = looksLikeSubjectMarks(rows, categoryColumn, mappings);
  const groups = new Map<string, { value: number; count: number; sold: number; purchased: number; percentageTotal: number }>();
  for (const row of rows) {
    const category = String(row[categoryColumn] ?? "").trim();
    if (!category) continue;
    const current = groups.get(category) ?? { value: 0, count: 0, sold: 0, purchased: 0, percentageTotal: 0 };
    current.count += 1;
    if (inventoryMapping) {
      current.sold += numberValue(row[mappings!.quantitySold!]) ?? 0;
      current.purchased += numberValue(row[mappings!.quantityPurchased!]) ?? 0;
      current.value = current.sold;
    } else if (bankTransactionMapping) {
      const debit = Math.abs(numberValue(row[mappings!.debit!]) ?? 0);
      const credit = Math.abs(numberValue(row[mappings!.credit!]) ?? 0);
      current.value += Math.max(debit, credit);
    } else if (derivedMarks) {
      current.percentageTotal += derivedPercentageForRow(row, rows, categoryColumn, mappings) ?? 0;
      current.value = current.percentageTotal / current.count;
    } else if (metricField) current.value += numberValue(row[metricField]) ?? 0;
    else current.value += 1;
    groups.set(category, current);
  }
  const entries = [...groups.entries()].map(([name, group]) => ({
    name,
    value: Number(group.value.toFixed(2)),
    percentage: inventoryMapping
      ? group.purchased > 0 ? Number(((group.sold / group.purchased) * 100).toFixed(2)) : 0
      : derivedMarks ? Number(group.value.toFixed(2))
      : metricUnit(metricField) === "percentage" ? Number(group.value.toFixed(2))
      : 0,
  }));
  if (!inventoryMapping && !derivedMarks && (bankTransactionMapping || metricUnit(metricField) !== "percentage")) {
    const total = entries.reduce((sum, item) => sum + item.value, 0);
    for (const entry of entries) entry.percentage = total ? Number(((entry.value / total) * 100).toFixed(2)) : 0;
  }
  return entries.sort((a, b) => b.value - a.value).slice(0, 20);
}

function aggregateParty(rows: Record<string, unknown>[], field: string, metricField: string | null, total: number) {
  const map = new Map<string, number>();
  for (const row of rows) {
    const name = String(row[field] ?? "").trim();
    if (!name) continue;
    const value = metricField ? numberValue(row[metricField]) ?? 0 : 1;
    map.set(name, (map.get(name) ?? 0) + value);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, value]) => ({ name, value, share: total ? Number(((value / total) * 100).toFixed(1)) : 0 }));
}

function financialKpis(rows: Record<string, unknown>[], mappings?: DatasetColumnMapping) {
  const mappedRevenue = mappings?.credit ?? (mappings?.amount && /sales|revenue|income|credit/i.test(mappings.amount) ? mappings.amount : null);
  const revenueField = mappedRevenue ?? findField(rows, [/revenue/, /^sales$/, /sales amount|total sales|sales value/, /^saled?$/, /^income$/, /credit/]);
  const expenseField = mappings?.debit ?? findField(rows, [/expense/, /cost/, /debit/]);
  if (!revenueField && !expenseField) return null;
  const revenue = rows.reduce((sum, row) => sum + (revenueField ? numberValue(row[revenueField]) ?? 0 : 0), 0);
  const expenses = rows.reduce((sum, row) => sum + (expenseField ? numberValue(row[expenseField]) ?? 0 : 0), 0);
  const hasBoth = Boolean(revenueField && expenseField);
  const profit = hasBoth ? revenue - expenses : 0;
  const cashFlow = hasBoth ? profit : 0;
  const margin = hasBoth && revenue ? (profit / revenue) * 100 : 0;
  return { revenue, expenses, profit, cashFlow, hasRevenue: Boolean(revenueField), hasExpenses: Boolean(expenseField), hasBoth, healthScore: hasBoth ? Math.round(Math.max(0, Math.min(100, 50 + margin))) : 0 };
}

function numericSummaries(rows: Record<string, unknown>[], categoryColumn: string | null | undefined) {
  return numericFields(rows).filter((field) => !categoryColumn || normalize(field) !== normalize(categoryColumn)).map((field) => {
    const values = rows.map((row) => numberValue(row[field])).filter((value): value is number => value !== null);
    if (!values.length) return null;
    const total = values.reduce((a, b) => a + b, 0);
    const isAverage = /percent|percentage|rate|marks?|score|temperature/i.test(normalize(field));
    return { field, value: Number((isAverage ? total / values.length : total).toFixed(2)), unit: metricUnit(field), label: field.trim() };
  }).filter((item): item is { field: string; value: number; unit: "count" | "amount" | "percentage"; label: string } => Boolean(item)).sort((a, b) => fieldScore(b.field) - fieldScore(a.field)).slice(0, 6);
}


export function inferColumnMappings(columns: string[]): DatasetColumnMapping {
  const find = (patterns: RegExp[]) => columns.find((column) => patterns.some((pattern) => pattern.test(normalize(column)))) ?? null;
  const category = find([/item|product|disease|student|customer|vendor|supplier|weather|condition|transaction|description|narration|category|place|city|location|name/]);
  const quantitySold = find([/quantity sold|qty sold|sold quantity|^sold$|^saled$/]);
  const quantityPurchased = find([/quantity purchased|qty purchased|purchased quantity|^purchased$/]);
  const percentage = find([/sales percentage|sell percentage|percentage|percent|rate|margin/]);
  const amount = find([/amount|money|value|revenue|sales amount|total amount|price|debit|credit/]);
  const primaryMetric = quantitySold ?? amount ?? percentage ?? columns.find((column) => /cases?|count|marks?|score|temperature/i.test(column)) ?? null;
  return {
    category,
    date: find([/date|timestamp|transaction time|created at/]),
    primaryMetric,
    percentage,
    amount,
    quantityPurchased,
    quantitySold,
    remainingQuantity: find([/remaining|stock left|closing stock|balance stock/]),
    debit: find([/debit|expense|cost|withdrawal/]),
    credit: find([/credit|deposit|income|revenue/]),
    vendor: find([/vendor|supplier|merchant|payee/]),
    customer: find([/customer|client|buyer/]),
    invoiceNumber: find([/invoice no|invoice number|invoice id|bill no|bill number/]),
    gstNumber: find([/gstin|gst number|gst no|tax id/]),
    weather: find([/weather|condition|climate/]),
    location: find([/place|city|location|district|area/]),
    createdBy: find([/created by|submitted by|maker/]),
    approvedBy: find([/approved by|authorised by|authorized by|checker/]),
    maximumMarks: find([/maximum marks|max marks|total marks|out of/]),
  };
}

export function analyzeDataset(dataset: Dataset, validation: ValidationResult): Analysis {
  const rows = dataset.rawRows ?? [];
  const mappings = dataset.columnMappings;
  const categoryColumn = dataset.categoryColumn ?? mappings?.category ?? null;
  const marksDerived = looksLikeSubjectMarks(rows, categoryColumn, mappings);
  const inventoryDerived = Boolean(mappings?.quantitySold && mappings?.quantityPurchased);
  const metricField = chooseMetricField(rows, categoryColumn, undefined, mappings);
  const categories = aggregateMappedCategories(rows, categoryColumn, mappings, metricField);
  const bankTransactionDerived = Boolean(mappings?.debit && mappings?.credit);
  const categoryUnit = inventoryDerived || marksDerived ? "percentage" : bankTransactionDerived ? "amount" : metricUnit(metricField);
  const metricLabel = inventoryDerived ? "Sales Percentage" : bankTransactionDerived ? "Transaction Value" : categoryMetricLabel(metricField, marksDerived, mappings);
  const primaryUnit = metricField ? metricUnit(metricField) : (marksDerived ? "percentage" : "count");
  const primaryLabel = metricField ? categoryMetricLabel(metricField, false, mappings) : (marksDerived ? "Average Percentage" : "Records");
  const financial = financialKpis(rows, mappings);
  const customerField = mappings?.customer ?? findField(rows, [/customer/, /client/, /buyer/]);
  const vendorField = mappings?.vendor ?? findField(rows, [/vendor/, /supplier/]);
  const topCust = customerField ? aggregateParty(rows, customerField, mappings?.amount ?? findField(rows, [/revenue/, /^sales$/, /amount/]), financial?.revenue ?? 0) : [];
  const topVend = vendorField ? aggregateParty(rows, vendorField, mappings?.debit ?? findField(rows, [/expense/, /cost/, /debit/, /amount/]), financial?.expenses ?? 0) : [];

  const k: KpiSnapshot = {
    revenue: financial?.revenue ?? 0, expenses: financial?.expenses ?? 0, profit: financial?.profit ?? 0,
    cashFlow: financial?.cashFlow ?? 0, healthScore: financial?.healthScore ?? 0, riskScore: 0, fraudScore: 0,
    forecastRevenue: 0, transactions: rows.length, invoices: 0,
    customers: customerField ? new Set(rows.map((row) => String(row[customerField] ?? "").trim()).filter(Boolean)).size : 0,
    vendors: vendorField ? new Set(rows.map((row) => String(row[vendorField] ?? "").trim()).filter(Boolean)).size : 0,
  };
  const month = dataset.reportDate ? new Date(`${dataset.reportDate}T00:00:00`).toLocaleString("en-IN", { month: "short", year: "2-digit" }) : "Current";
  const monthly = financial?.hasBoth ? [{ month, revenue: Math.round(financial.revenue), expenses: Math.round(financial.expenses), profit: Math.round(financial.profit) }] : [];
  const topCategory = categories[0];
  const summary = topCategory
    ? `${dataset.fileName} contains ${rows.length.toLocaleString("en-IN")} records. ${topCategory.name} is highest by ${metricLabel.toLowerCase()} (${(inventoryDerived || marksDerived || categoryUnit === "percentage" ? topCategory.percentage : topCategory.value).toLocaleString("en-IN")}${categoryUnit === "percentage" ? "%" : ""}).`
    : `${dataset.fileName} contains ${rows.length.toLocaleString("en-IN")} records. No category comparison could be calculated from the configured fields.`;
  const summaries = numericSummaries(rows, categoryColumn);
  const primary = metricField ? summaries.find((item) => item.field === metricField) : null;
  return {
    id: uid("anl"), workspaceId: dataset.workspaceId, datasetId: dataset.id, fileName: dataset.fileName,
    createdAt: new Date().toISOString(), state: "Completed", sample: false, validation, kpis: k, monthly,
    categories: categories.map((item) => ({ name: item.name, value: item.value })), topCustomers: topCust, topVendors: topVend,
    anomalies: [], recommendations: topCategory ? [`${topCategory.name} is the leading category by ${metricLabel.toLowerCase()}.`, "Review the dataset's anomaly panel after the local Python analysis service has run."] : [],
    summary, datasetType: dataset.datasetType, reportDate: dataset.reportDate, categoryColumn,
    categoryMetric: metricLabel, categoryMetricUnit: categoryUnit, categoryInsights: categories, availableFields: Object.keys(rows[0] ?? {}),
    primaryMetric: primary?.field ?? metricField, primaryMetricLabel: primaryLabel, primaryMetricUnit: primaryUnit, numericSummaries: summaries,
    anomalyStatus: "not_run", anomalyCount: 0, normalCount: 0, anomalyNotes: [],
  };
}

/** Demo-only sample analysis. It never runs for a real uploaded dataset. */
export function sampleAnalysis(workspaceId: string): Analysis {
  const totalExpense = expenseBreakdown.reduce((a, b) => a + b.value, 0);
  return {
    id: "anl_sample", workspaceId, datasetId: "ds_sample", fileName: "sample_business_ledger_FY26.csv", createdAt: new Date(Date.now() - 86_400_000).toISOString(), state: "Completed", sample: true,
    validation: { ok: true, checkedRows: 852, issues: [] },
    kpis: { revenue: kpis.revenue, expenses: kpis.expenses, profit: kpis.netProfit, cashFlow: Math.round(kpis.netProfit * 0.86), healthScore: kpis.healthScore, riskScore: 38, fraudScore: 27, forecastRevenue: Math.round(kpis.revenue * 1.08), transactions: 852, invoices: 96, customers: kpis.customers, vendors: kpis.vendors },
    monthly: baseMonthly, categories: expenseBreakdown.map((c) => ({ name: c.name, value: Math.round((c.value / totalExpense) * kpis.expenses) })), topCustomers, topVendors,
    anomalies: [{ id: "anm_s1", title: "Demo anomaly", detail: "Sample data only", severity: "Medium", amount: 0 }], recommendations: ["This is demo data. Upload your own dataset to generate live insights."], summary: "This workspace is a demo and its data is intentionally sample data.", datasetType: "Demo", reportDate: new Date().toISOString().slice(0, 10), categoryColumn: "Category", categoryMetric: "Amount", categoryMetricUnit: "amount", categoryInsights: [], availableFields: [], primaryMetric: null, primaryMetricLabel: "Revenue", primaryMetricUnit: "amount", numericSummaries: [], anomalyStatus: "completed", anomalyCount: 1, normalCount: 851, anomalyRate: 0.12, anomalyEngine: "Demo sample only", anomalyByCategory: [{ name: "Demo", total: 852, flagged: 1, normal: 851, rate: 0.12 }],
  };
}

export interface ForecastResult { horizon: 30 | 60 | 90; revenue: number; expenses: number; cashFlow: number; confidence: number; trend: "Up" | "Flat" | "Down"; months: number; series: { day: string; predicted: number; upper: number; lower: number; actual?: number }[]; drivers: { label: string; weight: number }[]; insufficient: boolean; }

export function buildForecast(analysis: Analysis, horizon: 30 | 60 | 90): ForecastResult {
  const hist = analysis.monthly;
  // Do not create a future forecast from one upload or an insufficient time series.
  if (hist.length < 3) return { horizon, revenue: 0, expenses: 0, cashFlow: 0, confidence: 0, trend: "Flat", months: hist.length, series: [], drivers: [], insufficient: true };
  const rev = hist.map((item) => item.revenue), exp = hist.map((item) => item.expenses), lastRev = rev.at(-1)!, lastExp = exp.at(-1)!;
  const slope = (values: number[]) => { const n = values.length, meanX = (n - 1) / 2, meanY = values.reduce((a, b) => a + b, 0) / n; let numerator = 0, denominator = 0; values.forEach((value, index) => { numerator += (index - meanX) * (value - meanY); denominator += (index - meanX) ** 2; }); return denominator ? numerator / denominator : 0; };
  const revSlope = slope(rev), expSlope = slope(exp);
  const mean = rev.reduce((a, b) => a + b, 0) / rev.length, variance = rev.reduce((a, b) => a + (b - mean) ** 2, 0) / rev.length, cv = mean ? Math.sqrt(variance) / Math.abs(mean) : 0.2;
  const confidence = Math.max(45, Math.min(94, Math.round(94 - cv * 120)));
  const series = hist.map((item) => ({ day: item.month, predicted: item.revenue, actual: item.revenue, upper: item.revenue, lower: item.revenue }));
  let revenue = 0, expenses = 0;
  for (let index = 1; index <= horizon / 30; index++) { const r = Math.max(0, Math.round(lastRev + revSlope * index * (0.85 ** index))), e = Math.max(0, Math.round(lastExp + expSlope * index * (0.85 ** index))); revenue += r; expenses += e; const spread = Math.round(r * (cv * 0.9 + 0.04 * index)); series.push({ day: `+${index * 30}d`, predicted: r, upper: r + spread, lower: Math.max(0, r - spread) }); }
  return { horizon, revenue, expenses, cashFlow: revenue - expenses, confidence, trend: revSlope > 1.5 ? "Up" : revSlope < -1.5 ? "Down" : "Flat", months: hist.length, series, drivers: [{ label: "Observed data trend", weight: 60 }, { label: "Observed volatility", weight: Math.round(Math.min(40, cv * 100)) }], insufficient: false };
}
