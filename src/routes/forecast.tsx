import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, TrendingDown, TrendingUp, Minus, LineChart as LineChartIcon, RefreshCw } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";
import { getPythonForecast, type PythonForecastResult } from "@/lib/services/ai-api.service";
import { buildForecast, numberValue } from "@/lib/services/analysis.service";
import type { Dataset } from "@/lib/types";
import { inr } from "@/lib/format";

export const Route = createFileRoute("/forecast")({
  head: () => ({ meta: [{ title: "Forecasting — BizMind AI" }] }),
  component: ForecastPage,
});

const norm = (value: string) => value.toLowerCase().replace(/[_-]+/g, " ").trim();
const dateKey = (value: unknown, fallback: string) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  const text = String(value ?? "").trim();
  const iso = text.match(/^(20\d{2}-\d{2}-\d{2})/);
  if (iso) return iso[1]!;
  const dmy = text.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](20\d{2})/);
  if (dmy) return `${dmy[3]}-${String(Number(dmy[2])).padStart(2, "0")}-${String(Number(dmy[1])).padStart(2, "0")}`;
  return fallback;
};

function matchingDatasets(dataset: Dataset | null, datasets: Dataset[]) {
  if (!dataset) return [];
  return datasets.filter((item) => item.rawRows?.length && item.datasetType?.toLowerCase() === dataset.datasetType?.toLowerCase());
}

function collectSeries(datasets: Dataset[], role: "revenue" | "expense") {
  const result: { date: string; value: number }[] = [];
  for (const dataset of datasets) {
    const rows = dataset.rawRows ?? [];
    if (!rows.length) continue;
    const columns = Object.keys(rows[0] ?? {});
    const mappings = dataset.columnMappings ?? {};
    const dateField = mappings.date && columns.includes(mappings.date) ? mappings.date : columns.find((field) => /date|timestamp/i.test(field));
    const datasetHint = norm(`${dataset.datasetType ?? ""} ${dataset.description ?? ""}`);
    const valueField = role === "expense"
      ? (mappings.debit && columns.includes(mappings.debit)
        ? mappings.debit
        : columns.find((field) => /expense|debit|cost/i.test(field))
          ?? (mappings.amount && columns.includes(mappings.amount) && /expense|purchase|cost/i.test(datasetHint) ? mappings.amount : undefined))
      : (mappings.credit && columns.includes(mappings.credit)
        ? mappings.credit
        : columns.find((field) => /revenue|sales amount|total sales|^sales$|^income$|credit/i.test(field))
          ?? (mappings.amount && columns.includes(mappings.amount) && (/sales|revenue|income|turnover/i.test(datasetHint) || /sales|revenue|income|credit/i.test(mappings.amount)) ? mappings.amount : undefined));
    if (!valueField) continue;
    for (const row of rows) {
      const value = numberValue(row[valueField]);
      if (value === null) continue;
      const rawDate = dateField ? row[dateField] : undefined;
      const date = dateKey(rawDate, dataset.reportDate ?? "");
      if (date) result.push({ date, value });
    }
  }
  return result;
}

