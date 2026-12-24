import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, FileBarChart, Microscope, Table2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel, ScoreRing, StatCard } from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/hooks";
import { useWorkspace, saveReport } from "@/lib/workspace-store";
import { inr } from "@/lib/format";
import { buildReport, exportReportPdf } from "@/lib/services/report.service";

export const Route = createFileRoute("/analysis")({
  head: () => ({ meta: [{ title: "Data Analysis — BizMind AI" }] }),
  component: AnalysisPage,
});

const tooltipStyle = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 };
const pretty = (s: string) => s.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
const formatMetric = (v: number, unit: "count" | "amount" | "percentage") => unit === "amount" ? inr(v) : unit === "percentage" ? `${v.toFixed(2)}%` : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });

function AnalysisPage() {
  const { user } = useAuth();
  const { state, activeAnalysis } = useWorkspace(user?.workspaceId, user?.demo === true);

  if (!activeAnalysis) {
    return <AppShell title="Data Analysis" description="Analysis from your uploaded datasets" backTo="/dashboard"><EmptyState icon={Microscope} title="Nothing analysed yet" body="Upload a CSV or Excel dataset from Upload Center to generate a live analysis." /></AppShell>;
  }

  const a = activeAnalysis;
  const dataset = state?.datasets.find((d) => d.id === a.datasetId);
  const categoryData = a.categoryInsights ?? [];
  const numeric = a.numericSummaries ?? [];
  const availableFields = a.availableFields ?? Object.keys(dataset?.rawRows?.[0] ?? {});
  const hasRevenue = Boolean(dataset?.columnMappings?.credit || (dataset?.columnMappings?.amount && /sales|revenue|income|credit/i.test(dataset.columnMappings.amount)) || availableFields.some((field) => /revenue|^sales$|sales amount|total sales|^income$|credit/i.test(field)));
  const hasExpenses = Boolean(dataset?.columnMappings?.debit || availableFields.some((field) => /expense|cost|^debit$/i.test(field)));
  const hasFinancial = hasRevenue || hasExpenses;
  const isBankStatement = /bank\s*(statement|account)/i.test(`${a.datasetType ?? ""} ${a.fileName}`);
  const hasCompleteFinancials = hasRevenue && hasExpenses && !isBankStatement;
  const anomalyReady = a.anomalyStatus === "completed" && typeof a.anomalyRate === "number";
  const hasCustomers = a.kpis.customers > 0 || a.topCustomers.length > 0;
  const hasVendors = a.kpis.vendors > 0 || a.topVendors.length > 0;

  const generate = () => {
    if (!user) return;
    const report = buildReport(a);
    void saveReport(user.workspaceId, report).then(() => {
      exportReportPdf(report, a);
      toast.success("Report generated from this dataset");
    });
  };

  return (
    <AppShell
      title="Data Analysis"
      description={`${a.datasetType ?? "Dataset"} · ${a.fileName} · ${a.reportDate ?? dataset?.reportDate ?? "date not set"} · ${a.validation.checkedRows.toLocaleString("en-IN")} rows`}
      backTo="/history"
      actions={<Button size="sm" onClick={generate}><FileBarChart className="mr-1.5 size-4" /> Generate report</Button>}
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{a.datasetType ?? "Dataset"}</Badge>
        <Badge variant="outline">Data date: {a.reportDate ?? dataset?.reportDate ?? "—"}</Badge>
        <Badge variant="outline">Category: {a.categoryColumn ?? "Not selected"}</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Dataset Records" value={a.kpis.transactions.toLocaleString("en-IN")} icon={<Table2 className="size-4" />} index={0} />
        {numeric.slice(0, 3).map((s, i) => <StatCard key={s.field} label={pretty(s.label)} value={formatMetric(s.value, s.unit)} icon={<BarChart3 className="size-4" />} index={i + 1} />)}
        {hasRevenue && <StatCard label={isBankStatement ? "Total Credits" : "Revenue / Sales"} value={inr(a.kpis.revenue)} index={4} />}
        {hasExpenses && <StatCard label={isBankStatement ? "Total Debits" : "Expenses / Costs"} value={inr(a.kpis.expenses)} index={5} />}
        {anomalyReady && <StatCard label="Anomaly rate" value={`${a.anomalyRate!.toFixed(2)}%`} index={6} />}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Executive analysis" subtitle="Calculated from the uploaded dataset" className="lg:col-span-2">
          <p className="text-sm leading-relaxed text-muted-foreground">{a.summary}</p>
          {a.recommendations.length > 0 && <div className="mt-4 space-y-2">{a.recommendations.map((r) => <div key={r} className="rounded-xl bg-card/60 px-4 py-3 text-sm">{r}</div>)}</div>}
        </Panel>
        {hasCompleteFinancials && <Panel title="Financial health" subtitle="Calculated because revenue and expense fields are both present"><div className="flex justify-center py-2"><ScoreRing value={a.kpis.healthScore} label="Health" /></div></Panel>}
      </div>

      {categoryData.length > 0 && <div className="mt-4"><Panel title={`Category comparison · ${pretty(a.categoryMetric ?? "calculated result")}`} subtitle={`Grouped by ${pretty(a.categoryColumn ?? "category")} for ${a.reportDate ?? "the selected date"}`}>
        <ResponsiveContainer width="100%" height={Math.max(320, Math.min(540, categoryData.length * 34))}>
          <BarChart data={categoryData.slice(0, 15)} layout="vertical" margin={{ left: 12, right: 30 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
            <XAxis type="number" domain={[0, "dataMax"]} tickFormatter={(v) => a.categoryMetricUnit === "percentage" ? `${v}%` : Number(v).toLocaleString("en-IN")} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="name" width={150} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => a.categoryMetricUnit === "percentage" ? `${Number(v ?? 0).toFixed(2)}%` : Number(v ?? 0).toLocaleString("en-IN")} />
            <Bar dataKey={a.categoryMetricUnit === "percentage" ? "percentage" : "value"} name={a.categoryMetric ?? "Value"} fill="var(--chart-1)" radius={[0, 8, 8, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Panel></div>}

      {(hasCustomers || hasVendors) && <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {hasCustomers && a.topCustomers.length > 0 && <Panel title="Customers" subtitle="Detected from uploaded customer fields"><div className="space-y-2">{a.topCustomers.map((c) => <div key={c.name} className="flex justify-between text-sm"><span>{c.name}</span><span className="text-muted-foreground">{c.share}%</span></div>)}</div></Panel>}
        {hasVendors && a.topVendors.length > 0 && <Panel title="Vendors" subtitle="Detected from uploaded vendor fields"><div className="space-y-2">{a.topVendors.map((v) => <div key={v.name} className="flex justify-between text-sm"><span>{v.name}</span><span className="text-muted-foreground">{v.share}%</span></div>)}</div></Panel>}
      </div>}

      {anomalyReady && <div className="mt-4"><Panel title="Anomaly detection" subtitle={`${a.anomalyCount ?? 0} flagged of ${a.kpis.transactions} analysed records · ${(a.anomalyRate ?? 0).toFixed(2)}% anomaly rate`} action={<Button variant="ghost" size="sm" asChild><Link to="/fraud">Open review</Link></Button>}>{a.anomalies.length > 0 ? <div className="space-y-2">{a.anomalies.slice(0, 12).map((x) => <div key={x.id} className="rounded-xl bg-card/60 p-3 text-sm"><div className="font-medium">{x.title}</div><div className="text-xs text-muted-foreground">{x.detail}</div></div>)}</div> : <p className="py-6 text-sm text-muted-foreground">No records were flagged by the checks that ran. This does not prove that the dataset is fraud-free.</p>}</Panel></div>}
      {a.anomalyStatus === "unavailable" && <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">Anomaly detection was not run because the local Python service was unavailable. Start FastAPI and re-run checks in Upload Center; no zero score is assumed.</p>}
    </AppShell>
  );
}
