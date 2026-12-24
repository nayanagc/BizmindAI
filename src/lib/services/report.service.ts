import * as XLSX from "xlsx";
import type { Analysis, BusinessReport } from "@/lib/types";
import { inr } from "@/lib/format";
import { uid } from "./analysis.service";

/** Build a report only from fields and analysis results that exist in the selected dataset. */
export function buildReport(analysis: Analysis, title?: string): BusinessReport {
  const fields = analysis.availableFields ?? [];
  const hasRevenue = fields.some((field) => /revenue|^sales$|sales amount|total sales|^income$|credit/i.test(field));
  const hasExpense = fields.some((field) => /expense|cost|^debit$/i.test(field));
  const sections: BusinessReport["sections"] = [
    { heading: "Dataset overview", body: `${analysis.datasetType ?? "Business dataset"} · ${analysis.fileName} · Report date: ${analysis.reportDate ?? "Not specified"}. ${analysis.summary}` },
    { heading: "Data validation", body: `${analysis.validation.checkedRows.toLocaleString("en-IN")} rows checked. ${analysis.validation.issues.length} validation issue(s): ${analysis.validation.issues.map((issue) => `${issue.level}: ${issue.field} — ${issue.message}`).join("; ") || "No validation issues were reported."}` },
  ];

  if (analysis.categoryInsights?.length) {
    sections.push({
      heading: `${analysis.categoryColumn ?? "Category"} breakdown`,
      body: analysis.categoryInsights.slice(0, 20).map((item, index) => `${index + 1}. ${item.name}: ${analysis.categoryMetricUnit === "percentage" ? `${item.percentage.toFixed(2)}%` : item.value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`).join("\n"),
    });
  }

  if (analysis.numericSummaries?.length) {
    sections.push({
      heading: "Numeric field summaries",
      body: analysis.numericSummaries.map((item) => `${item.label}: ${item.unit === "amount" ? inr(item.value) : item.unit === "percentage" ? `${item.value.toFixed(2)}%` : item.value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`).join("\n"),
    });
  }

  if (hasRevenue || hasExpense) {
    const isBankStatement = /bank\s*(statement|account)/i.test(`${analysis.datasetType ?? ""} ${analysis.fileName}`);
    const financialLines = [];
    if (hasRevenue) financialLines.push(`${isBankStatement ? "Total credits" : "Revenue / credits"}: ${inr(analysis.kpis.revenue)}`);
    if (hasExpense) financialLines.push(`${isBankStatement ? "Total debits" : "Expenses / debits"}: ${inr(analysis.kpis.expenses)}`);
    if (hasRevenue && hasExpense) financialLines.push(`${isBankStatement ? "Net movement (credits minus debits)" : "Net profit / difference"}: ${inr(analysis.kpis.profit)}`);
    sections.push({ heading: isBankStatement ? "Bank statement totals" : "Financial fields", body: financialLines.join("\n") });
  }

  if (analysis.anomalyStatus === "completed") {
    sections.push({
      heading: "Anomaly review",
      body: `${analysis.anomalyCount ?? 0} flagged of ${analysis.kpis.transactions} analysed records (${(analysis.anomalyRate ?? 0).toFixed(2)}%). This rate is the share of records flagged by the configured checks; it is not a fraud probability or proof of fraud.\n${(analysis.anomalies ?? []).map((item) => `${item.severity}: ${item.title} — ${item.detail}`).join("\n") || "No records were flagged by the configured checks. This does not guarantee that every record is correct."}\n${(analysis.anomalyNotes ?? []).join("\n")}`,
    });
  } else {
    sections.push({ heading: "Anomaly review", body: "Anomaly analysis has not completed for this dataset. No anomaly percentage has been assumed." });
  }

  if (analysis.recommendations?.length) {
    sections.push({ heading: "Recommendations", body: analysis.recommendations.map((item, index) => `${index + 1}. ${item}`).join("\n") });
  }

  return {
    id: uid("rpt"),
    workspaceId: analysis.workspaceId,
    analysisId: analysis.id,
    title: title ?? `Dataset Report — ${analysis.fileName}`,
    createdAt: new Date().toISOString(),
    period: analysis.reportDate ?? new Date(analysis.createdAt).toLocaleDateString("en-IN"),
    sections,
  };
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const csvCell = (value: string | number) => `"${String(value).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
const htmlEscape = (value: string) => {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
};

export function exportReportCsv(report: BusinessReport, analysis: Analysis) {
  const rows = [
    ["Report", csvCell(report.title)],
    ["Generated", csvCell(new Date(report.createdAt).toLocaleString("en-IN"))],
    ["Dataset", csvCell(analysis.fileName)],
    ["Dataset type", csvCell(analysis.datasetType ?? "")],
    ["Report date", csvCell(analysis.reportDate ?? "")],
    ["Records", String(analysis.validation.checkedRows)],
    ["Anomaly status", csvCell(analysis.anomalyStatus ?? "not_run")],
    ...(analysis.anomalyStatus === "completed" ? [["Anomaly count", String(analysis.anomalyCount ?? 0)], ["Normal count", String(analysis.normalCount ?? 0)], ["Anomaly rate (%)", String(analysis.anomalyRate ?? 0)]] : []),
    "",
    "Section,Details",
    ...report.sections.flatMap((section) => section.body.split("\n").map((line) => [csvCell(section.heading), csvCell(line)])),
  ];
  download(new Blob([rows.map((row) => Array.isArray(row) ? row.join(",") : row).join("\n")], { type: "text/csv;charset=utf-8" }), `${slug(report.title)}.csv`);
}

function reportHtml(report: BusinessReport, analysis: Analysis) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${htmlEscape(report.title)}</title>
<style>body{font-family:Arial,sans-serif;color:#171923;margin:36px;line-height:1.55}h1{font-size:25px}.muted{color:#667085;font-size:12px}h2{font-size:15px;margin:26px 0 5px;color:#334155}p{white-space:pre-wrap;font-size:13px}.card{display:inline-block;border:1px solid #e2e8f0;border-radius:9px;padding:10px 14px;margin:12px 8px 10px 0}</style>
</head><body><h1>${htmlEscape(report.title)}</h1><div class="muted">BizMind AI · ${htmlEscape(report.period)} · Source: ${htmlEscape(analysis.fileName)}</div>
<div class="card"><b>Records checked</b><br>${analysis.validation.checkedRows.toLocaleString("en-IN")}</div>
${analysis.anomalyStatus === "completed" ? `<div class="card"><b>Anomaly rate</b><br>${(analysis.anomalyRate ?? 0).toFixed(2)}%</div><div class="card"><b>Flagged records</b><br>${analysis.anomalyCount ?? 0}</div>` : ""}
${report.sections.map((section) => `<h2>${htmlEscape(section.heading)}</h2><p>${htmlEscape(section.body)}</p>`).join("")}</body></html>`;
}

