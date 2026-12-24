import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ShieldAlert, RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";
import { inr } from "@/lib/format";

export const Route = createFileRoute("/fraud")({
  head: () => ({ meta: [{ title: "Anomaly Review — BizMind AI" }] }),
  component: FraudPage,
});

const tooltipStyle = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--popover-foreground)" };

function FraudPage() {
  const { user } = useAuth();
  const { state, activeAnalysis, ready } = useWorkspace(user?.workspaceId, user?.demo === true);

  if (!ready) return <AppShell title="Anomaly Review" description="Loading workspace findings…"><Skeleton className="h-96 rounded-2xl" /></AppShell>;
  if (!activeAnalysis) return <AppShell title="Anomaly Review" description="Evidence-based review of unusual business records" backTo="/dashboard"><EmptyState icon={ShieldAlert} title="No analysed dataset yet" body="Upload and analyse a business dataset. BizMind will run the checks supported by its mapped fields." actionLabel="Open Upload Center" /></AppShell>;

  const completed = activeAnalysis.anomalyStatus === "completed";
  const anomalies = completed ? activeAnalysis.anomalies : [];
  const counts = ["Critical", "High", "Medium", "Low"].map((severity) => ({
    severity,
    count: anomalies.filter((item) => item.severity === severity).length,
  }));
  const categories = activeAnalysis.anomalyByCategory ?? [];
  const amountExposure = anomalies.reduce((sum, item) => sum + (typeof item.amount === "number" ? item.amount : 0), 0);
  const hasAmount = anomalies.some((item) => typeof item.amount === "number");

  return (
    <AppShell title="Anomaly Review" description={`Findings for ${activeAnalysis.datasetType ?? activeAnalysis.fileName}`} backTo="/dashboard">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{activeAnalysis.datasetType ?? "Dataset"}</Badge>
        <Badge variant="outline">{activeAnalysis.reportDate ?? "Date not set"}</Badge>
        <Badge variant="outline">{activeAnalysis.fileName}</Badge>
        {activeAnalysis.sample && <Badge variant="outline">Demo sample</Badge>}
      </div>

      {!completed ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 text-amber-600" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">Anomaly analysis has not completed</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {activeAnalysis.anomalyStatus === "unavailable"
                  ? "The Python processing service was unavailable when this dataset was uploaded. Start the local FastAPI service, then re-run checks from Upload Center."
                  : "No anomaly result is stored for this dataset yet. Run the checks from Upload Center before treating the dataset as reviewed."}
              </p>
              {(activeAnalysis.anomalyNotes ?? []).map((note, index) => <p key={index} className="mt-2 text-xs text-muted-foreground">{note}</p>)}
              <Button asChild size="sm" className="mt-3"><Link to="/upload"><RefreshCw className="mr-1.5 size-4" />Open Upload Center</Link></Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Anomaly rate</p><p className="mt-2 font-display text-2xl font-semibold">{(activeAnalysis.anomalyRate ?? 0).toFixed(2)}%</p><p className="mt-1 text-xs text-muted-foreground">Flagged records ÷ analysed records</p></div>
            <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Records analysed</p><p className="mt-2 font-display text-2xl font-semibold">{(activeAnalysis.kpis.transactions ?? 0).toLocaleString("en-IN")}</p></div>
            <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Flagged records</p><p className="mt-2 font-display text-2xl font-semibold">{(activeAnalysis.anomalyCount ?? 0).toLocaleString("en-IN")}</p></div>
            <div className="glass rounded-2xl p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Normal records</p><p className="mt-2 font-display text-2xl font-semibold">{(activeAnalysis.normalCount ?? 0).toLocaleString("en-IN")}</p></div>
          </div>

          {categories.length > 0 && <Panel title="Anomaly rate by category" subtitle="Each bar is the percentage of records flagged inside that category.">
            <ResponsiveContainer width="100%" height={Math.max(230, Math.min(480, categories.length * 32))}>
              <BarChart data={categories.slice(0, 20)} layout="vertical" margin={{ left: 16, right: 28 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tickFormatter={(value) => `${value}%`} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={145} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${Number(value ?? 0).toFixed(2)}%`, "Anomaly rate"]} />
                <Bar dataKey="rate" name="Anomaly rate" fill="var(--chart-4)" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Panel>}

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Panel title="Severity distribution" subtitle="Count of flagged records by severity">
              <div className="space-y-3">
                {counts.map((item) => <div key={item.severity} className="flex items-center justify-between rounded-lg bg-muted/35 px-3 py-2 text-sm"><span>{item.severity}</span><strong>{item.count}</strong></div>)}
              </div>
            </Panel>
            <Panel title="Engine and coverage" subtitle="The methods actually used for this scan" className="lg:col-span-2">
              <p className="text-sm font-medium">{activeAnalysis.anomalyEngine || "Rule-based checks"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Anomaly flags are review signals, not proof of fraud. Verify source documents, business context and approvals before taking action.</p>
              {(activeAnalysis.anomalyNotes ?? []).length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{activeAnalysis.anomalyNotes!.map((note, index) => <li key={index}>{note}</li>)}</ul>}
            </Panel>
          </div>

          <Panel title="Flagged records" subtitle={`${anomalies.length} record(s) require review`} className="mt-4">
            {anomalies.length === 0 ? <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-success" />No records were flagged by the checks that ran. This does not guarantee the dataset is fraud-free.</p> : <div className="space-y-3">{anomalies.map((item) => <div key={item.id} className="rounded-xl bg-muted/40 p-4">
              <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{item.title}</p><Badge variant={item.severity === "Critical" || item.severity === "High" ? "destructive" : "outline"}>{item.severity}</Badge>{item.category && <Badge variant="secondary">{item.category}</Badge>}</div>
              <p className="mt-2 text-sm text-muted-foreground">{item.detail}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {typeof item.rowIndex === "number" && <span>Source row: {item.rowIndex + 1}</span>}
                {item.field && <span>Field: {item.field}</span>}
                {typeof item.value === "number" && <span>Observed: {item.value.toLocaleString("en-IN")}</span>}
                {typeof item.amount === "number" && <span>Amount: {inr(item.amount)}</span>}
                {item.method && <span>Method: {item.method}</span>}
              </div>
            </div>)}</div>}
          </Panel>
          {hasAmount && <p className="mt-3 text-xs text-muted-foreground">Sum of amounts on flagged rows: {inr(amountExposure)}. This is not a confirmed loss estimate.</p>}
        </>
      )}
    </AppShell>
  );
}
