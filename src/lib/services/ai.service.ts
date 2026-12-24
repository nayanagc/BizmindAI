import type { Analysis, Dataset, Message } from "@/lib/types";
import { aggregateCategories, chooseMetricField, findField, numberValue, normalize, numericFields } from "./analysis.service";

export interface ThinkingStep { label: string; ms: number; }
export interface AiAnswer { content: string; steps: ThinkingStep[]; suggestions: string[]; sourceDatasetId?: string; sourceDate?: string; }

const fieldsOf = (rows: Record<string, unknown>[]) => Object.keys(rows[0] ?? {});
const toDisplayNumber = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const qnorm = (v: unknown) => normalize(String(v ?? ""));
const rowValue = (row: Record<string, unknown>, field: string) => numberValue(row[field]) ?? 0;

function metricLabel(field: string | null, derived = false) {
  if (derived) return "percentage";
  if (!field) return "records";
  return field.trim().replace(/[_-]+/g, " ");
}

function metricUnit(field: string | null, derived = false) {
  if (derived) return "%";
  if (!field) return "";
  const n = qnorm(field);
  if (/percent|percentage|rate|margin/.test(n)) return "%";
  if (/amount|money|value|revenue|sales|saled|price|cost|expense|balance|debit|credit/.test(n)) return "";
  return "";
}

function parseDateFromQuestion(question: string): string | null {
  const q = question.trim();
  const iso = q.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, "0")}-${String(Number(iso[3])).padStart(2, "0")}`;

  const dmy = q.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](20\d{2})\b/);
  if (dmy) return `${dmy[3]}-${String(Number(dmy[2])).padStart(2, "0")}-${String(Number(dmy[1])).padStart(2, "0")}`;

  const monthNames = "january february march april may june july august september october november december".split(" ");
  const namedA = q.match(/\b(\d{1,2})(?:st|nd|rd|th)?[ ,\-]+([a-zA-Z]+)[ ,\-]+(20\d{2})\b/i);
  const namedB = q.match(/\b([a-zA-Z]+)[ ,\-]+(\d{1,2})(?:st|nd|rd|th)?[ ,\-]+(20\d{2})\b/i);
  const match = namedA ?? namedB;
  if (!match) return null;
  const day = Number(namedA ? match[1] : match[2]);
  const monthToken = (namedA ? match[2] : match[1]).toLowerCase();
  const year = Number(namedA ? match[3] : match[3]);
  const monthIndex = monthNames.findIndex((m) => m.startsWith(monthToken));
  if (monthIndex < 0 || !Number.isInteger(day) || day < 1 || day > 31) return null;
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateCellKey(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  const text = String(value ?? "").trim();
  const iso = text.match(/^(20\d{2})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, "0")}-${String(Number(iso[3])).padStart(2, "0")}`;
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})/);
  if (dmy) return `${dmy[3]}-${String(Number(dmy[2])).padStart(2, "0")}-${String(Number(dmy[1])).padStart(2, "0")}`;
  return null;
}

function hasRowsForDate(dataset: Dataset, requestedDate: string) {
  const rows = dataset.rawRows ?? [];
  const mapping = dataset.columnMappings?.date;
  const dateField = mapping && fieldsOf(rows).includes(mapping) ? mapping : findField(rows, [/date/, /timestamp/]);
  return Boolean(dateField && rows.some((row) => dateCellKey(row[dateField]) === requestedDate));
}