/** Opens the browser print dialog so the user can save this data-backed report as PDF. */
export function exportReportPdf(report: BusinessReport, analysis: Analysis) {
  const popup = window.open("", "_blank", "width=900,height=1000");
  if (!popup) return false;
  popup.document.write(reportHtml(report, analysis));
  popup.document.close();
  popup.focus();
  setTimeout(() => popup.print(), 350);
  return true;
}

export function exportReportExcel(report: BusinessReport, analysis: Analysis) {
  const workbook = XLSX.utils.book_new();
  const summary: (string | number)[][] = [
    ["Report", report.title],
    ["Dataset", analysis.fileName],
    ["Dataset type", analysis.datasetType ?? ""],
    ["Report date", analysis.reportDate ?? ""],
    ["Records checked", analysis.validation.checkedRows],
    ["Anomaly status", analysis.anomalyStatus ?? "not_run"],
  ];
  if (analysis.anomalyStatus === "completed") {
    summary.push(["Flagged records", analysis.anomalyCount ?? 0], ["Normal records", analysis.normalCount ?? 0], ["Anomaly rate (%)", analysis.anomalyRate ?? 0]);
  }
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summary), "Summary");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Section", "Details"], ...report.sections.flatMap((section) => section.body.split("\n").map((line) => [section.heading, line]))]), "Report Details");
  if (analysis.categoryInsights?.length) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(analysis.categoryInsights), "Category Analysis");
  }
  if (analysis.numericSummaries?.length) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(analysis.numericSummaries), "Numeric Summary");
  }
  if (analysis.anomalyByCategory?.length) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(analysis.anomalyByCategory), "Anomaly by Category");
  }
  XLSX.writeFile(workbook, `${slug(report.title)}.xlsx`);
}

export function exportRowsCsv(filename: string, rows: Record<string, string | number>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]!);
  const csv = [headers.map(csvCell).join(","), ...rows.map((row) => headers.map((header) => csvCell(row[header] ?? "")).join(","))].join("\n");
  download(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
}