function ForecastPage() {
  const { user } = useAuth();
  const { state, activeAnalysis, ready } = useWorkspace(user?.workspaceId, user?.demo === true);
  const activeDataset = state?.datasets.find((dataset) => dataset.id === activeAnalysis?.datasetId) ?? state?.datasets.find((dataset) => dataset.rawRows?.length) ?? null;
  const [horizon, setHorizon] = useState<30 | 60 | 90>(30);
  const [revenueResult, setRevenueResult] = useState<PythonForecastResult | null>(null);
  const [expenseResult, setExpenseResult] = useState<PythonForecastResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryIndex, setRetryIndex] = useState(0);

  const related = useMemo(() => matchingDatasets(activeDataset, state?.datasets ?? []), [activeDataset?.id, activeDataset?.datasetType, state?.datasets]);
  const revenueRows = useMemo(() => collectSeries(related, "revenue"), [related]);
  const expenseRows = useMemo(() => collectSeries(related, "expense"), [related]);

  useEffect(() => {
    if (!ready || !activeDataset) return;
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      setRevenueResult(null);
      setExpenseResult(null);
      try {
        const calls: Promise<void>[] = [];
        if (revenueRows.length) calls.push(getPythonForecast(revenueRows, "date", "value", horizon).then((value) => { if (!cancelled) setRevenueResult(value); }));
        if (expenseRows.length) calls.push(getPythonForecast(expenseRows, "date", "value", horizon).then((value) => { if (!cancelled) setExpenseResult(value); }));
        if (!calls.length) throw new Error("No mapped revenue or expense series was found for this dataset type. Map an amount, credit, debit or sales column in Upload Center.");
        await Promise.all(calls);
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "The local Python forecast service is unavailable.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [ready, activeDataset?.id, horizon, revenueRows, expenseRows, retryIndex]);

  if (!ready) return <AppShell title="Forecasting" description="Loading workspace history…"><Skeleton className="h-96 rounded-2xl" /></AppShell>;
  if (user?.demo && activeAnalysis?.sample) {
    const demoForecast = buildForecast(activeAnalysis, horizon);
    return <AppShell title="Forecasting" description="Demo forecast · intentionally sample data" backTo="/dashboard" actions={<div className="flex gap-1.5">{([30, 60, 90] as const).map((days) => <Button key={days} size="sm" variant={horizon === days ? "default" : "outline"} onClick={() => setHorizon(days)}>{days}d</Button>)}</div>}>
      <Badge variant="secondary">Demo Mode · Sample forecast</Badge>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><div className="glass rounded-2xl p-5"><p className="text-xs text-muted-foreground">Projected revenue</p><p className="mt-2 text-xl font-semibold">{inr(demoForecast.revenue)}</p></div><div className="glass rounded-2xl p-5"><p className="text-xs text-muted-foreground">Projected expenses</p><p className="mt-2 text-xl font-semibold">{inr(demoForecast.expenses)}</p></div><div className="glass rounded-2xl p-5"><p className="text-xs text-muted-foreground">Projected cash flow</p><p className="mt-2 text-xl font-semibold">{inr(demoForecast.cashFlow)}</p></div></div>
      {demoForecast.insufficient ? <EmptyState title="Insufficient demo history" body="The demo workspace does not contain enough monthly periods." /> : <Panel title="Demo trend" subtitle="Illustrative only — not real business data"><ResponsiveContainer width="100%" height={300}><AreaChart data={demoForecast.series}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="day" /><YAxis /><Tooltip /><Area dataKey="actual" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.12} /><Line dataKey="predicted" stroke="var(--chart-2)" strokeDasharray="6 4" /></AreaChart></ResponsiveContainer></Panel>}
    </AppShell>;
  }
  if (!activeDataset) return <AppShell title="Forecasting" description="No dataset uploaded"><EmptyState icon={LineChartIcon} title="No business data to forecast" body="Upload dated sales, revenue or expense data first. Forecasting requires at least three distinct monthly periods." /></AppShell>;

  const revenueReady = revenueResult?.status === "completed";
  const expenseReady = expenseResult?.status === "completed";
  const projectedRevenue = revenueReady ? (revenueResult.forecast ?? []).reduce((sum, point) => sum + point.predicted, 0) : null;
  const projectedExpenses = expenseReady ? (expenseResult.forecast ?? []).reduce((sum, point) => sum + point.predicted, 0) : null;
  const projectedCashFlow = projectedRevenue !== null && projectedExpenses !== null ? projectedRevenue - projectedExpenses : null;
  const history = revenueResult?.historical ?? [];
  const future = revenueResult?.forecast ?? [];
  const chartData = [
    ...history.map((point) => ({ day: point.date.slice(0, 7), actual: point.actual, predicted: null as number | null, lower: null as number | null, upper: null as number | null })),
    ...future.map((point) => ({ day: point.date.slice(0, 7), actual: null as number | null, predicted: point.predicted, lower: point.lower, upper: point.upper })),
  ];
  const trend = future.length >= 2 ? future.at(-1)!.predicted > future[0]!.predicted ? "Up" : future.at(-1)!.predicted < future[0]!.predicted ? "Down" : "Flat" : "Flat";
  const TrendIcon = trend === "Up" ? TrendingUp : trend === "Down" ? TrendingDown : Minus;
  const insufficient = !error && !loading && !revenueReady && !expenseReady;

  return (
    <AppShell title="Forecasting" description={`Local Python baseline forecast · ${activeDataset.datasetType ?? activeDataset.fileName} · ${related.length} matching upload(s)`} backTo="/dashboard" actions={<div className="flex gap-1.5">{([30, 60, 90] as const).map((days) => <Button key={days} size="sm" variant={horizon === days ? "default" : "outline"} onClick={() => setHorizon(days)}>{days}d</Button>)}</div>}>
      {loading && <Skeleton className="h-48 rounded-2xl" />}
      {error && <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" /><div><p className="font-medium">Forecast could not be calculated</p><p className="mt-1 text-muted-foreground">{error}</p><Button size="sm" variant="outline" className="mt-3" onClick={() => setRetryIndex((value) => value + 1)}><RefreshCw className="mr-1.5 size-4" />Retry</Button></div></div>}
      {insufficient && <EmptyState icon={LineChartIcon} title="More monthly history is required" body={`The backend needs at least three distinct monthly periods for this dataset type. Revenue periods found: ${revenueResult?.observations ?? 0}; expense periods found: ${expenseResult?.observations ?? 0}. Upload more monthly files or include a mapped transaction date column.`} />}
      {!loading && !error && (revenueReady || expenseReady) && <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {projectedRevenue !== null && <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Projected revenue · {horizon}d</p><p className="mt-2 font-display text-xl font-semibold">{inr(projectedRevenue)}</p></div>}
          {projectedExpenses !== null && <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Projected expenses · {horizon}d</p><p className="mt-2 font-display text-xl font-semibold">{inr(projectedExpenses)}</p></div>}
          {projectedCashFlow !== null && <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Projected net cash flow · {horizon}d</p><p className="mt-2 font-display text-xl font-semibold">{inr(projectedCashFlow)}</p></div>}
          <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Monthly observations</p><p className="mt-2 font-display text-xl font-semibold">{Math.max(revenueResult?.observations ?? 0, expenseResult?.observations ?? 0)}</p></div>
        </div>
        {revenueReady && chartData.length > 0 && <Panel title="Revenue history and projection" subtitle={`${revenueResult.method}. ${revenueResult.disclaimer ?? ""}`} action={<Badge variant="secondary" className="gap-1"><TrendIcon className="size-3.5" />{trend}</Badge>} className="mt-4">
          <ResponsiveContainer width="100%" height={320}><AreaChart data={chartData}><defs><linearGradient id="forecastBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.32} /><stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} /><XAxis dataKey="day" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} /><YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} /><Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: "12px", fontSize: "12px" }} /><Area dataKey="upper" stroke="none" fill="url(#forecastBand)" name="Upper band" /><Area dataKey="lower" stroke="none" fill="var(--card)" fillOpacity={0.85} name="Lower band" /><Line type="monotone" dataKey="actual" stroke="var(--chart-1)" strokeWidth={2.5} dot={false} name="Actual" /><Line type="monotone" dataKey="predicted" stroke="var(--chart-2)" strokeWidth={2.5} strokeDasharray="6 4" dot={false} name="Projected" /></AreaChart></ResponsiveContainer>
        </Panel>}
        {expenseReady && <Panel title="Expense projection" subtitle={`${expenseResult.method}. This is a baseline trend, not a guaranteed outcome.`} className="mt-4"><div className="grid gap-3 sm:grid-cols-2">{(expenseResult.forecast ?? []).map((point) => <div key={point.date} className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">{point.date}</p><p className="mt-1 font-semibold">{inr(point.predicted)}</p><p className="mt-1 text-xs text-muted-foreground">Range {inr(point.lower)} – {inr(point.upper)}</p></div>)}</div></Panel>}
        <Panel title="Method and limitations" subtitle="Transparent baseline forecasting"><p className="text-sm text-muted-foreground">The backend groups the selected dataset type by calendar month and fits a linear trend. It requires at least three distinct months. It does not currently model seasonality, holidays or external economic factors, so use it as a planning signal and validate it before making financial decisions.</p></Panel>
      </>}
    </AppShell>
  );
}