function scoreDataset(question: string, dataset: Dataset, activeDataset: Dataset | null) {
  const q = qnorm(question);
  const mappings = dataset.columnMappings ?? {};
  let score = activeDataset?.id === dataset.id ? 10 : 0;
  const typeDescription = qnorm(`${dataset.datasetType ?? ""} ${dataset.description ?? ""} ${dataset.categoryColumn ?? ""}`);
  if (dataset.datasetType && q.includes(qnorm(dataset.datasetType))) score += 35;
  if (/student|school|marks|score|exam/.test(q) && (/student|school|marks|exam/.test(typeDescription) || mappings.subjectColumns?.length)) score += 60;
  if (/item|product|stock|inventory|sold|sales/.test(q) && (/inventory|stock|item|shop/.test(typeDescription) || mappings.quantitySold || mappings.remainingQuantity)) score += 60;
  if (/disease|hospital|patient|cases/.test(q) && (/disease|hospital|patient/.test(typeDescription))) score += 60;
  if (/weather|whether|climate|location|place/.test(q) && (mappings.weather || /weather|climate/.test(typeDescription))) score += 60;
  if (/bank|transaction|debit|credit|payment/.test(q) && (/bank|statement|payment/.test(typeDescription) || mappings.debit || mappings.credit)) score += 60;
  if (dataset.description && q.split(/\s+/).some((word) => word.length > 4 && qnorm(dataset.description).includes(word))) score += 2;
  return score;
}

function selectDataset(question: string, activeDataset: Dataset | null, datasets: Dataset[]) {
  const clean = datasets.filter((d) => d.rawRows?.length);
  const requestedDate = parseDateFromQuestion(question);
  if (requestedDate) {
    const reportDateMatches = clean.filter((d) => d.reportDate === requestedDate);
    const matching = reportDateMatches.length ? reportDateMatches : clean.filter((d) => hasRowsForDate(d, requestedDate));
    if (matching.length) {
      const scored = matching.map((d) => ({ d, score: scoreDataset(question, d, activeDataset) }))
        .sort((a, b) => b.score - a.score || (b.d.uploadedAt > a.d.uploadedAt ? 1 : -1));
      return { dataset: scored[0]?.d ?? matching[0]!, requestedDate, dateFound: true };
    }
    return { dataset: activeDataset, requestedDate, dateFound: false };
  }
  const candidates = [...clean].sort((a, b) => scoreDataset(question, b, activeDataset) - scoreDataset(question, a, activeDataset));
  return { dataset: candidates[0] ?? activeDataset ?? null, requestedDate: null, dateFound: true };
}

function detectItem(question: string, rows: Record<string, unknown>[], categoryField: string) {
  const q = qnorm(question);
  const values = [...new Set(rows.map((r) => String(r[categoryField] ?? "").trim()).filter(Boolean))];
  return values.filter((v) => q.includes(qnorm(v))).sort((a, b) => b.length - a.length)[0];
}

function aggregateSpecific(rows: Record<string, unknown>[], categoryField: string, item: string, metricField: string | null) {
  const matches = rows.filter((r) => qnorm(r[categoryField]) === qnorm(item));
  if (!matches.length) return null;
  if (!metricField) return matches.length;
  const values = matches.map((r) => rowValue(r, metricField));
  const average = /percent|percentage|rate|marks?|score/.test(qnorm(metricField));
  return average ? values.reduce((a, b) => a + b, 0) / values.length : values.reduce((a, b) => a + b, 0);
}

function derivePercentageForCategory(rows: Record<string, unknown>[], categoryField: string, mappings: Dataset["columnMappings"]) {
  const available = fieldsOf(rows);
  const subjectFields = (mappings?.subjectColumns?.length
    ? mappings.subjectColumns
    : numericFields(rows).filter((field) => field !== mappings?.maximumMarks && !/id|serial|sno|roll|phone|year|month|date|percent|average|total/i.test(field)))
    .filter((field) => available.includes(field));
  if (!subjectFields.length) return [];
  const byStudent = new Map<string, { total: number; count: number }>();
  for (const row of rows) {
    const student = String(row[categoryField] ?? "").trim();
    if (!student) continue;
    const values = subjectFields.map((field) => numberValue(row[field])).filter((value): value is number => value !== null && value >= 0);
    if (!values.length) continue;
    const maximum = mappings?.maximumMarks ? numberValue(row[mappings.maximumMarks]) : null;
    const percent = maximum && maximum > 0
      ? values.reduce((a, b) => a + b, 0) / maximum * 100
      : values.every((value) => value <= 100) ? values.reduce((a, b) => a + b, 0) / values.length : null;
    if (percent === null) continue;
    const current = byStudent.get(student) ?? { total: 0, count: 0 };
    current.total += percent;
    current.count += 1;
    byStudent.set(student, current);
  }
  const result = [...byStudent.entries()].map(([name, value]) => ({ name, value: Number((value.total / value.count).toFixed(2)), percentage: Number((value.total / value.count).toFixed(2)) }));
  return result.sort((a, b) => b.value - a.value);
}

