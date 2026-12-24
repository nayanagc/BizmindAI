import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Download, FileBarChart, FileSpreadsheet, FileText, Plus } from "lucide-react";
import { toast } from "sonner";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/hooks";
import { saveReport, useWorkspace } from "@/lib/workspace-store";
import { buildReport, exportReportCsv, exportReportExcel, exportReportPdf } from "@/lib/services/report.service";
import type { Analysis, BusinessReport } from "@/lib/types";

export const Route = createFileRoute("/reports")({
  head: () => ({ meta: [{ title: "Reports — BizMind AI" }, { name: "description", content: "Generate and export reports from your uploaded business datasets." }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const { user } = useAuth();
  const { state, ready, refresh } = useWorkspace(user?.workspaceId, user?.demo === true);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState("");
  const [busy, setBusy] = useState(false);

  const analyses = useMemo(() => [...(state?.analyses ?? [])].sort((left, right) => right.createdAt.localeCompare(left.createdAt)), [state?.analyses]);
  const selectedAnalysis = analyses.find((analysis) => analysis.id === selectedAnalysisId) ?? analyses[0] ?? null;

  useEffect(() => {
    if (!selectedAnalysisId && analyses[0]) setSelectedAnalysisId(analyses[0].id);
    if (selectedAnalysisId && !analyses.some((analysis) => analysis.id === selectedAnalysisId)) setSelectedAnalysisId(analyses[0]?.id ?? "");
  }, [analyses, selectedAnalysisId]);

  const reportAnalysis = (report: BusinessReport): Analysis | undefined => state?.analyses.find((analysis) => analysis.id === report.analysisId);

  const generate = async () => {
    if (!user || !selectedAnalysis) return;
    setBusy(true);
    try {
      const report = buildReport(selectedAnalysis);
      await saveReport(user.workspaceId, report);
      await refresh();
      toast.success("Report generated from the selected uploaded dataset.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to generate the report.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = (report: BusinessReport) => {
    const analysis = reportAnalysis(report);
    if (!analysis) return toast.error("The source analysis for this report is no longer available.");
    exportReportCsv(report, analysis);
  };
  const exportExcel = (report: BusinessReport) => {
    const analysis = reportAnalysis(report);
    if (!analysis) return toast.error("The source analysis for this report is no longer available.");
    exportReportExcel(report, analysis);
  };
  const exportPdf = (report: BusinessReport) => {
    const analysis = reportAnalysis(report);
    if (!analysis) return toast.error("The source analysis for this report is no longer available.");
    if (!exportReportPdf(report, analysis)) toast.error("Allow pop-ups to print or save the PDF report.");
  };

  if (!ready) return <AppShell title="Reports" description="Loading saved workspace reports…"><div className="h-36 animate-pulse rounded-2xl bg-muted" /></AppShell>;

  return (
    <AppShell title="Reports" description="Generate reports from the selected dataset analysis and export the actual results.">
      <Panel title="Generate a dataset report" subtitle="The report is built only from a completed analysis stored in this workspace. No sample report history is inserted into real accounts.">
        {selectedAnalysis ? <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1 space-y-1.5">
            <Label className="text-xs">Source dataset analysis</Label>
            <Select value={selectedAnalysis.id} onValueChange={setSelectedAnalysisId}>
              <SelectTrigger><SelectValue placeholder="Choose an analysis" /></SelectTrigger>
              <SelectContent>{analyses.map((analysis) => <SelectItem key={analysis.id} value={analysis.id}>{analysis.datasetType ?? "Dataset"} · {analysis.fileName} · {analysis.reportDate ?? "Undated"}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button onClick={() => void generate()} disabled={busy}>{busy ? <><FileBarChart className="mr-2 size-4 animate-pulse" />Generating…</> : <><Plus className="mr-2 size-4" />Generate report</>}</Button>
          <Badge variant="outline">{selectedAnalysis.validation.checkedRows.toLocaleString("en-IN")} source rows</Badge>
          {selectedAnalysis.anomalyStatus === "completed" && <Badge variant="secondary">Anomaly rate {selectedAnalysis.anomalyRate?.toFixed(2)}%</Badge>}
          {selectedAnalysis.anomalyStatus !== "completed" && <Badge variant="outline">Anomaly analysis not completed</Badge>}
        </div> : <EmptyState icon={FileBarChart} title="No analysed dataset yet" body="Upload a dataset and complete its analysis. BizMind will then create a report from those actual records." />}
      </Panel>

      <Panel title="Saved reports" subtitle="Reports are stored in this workspace's IndexedDB and linked to their source analysis." className="mt-4">
        {(state?.reports ?? []).length === 0 ? <EmptyState icon={FileText} title="No reports generated" body="Your report history will appear here after you generate a report from an analysed dataset." /> : <div className="space-y-3">
          {[...(state?.reports ?? [])].sort((left, right) => right.createdAt.localeCompare(left.createdAt)).map((report) => {
            const analysis = reportAnalysis(report);
            return <div key={report.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
              <FileSpreadsheet className="size-5 text-muted-foreground" />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{report.title}</p><p className="text-xs text-muted-foreground">{report.period} · generated {new Date(report.createdAt).toLocaleString("en-IN")} · {analysis?.fileName ?? "Source analysis unavailable"}</p></div>
              <Badge variant={analysis ? "secondary" : "outline"}>{analysis ? "Ready" : "Source deleted"}</Badge>
              <Button size="sm" variant="outline" disabled={!analysis} onClick={() => exportCsv(report)}><Download className="mr-1.5 size-3.5" />CSV</Button>
              <Button size="sm" variant="outline" disabled={!analysis} onClick={() => exportExcel(report)}><FileSpreadsheet className="mr-1.5 size-3.5" />Excel</Button>
              <Button size="sm" variant="outline" disabled={!analysis} onClick={() => exportPdf(report)}><FileText className="mr-1.5 size-3.5" />PDF</Button>
            </div>;
          })}
        </div>}
      </Panel>
    </AppShell>
  );
}
