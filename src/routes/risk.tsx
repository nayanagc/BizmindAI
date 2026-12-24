import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ShieldAlert } from "lucide-react";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel, StatCard } from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";

export const Route = createFileRoute("/risk")({
  head: () => ({ meta: [{ title: "Risk Analysis — BizMind AI" }] }),
  component: RiskPage,
});

function RiskPage() {
  const { user } = useAuth();
  const { state, activeAnalysis, ready } = useWorkspace(user?.workspaceId, user?.demo === true);
  if (!ready) return <AppShell title="Risk Analysis" description="Loading evidence-based risk indicators…" />;
  if (!activeAnalysis) return <AppShell title="Risk Analysis" description="Risk signals supported by uploaded data"><EmptyState icon={ShieldAlert} title="No analysed dataset yet" body="Upload a dataset first. Risk indicators appear only when the available fields and analysis support them." /></AppShell>;

  const analysisComplete = activeAnalysis.anomalyStatus === "completed";
  const available = [
    ...(activeAnalysis.topCustomers.length ? [{ label: "Largest customer share", value: `${activeAnalysis.topCustomers[0]!.share.toFixed(1)}%`, note: "Share of the selected dataset's mapped customer metric." }] : []),
    ...(activeAnalysis.topVendors.length ? [{ label: "Largest vendor share", value: `${activeAnalysis.topVendors[0]!.share.toFixed(1)}%`, note: "Share of the selected dataset's mapped vendor metric." }] : []),
    ...(activeAnalysis.validation.checkedRows > 0 ? [{ label: "Validation warnings", value: String(activeAnalysis.validation.issues.filter((issue) => issue.level === "warning").length), note: "Warnings from the upload validation stage; not a fraud score." }] : []),
  ];

  return <AppShell title="Risk Analysis" description={`Evidence-based signals for ${activeAnalysis.datasetType ?? activeAnalysis.fileName}`}>
    <div className="mb-4 flex flex-wrap items-center gap-2"><Badge variant="secondary">{activeAnalysis.datasetType ?? "Dataset"}</Badge><Badge variant="outline">{activeAnalysis.reportDate ?? "Date not set"}</Badge><Badge variant="outline">{activeAnalysis.fileName}</Badge></div>
    {analysisComplete ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <StatCard label="Anomaly rate" value={`${(activeAnalysis.anomalyRate ?? 0).toFixed(2)}%`} icon={<ShieldAlert className="size-4" />} accent={(activeAnalysis.anomalyCount ?? 0) > 0} index={0} />
      <StatCard label="Flagged records" value={(activeAnalysis.anomalyCount ?? 0).toLocaleString("en-IN")} icon={<AlertTriangle className="size-4" />} index={1} />
      <StatCard label="Normal records" value={(activeAnalysis.normalCount ?? 0).toLocaleString("en-IN")} index={2} />
    </div> : <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><p className="font-medium">Anomaly analysis is not available for this dataset yet.</p><p className="mt-1 text-muted-foreground">No risk percentage is shown until the Python checks complete successfully.</p><Button size="sm" variant="outline" asChild className="mt-3"><Link to="/upload">Open Upload Center</Link></Button></div>}

    {available.length > 0 && <Panel title="Other data-supported indicators" subtitle="Only fields present in the selected analysis are included." className="mt-4">
      <div className="space-y-4">{available.map((item) => <div key={item.label}><div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{item.label}</span><strong>{item.value}</strong></div><p className="mt-1 text-xs text-muted-foreground">{item.note}</p></div>)}</div>
    </Panel>}

    {analysisComplete && activeAnalysis.anomalies.length > 0 && <Panel title="Risk review queue" subtitle="These findings require human verification; an anomaly is not proof of fraud." className="mt-4"><div className="space-y-3">{activeAnalysis.anomalies.map((item) => <div key={item.id} className="rounded-xl bg-muted/40 p-3"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{item.title}</strong><Badge variant={item.severity === "High" || item.severity === "Critical" ? "destructive" : "outline"}>{item.severity}</Badge>{item.category && <Badge variant="secondary">{item.category}</Badge>}</div><p className="mt-1 text-xs text-muted-foreground">{item.detail}</p></div>)}</div></Panel>}
    <p className="mt-4 text-xs text-muted-foreground">BizMind reports measurable indicators from the selected dataset. It does not generate a composite risk score unless a validated scoring model is implemented and documented.</p>
  </AppShell>;
}