export function buildContext(analysis: Analysis | null, dataset: Dataset | null) {
  if (!analysis || !dataset) return "No dataset analysed yet.";
  const rows = dataset.rawRows ?? [];
  return [
    `Dataset: ${dataset.fileName}`,
    `Type: ${dataset.datasetType ?? "Custom"}`,
    `Date: ${dataset.reportDate ?? "unknown"}`,
    `Rows: ${rows.length}`,
    `Category: ${dataset.categoryColumn ?? "none"}`,
    `Fields: ${fieldsOf(rows).join(", ")}`,
  ].join(" | ");
}

export function answerQuestion(
  question: string,
  activeAnalysis: Analysis | null,
  activeDataset: Dataset | null,
  _messages: Message[] = [],
  datasets: Dataset[] = [],
  analyses: Analysis[] = [],
): AiAnswer {
  const steps: ThinkingStep[] = [
    { label: "Understanding your question", ms: 200 },
    { label: "Finding the uploaded dataset and requested date", ms: 300 },
    { label: "Calculating directly from the stored rows", ms: 450 },
    { label: "Preparing the answer", ms: 250 },
  ];

  const selection = selectDataset(question, activeDataset, datasets.length ? datasets : (activeDataset ? [activeDataset] : []));
  const dataset = selection.dataset;
  if (selection.requestedDate && !selection.dateFound) {
    const available = [...new Set(datasets.map((d) => d.reportDate).filter(Boolean) as string[])].sort().reverse();
    return {
      content: `I could not find an uploaded dataset for **${selection.requestedDate}**. I will not invent an answer. ${available.length ? `Available uploaded dates are **${available.slice(0, 8).join(", ")}**.` : "Upload data for that date from Upload Center first."}`,
      steps: steps.slice(0, 2),
      suggestions: available.length ? [`What is highest on ${available[0]}?`, "Show the uploaded dataset fields"] : ["Open Upload Center", "Show the available data"],
    };
  }

  if (!dataset || !dataset.rawRows?.length) {
    return {
      content: "There is no processed user dataset available yet. Upload a CSV, XLS or XLSX file from Upload Center, select its date, dataset type and category column, and then ask me a question.",
      steps: steps.slice(0, 2),
      suggestions: ["How do I upload a dataset?", "Show my uploaded data"],
    };
  }

  const analysis = analyses.find((a) => a.datasetId === dataset.id) ?? (activeAnalysis?.datasetId === dataset.id ? activeAnalysis : null);
  let rows = dataset.rawRows;
  const q = qnorm(question);
  const mappings = dataset.columnMappings ?? {};
  const dateField = mappings.date && fieldsOf(rows).includes(mappings.date) ? mappings.date : findField(rows, [/date/, /timestamp/]);
  if (selection.requestedDate && dateField) {
    const filtered = rows.filter((row) => {
      const raw = row[dateField];
      if (raw instanceof Date) return `${raw.getFullYear()}-${String(raw.getMonth() + 1).padStart(2, "0")}-${String(raw.getDate()).padStart(2, "0")}` === selection.requestedDate;
      const text = String(raw ?? "").trim();
      const iso = text.match(/(20\d{2})-(\d{1,2})-(\d{1,2})/);
      if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, "0")}-${String(Number(iso[3])).padStart(2, "0")}` === selection.requestedDate;
      const dmy = text.match(/(\d{1,2})[/.\-](\d{1,2})[/.\-](20\d{2})/);
      return dmy ? `${dmy[3]}-${String(Number(dmy[2])).padStart(2, "0")}-${String(Number(dmy[1])).padStart(2, "0")}` === selection.requestedDate : false;
    });
    if (!filtered.length) return { content: `The dataset **${dataset.fileName}** is uploaded for **${dataset.reportDate}**, but no rows match **${selection.requestedDate}** in the mapped date column **${dateField}**.`, steps, suggestions: ["Show available dataset dates", "Show the dataset columns"], sourceDatasetId: dataset.id, sourceDate: selection.requestedDate };
    rows = filtered;
  }
  const categoryField = dataset.categoryColumn && fieldsOf(rows).includes(dataset.categoryColumn)
    ? dataset.categoryColumn
    : mappings.category && fieldsOf(rows).includes(mappings.category)
      ? mappings.category
      : findField(rows, [/item|product/, /disease/, /student|name/, /customer/, /vendor|supplier/, /place|city|location/, /transaction|description|narration/, /category/, /type/]) ?? fieldsOf(rows)[0];

  if (!categoryField) {
    return { content: `I found **${dataset.fileName}** (${rows.length.toLocaleString("en-IN")} rows), but it has no usable category field for grouping.`, steps, suggestions: ["Show the dataset columns"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
  }

  // Weather/place questions need two categorical fields rather than a numeric metric.
  if (/weather|whether|climate|condition/.test(q) && /place|city|location|where/.test(q)) {
    const weatherField = mappings.weather ?? findField(rows, [/weather/, /condition/]) ?? categoryField;
    const placeField = mappings.location ?? findField(rows, [/place/, /city/, /location/, /area/]);
    if (weatherField && placeField && weatherField !== placeField) {
      const pairs = new Map<string, number>();
      for (const row of rows) {
        const weather = String(row[weatherField] ?? "").trim();
        const place = String(row[placeField] ?? "").trim();
        if (weather && place) pairs.set(`${weather}|||${place}`, (pairs.get(`${weather}|||${place}`) ?? 0) + 1);
      }
      const top = [...pairs.entries()].sort((a, b) => b[1] - a[1])[0];
      if (top) {
        const [weather, place] = top[0].split("|||");
        return { content: `For **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**, the most frequent weather/place combination in **${dataset.fileName}** is **${weather}** in **${place}**, with **${top[1]} record${top[1] === 1 ? "" : "s"}**.`, steps, suggestions: ["Which weather condition is most common?", "Show the top weather/place combinations"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
      }
    }
  }

  const derivedPercent = Boolean(mappings.subjectColumns?.length) || (!chooseMetricField(rows, categoryField, question, mappings) && /student|marks|score|percentage/.test(`${qnorm(dataset.datasetType)} ${qnorm(dataset.description)} ${q}`));
  const inventoryPercentage = Boolean(mappings.quantitySold && mappings.quantityPurchased && /percentage|percent|rate/.test(q));
  const metricField = chooseMetricField(rows, categoryField, question, mappings);

  if (/highest|largest|most money|maximum|biggest/.test(q) && /transaction|payment|money|amount|bank/.test(q)) {
    const debitField = mappings.debit ?? findField(rows, [/^debit$/, /debit amount/, /withdrawal/]);
    const creditField = mappings.credit ?? findField(rows, [/^credit$/, /credit amount/, /deposit/]);
    const amountFields = mappings.amount
      ? [mappings.amount]
      : debitField || creditField
        ? [...new Set([debitField, creditField].filter((field): field is string => Boolean(field)))]
        : metricField ? [metricField] : [];
    const candidates = rows.map((row, index) => {
      const values = amountFields.map((field) => ({ field, value: numberValue(row[field]) })).filter((entry): entry is { field: string; value: number } => entry.value !== null);
      return values.length ? { row, index, ...values.reduce((best, current) => Math.abs(current.value) > Math.abs(best.value) ? current : best) } : null;
    }).filter((item): item is { row: Record<string, unknown>; index: number; field: string; value: number } => item !== null);
    const topTransaction = candidates.sort((left, right) => Math.abs(right.value) - Math.abs(left.value))[0];
    if (topTransaction) {
      const descriptionField = mappings.category ?? findField(rows, [/description/, /narration/, /particular/, /transaction/, /payee/, /merchant/]) ?? categoryField;
      const description = String(topTransaction.row[descriptionField] ?? `row ${topTransaction.index + 1}`);
      const direction = topTransaction.field === debitField ? "debit" : topTransaction.field === creditField ? "credit" : "amount";
      return { content: `The largest transaction is **${description}** at **₹${toDisplayNumber(Math.abs(topTransaction.value))}** (${direction}, row ${topTransaction.index + 1}) for **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**. Source: **${dataset.fileName}**, column **${topTransaction.field}**.`, steps, suggestions: ["Show the five largest transactions", "Compare total debit and credit"], sourceDatasetId: dataset.id, sourceDate: selection.requestedDate ?? dataset.reportDate };
    }
  }
  let categoryInsights = derivedPercent ? derivePercentageForCategory(rows, categoryField) : aggregateCategories(rows, categoryField, metricField);
  if (inventoryPercentage && categoryField) {
    const groups = new Map<string, { sold: number; purchased: number }>();
    for (const row of rows) {
      const name = String(row[categoryField] ?? "").trim(); if (!name) continue;
      const current = groups.get(name) ?? { sold: 0, purchased: 0 };
      current.sold += rowValue(row, mappings.quantitySold!);
      current.purchased += rowValue(row, mappings.quantityPurchased!);
      groups.set(name, current);
    }
    categoryInsights = [...groups.entries()].map(([name, value]) => ({ name, value: value.purchased ? Number(((value.sold / value.purchased) * 100).toFixed(2)) : 0, percentage: value.purchased ? Number(((value.sold / value.purchased) * 100).toFixed(2)) : 0 })).sort((a, b) => b.value - a.value);
  }
  const item = detectItem(question, rows, categoryField);

  if (/remaining|left|balance|stock/.test(q)) {
    const remainingField = mappings.remainingQuantity ?? findField(rows, [/remaining/, /balance/, /stock/]);
    if (remainingField) {
      if (item) {
        const value = aggregateSpecific(rows, categoryField, item, remainingField) as number;
        return { content: `On **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**, **${item}** has **${toDisplayNumber(value)} ${remainingField}** in **${dataset.fileName}**. This is calculated from all matching rows, not from a sample value.`, steps, suggestions: ["Which item has the most remaining stock?", "Which item was sold the most?"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
      }
      const grouped = aggregateCategories(rows, categoryField, remainingField);
      const total = rows.reduce((sum, r) => sum + rowValue(r, remainingField), 0);
      const top = grouped[0];
      return { content: `On **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**, total **${remainingField}** is **${toDisplayNumber(total)}**. The highest remaining item is **${top?.name ?? "not available"}** with **${toDisplayNumber(top?.value ?? 0)}**.`, steps, suggestions: ["Which item was sold the most?", "Show the top 5 remaining items"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
    }
  }

  if (/disease|patient|case/.test(q) && /percentage|percent|share|%/.test(q) && categoryInsights.length > 0) {
    const totalCases = categoryInsights.reduce((sum, entry) => sum + entry.value, 0);
    const top = categoryInsights[0]!;
    const share = totalCases ? (top.value / totalCases) * 100 : 0;
    return { content: `**${top.name}** has the largest case share at **${toDisplayNumber(share)}%** (${toDisplayNumber(top.value)} out of ${toDisplayNumber(totalCases)} total cases) for **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**. Source: **${dataset.fileName}**.`, steps, suggestions: ["Which disease has the most cases?", "Show the disease-wise case distribution"], sourceDatasetId: dataset.id, sourceDate: selection.requestedDate ?? dataset.reportDate };
  }

  if (inventoryPercentage && categoryInsights.length > 0 && /which|what|highest|most|top|maximum|greatest|best/.test(q)) {
    const top = categoryInsights[0]!;
    const soldTotal = rows.filter((row) => qnorm(row[categoryField!]) === qnorm(top.name)).reduce((sum, row) => sum + rowValue(row, mappings.quantitySold!), 0);
    const purchasedTotal = rows.filter((row) => qnorm(row[categoryField!]) === qnorm(top.name)).reduce((sum, row) => sum + rowValue(row, mappings.quantityPurchased!), 0);
    return { content: `**${top.name}** has the highest sales percentage at **${toDisplayNumber(top.value)}%** for **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**. Calculation: ${toDisplayNumber(soldTotal)} sold ÷ ${toDisplayNumber(purchasedTotal)} purchased × 100. Source: **${dataset.fileName}** (${rows.length.toLocaleString("en-IN")} matching rows).`, steps, suggestions: ["Which item was sold the most?", "How much stock is remaining?"], sourceDatasetId: dataset.id, sourceDate: selection.requestedDate ?? dataset.reportDate };
  }

  if (/total|sum/.test(q) && metricField) {
    const total = rows.reduce((sum, r) => sum + rowValue(r, metricField), 0);
    return { content: `The total **${metricField}** for **${dataset.fileName}** on **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}** is **${toDisplayNumber(total)}**.`, steps, suggestions: [`Which ${categoryField} has the highest ${metricField}?`, "Show the dataset columns"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
  }

  if (item && metricField) {
    const value = aggregateSpecific(rows, categoryField, item, metricField) as number;
    const unit = metricUnit(metricField);
    return { content: `For **${item}** on **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**, the calculated **${metricField}** is **${toDisplayNumber(value)}${unit}**. Source: **${dataset.fileName}** (${rows.length.toLocaleString("en-IN")} actual rows).`, steps, suggestions: [`Which ${categoryField} has the highest ${metricField}?`, `What is the total ${metricField}?`], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
  }

  if (categoryInsights.length > 0 && /which|what|highest|most|more|top|maximum|greatest|best/.test(q)) {
    const top = categoryInsights[0]!;
    const label = derivedPercent ? "percentage" : metricLabel(metricField);
    const suffix = derivedPercent || /percent|percentage|rate/.test(qnorm(metricField)) ? "%" : "";
    return { content: `Based on **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}** in **${dataset.fileName}**, **${top.name}** has the highest **${label}** at **${toDisplayNumber(top.value)}${suffix}**. ${suffix ? "" : `Its share of the grouped result is **${toDisplayNumber(top.percentage)}%**.`}`, steps, suggestions: [`How much ${label} does ${top.name} have?`, `Show the top 5 ${categoryField} values`], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
  }

  if (/how many rows|how many records|records|entries/.test(q)) {
    return { content: `The uploaded dataset **${dataset.fileName}** contains **${rows.length.toLocaleString("en-IN")} rows** for **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}**.`, steps, suggestions: ["Which category is highest?", "Show the dataset fields"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
  }

  if (/fields|columns|headers/.test(q)) {
    return { content: `The dataset **${dataset.fileName}** has these columns: **${fieldsOf(rows).join(", ")}**.`, steps, suggestions: ["Which category is highest?", "What is the total of the numeric fields?"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
  }

  if (analysis?.kpis && /revenue|profit|expense|financial/.test(q) && (analysis.kpis.revenue || analysis.kpis.expenses)) {
    return { content: `From the uploaded dataset **${dataset.fileName}**: revenue **${analysis.kpis.revenue.toLocaleString("en-IN")}**, expenses **${analysis.kpis.expenses.toLocaleString("en-IN")}**, net profit **${analysis.kpis.profit.toLocaleString("en-IN")}**.`, steps, suggestions: ["Which category is highest?", "What is the total sales?"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
  }

  const contextLabel = `${rows.length.toLocaleString("en-IN")} actual rows`;
  return { content: `I analysed **${dataset.fileName}** for **${selection.requestedDate ?? dataset.reportDate ?? "the selected date"}** using ${contextLabel}. I can answer questions about **${categoryField}**, ${metricField ? `**${metricField}**` : "the category frequency"}, totals, highest values and specific records.`, steps, suggestions: [`Which ${categoryField} has the highest ${metricField ?? "count"}?`, "Show the dataset columns"], sourceDatasetId: dataset.id, sourceDate: dataset.reportDate };
}
