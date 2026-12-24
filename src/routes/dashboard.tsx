import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from "recharts";
import { BarChart3, Database, IndianRupee, Wallet, PiggyBank, Users, Truck, ShieldAlert, CalendarDays, FileSpreadsheet } from "lucide-react";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel, ScoreRing, StatCard } from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";
import { inr } from "@/lib/format";
import type { Analysis, Dataset } from "@/lib/types";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — BizMind AI" }] }),
  component: DashboardPage,
});

const tooltipStyle = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: "12px", fontSize: "12px", color: "var(--popover-foreground)" };

function niceLabel(field: string) {
  return field.trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatMetric(value: number, unit: "count" | "amount" | "percentage") {
  if (unit === "amount") return inr(value);
  if (unit === "percentage") return `${value.toFixed(2)}%`;
  return value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function DatasetInsights({ dataset, analysis }: { dataset: Dataset; analysis: Analysis }) {
  const kpis = analysis.kpis;
  const categoryData = analysis.categoryInsights ?? [];
  const primary = analysis.primaryMetric ? (analysis.numericSummaries ?? []).find((item) => item.field === analysis.primaryMetric) : null;
  const primaryValue = primary?.value;
  const secondary = (analysis.numericSummaries ?? []).filter((item) => item.field !== analysis.primaryMetric).slice(0, 3);
  const hasCustomers = kpis.customers > 0 && analysis.topCustomers.length > 0;
  const hasVendors = kpis.vendors > 0 && analysis.topVendors.length > 0;
  const availableFields = analysis.availableFields ?? Object.keys(dataset.rawRows?.[0] ?? {});
  const hasRevenueField = Boolean(dataset.columnMappings?.credit || (dataset.columnMappings?.amount && /sales|revenue|income|credit/i.test(dataset.columnMappings.amount)) || availableFields.some((field) => /revenue|^sales$|sales amount|total sales|^income$|credit/i.test(field)));
  const hasExpenseField = Boolean(dataset.columnMappings?.debit || availableFields.some((field) => /expense|cost|^debit$/i.test(field)));
  const hasFinancial = hasRevenueField || hasExpenseField;
  const isBankStatement = /bank\s*(statement|account)/i.test(`${dataset.datasetType ?? ""} ${dataset.fileName}`);
  const hasCompleteFinancials = hasRevenueField && hasExpenseField && !isBankStatement;
  const anomalyReady = analysis.anomalyStatus === "completed" && typeof analysis.anomalyRate === "number";
  const anomalyRows = analysis.anomalyByCategory ?? [];
  const anomalyRateRows = [...anomalyRows].sort((left, right) => right.rate - left.rate);
  const dateLabel = analysis.reportDate ?? dataset.reportDate ?? "Unknown date";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{dataset.datasetType ?? "Dataset"}</Badge>
        <Badge variant="outline">{dateLabel}</Badge>
        <Badge variant="outline">Category: {dataset.categoryColumn ?? "Not mapped"}</Badge>
        <Badge variant="outline">{dataset.rows.toLocaleString("en-IN")} records</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Dataset Records" value={kpis.transactions.toLocaleString("en-IN")} icon={<Database className="size-4" />} index={0} />
        {primaryValue !== undefined && <StatCard label={analysis.primaryMetricUnit === "percentage" ? `Average ${analysis.primaryMetricLabel ?? primary?.label ?? "Percentage"}` : `Total ${analysis.primaryMetricLabel ?? primary?.label ?? "Measure"}`} value={formatMetric(primaryValue, analysis.primaryMetricUnit ?? primary?.unit ?? "count")} icon={analysis.primaryMetricUnit === "amount" ? <IndianRupee className="size-4" /> : <BarChart3 className="size-4" />} index={1} />}
        {secondary.map((item, index) => <StatCard key={item.field} label={`Total ${niceLabel(item.label)}`} value={formatMetric(item.value, item.unit)} icon={item.unit === "amount" ? <Wallet className="size-4" /> : <BarChart3 className="size-4" />} index={index + 2} />)}
        {hasCustomers && <StatCard label="Customers" value={String(kpis.customers)} icon={<Users className="size-4" />} index={5} />}
        {hasVendors && <StatCard label="Vendors" value={String(kpis.vendors)} icon={<Truck className="size-4" />} index={6} />}
        {anomalyReady && <StatCard label="Anomaly Detection Rate" value={`${analysis.anomalyRate!.toFixed(2)}%`} icon={<ShieldAlert className="size-4" />} accent={analysis.anomalyCount! > 0} index={7} />}
      </div>

      {hasFinancial && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {hasCompleteFinancials && <div className="glass flex items-center justify-center rounded-2xl p-6"><ScoreRing value={kpis.healthScore} label="Financial Health" /></div>}
        {hasRevenueField && <StatCard label={isBankStatement ? "Total Credits" : "Revenue / Credits"} value={inr(kpis.revenue)} icon={<IndianRupee className="size-4" />} index={8} />}
        {hasExpenseField && <StatCard label={isBankStatement ? "Total Debits" : "Expenses / Debits"} value={inr(kpis.expenses)} icon={<Wallet className="size-4" />} index={9} />}
        {hasCompleteFinancials && <StatCard label="Net Profit / Cash Flow" value={inr(kpis.profit)} icon={<PiggyBank className="size-4" />} index={10} />}
      </div>}

      {categoryData.length > 0 && <Panel title={`${niceLabel(dataset.categoryColumn ?? "Category")} analysis · ${analysis.categoryMetric ?? "Record distribution"}`} subtitle={`Calculated from the actual uploaded rows for ${dateLabel}.`}>
        <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"><BarChart3 className="size-4" /> {dataset.columnMappings?.quantitySold && dataset.columnMappings?.quantityPurchased ? "Bars show sold quantity as a percentage of purchased quantity for each category." : dataset.columnMappings?.debit && dataset.columnMappings?.credit ? "Bars compare the transaction value per category using the non-zero debit or credit amount." : "Bars show the calculated category value/share using the configured column mapping."}</div>
        <ResponsiveContainer width="100%" height={Math.max(260, Math.min(520, categoryData.length * 32))}>
          <BarChart data={categoryData.slice(0, 20)} layout="vertical" margin={{ left: 16, right: 28 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
            <XAxis type="number" domain={[0, "dataMax"]} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => analysis.categoryMetricUnit === "percentage" ? `${value}%` : Number(value).toLocaleString("en-IN")} />
            <YAxis type="category" dataKey="name" width={140} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={tooltipStyle} formatter={(value) => [analysis.categoryMetricUnit === "percentage" ? `${Number(value ?? 0).toFixed(2)}%` : Number(value ?? 0).toLocaleString("en-IN"), analysis.categoryMetric ?? "Value"]} />
            <Bar dataKey={analysis.categoryMetricUnit === "percentage" ? "percentage" : "value"} name={analysis.categoryMetric ?? "Value"} fill="var(--chart-1)" radius={[0, 8, 8, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {categoryData.slice(0, 6).map((item, index) => <div key={item.name} className="flex items-center justify-between rounded-lg bg-muted/35 px-3 py-2 text-xs"><span className="truncate"><span className="mr-2 text-muted-foreground">{index + 1}.</span>{item.name}</span><strong>{analysis.categoryMetricUnit === "percentage" ? `${item.percentage.toFixed(2)}%` : formatMetric(item.value, analysis.categoryMetricUnit ?? "count")}</strong></div>)}
        </div>
      </Panel>}

      {anomalyReady && <Panel title="Anomaly detection" subtitle={`Engine: ${analysis.anomalyEngine ?? "Python rules / ML"} · flagged records are review signals, not proof of fraud.`}>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Records analysed</p><p className="mt-1 font-display text-2xl font-semibold">{kpis.transactions.toLocaleString("en-IN")}</p></div>
          <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Flagged records</p><p className="mt-1 font-display text-2xl font-semibold">{(analysis.anomalyCount ?? 0).toLocaleString("en-IN")}</p></div>
          <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Normal records</p><p className="mt-1 font-display text-2xl font-semibold">{(analysis.normalCount ?? 0).toLocaleString("en-IN")}</p></div>
        </div>
        {anomalyRows.length > 0 && <Panel title="Anomaly rate by category" subtitle="Percentage of records flagged within each category in this dataset. The rate is a review signal, not a probability of fraud.">
          <ResponsiveContainer width="100%" height={Math.max(220, Math.min(460, anomalyRows.length * 30))}>
            <BarChart data={anomalyRateRows.slice(0, 20)} layout="vertical" margin={{ left: 16, right: 28 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tickFormatter={(value) => `${value}%`} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" width={140} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${Number(value ?? 0).toFixed(2)}%`, "Anomaly rate"]} />
              <Bar dataKey="rate" name="Anomaly rate" fill="var(--destructive)" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>}
        {anomalyRows.length > 0 && <Panel title="Normal vs flagged records by category" subtitle="Actual row counts returned by the Python anomaly engine.">
        <ResponsiveContainer width="100%" height={Math.max(220, Math.min(460, anomalyRows.length * 30))}>
          <BarChart data={anomalyRows.slice(0, 20)} layout="vertical" margin={{ left: 16, right: 28 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
            <XAxis type="number" allowDecimals={false} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="name" width={140} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="normal" name="Normal" stackId="records" fill="var(--chart-2)" />
            <Bar dataKey="flagged" name="Flagged" stackId="records" fill="var(--destructive)" radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
        </Panel>}
        {(analysis.anomalies ?? []).length > 0 ? <div className="mt-4 space-y-2">
          {(analysis.anomalies ?? []).slice(0, 8).map((item) => <div key={item.id} className="rounded-xl border border-border p-3">
            <div className="flex flex-wrap items-center gap-2"><Badge variant={item.severity === "High" || item.severity === "Critical" ? "destructive" : "secondary"}>{item.severity}</Badge><span className="text-sm font-semibold">{item.title}</span>{item.category && <span className="ml-auto text-xs text-muted-foreground">{item.category}</span>}</div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
          </div>)}
        </div> : <div className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">No records were flagged by the configured rules/model for this dataset. This is not a guarantee that the dataset is fraud-free.</div>}
        {(analysis.anomalyNotes ?? []).length > 0 && <details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-muted-foreground">Detection coverage and limitations</summary><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{analysis.anomalyNotes!.map((note, index) => <li key={index}>{note}</li>)}</ul></details>}
      </Panel>}
      {analysis.anomalyStatus === "unavailable" && <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">Anomaly detection was not run because the local Python service was unavailable during upload. No zero score has been assumed. Start FastAPI and re-analyse this dataset to calculate its anomaly rate.</div>}

      {hasFinancial && analysis.monthly.length >= 3 && <Panel title="Financial trend" subtitle="Historical values from this dataset; forecasting is only available with sufficient time periods.">
        <ResponsiveContainer width="100%" height={260}><AreaChart data={analysis.monthly}><defs><linearGradient id={`rev-${analysis.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} /><stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} /><XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} /><YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} /><Tooltip contentStyle={tooltipStyle} /><Area dataKey="revenue" stroke="var(--chart-1)" strokeWidth={2.5} fill={`url(#rev-${analysis.id})`} /><Area dataKey="expenses" stroke="var(--chart-3)" strokeWidth={2} fill="none" /></AreaChart></ResponsiveContainer>
      </Panel>}

      {(hasCustomers || hasVendors) && <div className="grid gap-4 lg:grid-cols-2">
        {hasCustomers && analysis.topCustomers.length > 0 && <Panel title="Top Customers" subtitle="Derived from the mapped customer column"><div className="space-y-4">{analysis.topCustomers.map((customer) => <div key={customer.name}><div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{customer.name}</span><span className="text-muted-foreground">{customer.value.toLocaleString("en-IN")}</span></div><Progress value={Math.min(100, customer.share)} className="h-1.5" /></div>)}</div></Panel>}
        {hasVendors && analysis.topVendors.length > 0 && <Panel title="Top Vendors" subtitle="Derived from the mapped vendor column"><div className="space-y-4">{analysis.topVendors.map((vendor) => <div key={vendor.name}><div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{vendor.name}</span><span className="text-muted-foreground">{vendor.value.toLocaleString("en-IN")}</span></div><Progress value={Math.min(100, vendor.share)} className="h-1.5" /></div>)}</div></Panel>}
      </div>}
    </div>
  );
}

function DashboardPage() {
  const { user } = useAuth();
  const { state, ready } = useWorkspace(user?.workspaceId, user?.demo === true);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedDatasetId, setSelectedDatasetId] = useState("all");

  const dateOptions = useMemo(() => [...new Set((state?.datasets ?? []).map((dataset) => dataset.reportDate).filter(Boolean) as string[])].sort().reverse(), [state?.datasets]);
  useEffect(() => {
    if (!selectedDate && dateOptions.length) setSelectedDate(dateOptions[0]!);
    if (selectedDate && dateOptions.length && !dateOptions.includes(selectedDate)) setSelectedDate(dateOptions[0]!);
  }, [selectedDate, dateOptions]);

  const dateDatasets = useMemo(() => (state?.datasets ?? []).filter((dataset) => !selectedDate || dataset.reportDate === selectedDate), [state?.datasets, selectedDate]);
  const visibleDatasets = selectedDatasetId === "all" ? dateDatasets : dateDatasets.filter((dataset) => dataset.id === selectedDatasetId);
  const visibleAnalyses = visibleDatasets.map((dataset) => ({ dataset, analysis: state?.analyses.find((analysis) => analysis.datasetId === dataset.id) })).filter((item): item is { dataset: Dataset; analysis: Analysis } => Boolean(item.analysis));
  const totalRecords = visibleDatasets.reduce((sum, dataset) => sum + dataset.rows, 0);
  const anomalyAnalyses = visibleAnalyses.filter((item) => item.analysis.anomalyStatus === "completed" && typeof item.analysis.anomalyRate === "number");
  const anomalyRecords = anomalyAnalyses.reduce((sum, item) => sum + (item.analysis.anomalyCount ?? 0), 0);
  const analysedRecords = anomalyAnalyses.reduce((sum, item) => sum + item.analysis.kpis.transactions, 0);
  const anomalyRate = analysedRecords ? (anomalyRecords / analysedRecords) * 100 : null;

  if (!ready) return <AppShell title="Dashboard" description="Loading the current IndexedDB workspace…"><Skeleton className="h-32 rounded-2xl" /></AppShell>;
  if (!(state?.datasets.length)) return <AppShell title="Dashboard" description="Your business intelligence workspace"><EmptyState title="Welcome to BizMind AI" body="Your workspace is clean. Select a report date and upload your first SME dataset. BizMind will understand the columns, analyse the real records and build the dashboard from your data." actionLabel="Go to Upload Center" /></AppShell>;

  return (
    <AppShell title="Business Dashboard" description="An adaptive view of the datasets uploaded to this workspace.">
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card/50 p-3">
        <div className="min-w-[180px] flex-1 space-y-1.5"><Label className="text-xs"><CalendarDays className="mr-1 inline size-3.5" />Report / data date</Label><Select value={selectedDate || dateOptions[0] || ""} onValueChange={(value) => { setSelectedDate(value); setSelectedDatasetId("all"); }}><SelectTrigger><SelectValue placeholder="Select date" /></SelectTrigger><SelectContent>{dateOptions.map((date) => <SelectItem key={date} value={date}>{new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</SelectItem>)}</SelectContent></Select></div>
        <div className="min-w-[220px] flex-1 space-y-1.5"><Label className="text-xs"><FileSpreadsheet className="mr-1 inline size-3.5" />Dataset view</Label><Select value={selectedDatasetId} onValueChange={setSelectedDatasetId}><SelectTrigger><SelectValue placeholder="All datasets" /></SelectTrigger><SelectContent><SelectItem value="all">All datasets for this date</SelectItem>{dateDatasets.map((dataset) => <SelectItem key={dataset.id} value={dataset.id}>{dataset.datasetType ?? dataset.fileName}</SelectItem>)}</SelectContent></Select></div>
        <Badge variant="outline" className="h-9 px-3">{dateDatasets.length} dataset(s) on this date</Badge>
      </div>

      {selectedDatasetId === "all" && <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Datasets for date" value={String(dateDatasets.length)} icon={<Database className="size-4" />} index={0} />
        <StatCard label="Total uploaded records" value={totalRecords.toLocaleString("en-IN")} icon={<FileSpreadsheet className="size-4" />} index={1} />
        {anomalyRate !== null && <StatCard label="Combined anomaly rate" value={`${anomalyRate.toFixed(2)}%`} icon={<ShieldAlert className="size-4" />} accent={anomalyRecords > 0} index={2} />}
        <StatCard label="Analyses completed" value={`${visibleAnalyses.length} / ${visibleDatasets.length}`} icon={<BarChart3 className="size-4" />} index={3} />
      </div>}

      {visibleDatasets.length === 0 ? <EmptyState title="No dataset on this date" body="Choose another date or upload a dataset from Upload Center." actionLabel="Upload data" /> : null}
      {visibleDatasets.length > 0 && visibleAnalyses.length === 0 ? <EmptyState title="Dataset is stored but not analysed" body="Open Upload Center and re-run analysis for this dataset." actionLabel="Open Upload Center" /> : null}
      <div className="space-y-6">
        {visibleAnalyses.map(({ dataset, analysis }) => <section key={dataset.id} className="space-y-3">
          {selectedDatasetId === "all" && <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-lg font-semibold">{dataset.datasetType ?? dataset.fileName}</h2><span className="text-xs text-muted-foreground">{dataset.fileName}</span></div>}
          <DatasetInsights dataset={dataset} analysis={analysis} />
        </section>)}
      </div>
      {visibleDatasets.some((dataset) => !state?.analyses.some((analysis) => analysis.datasetId === dataset.id)) && <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">Some datasets for this date are stored but do not have a completed analysis yet. They are not included in the chart or anomaly aggregation.</div>}
      {anomalyAnalyses.length === 0 && <div className="mt-4 rounded-xl border border-border p-3 text-xs text-muted-foreground">Anomaly percentage is hidden because no completed Python anomaly analysis is available for this date. This avoids presenting an assumed 0%.</div>}
    </AppShell>
  );
}
