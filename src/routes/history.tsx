import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { History as HistoryIcon, Trash2, Eye } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/hooks";
import { deleteAnalysis, setActiveAnalysis, useWorkspace } from "@/lib/workspace-store";
import { inr } from "@/lib/format";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Analysis History — BizMind AI" },
      { name: "description", content: "Every dataset you have analysed, searchable and re-openable at any time." },
      { property: "og:title", content: "Analysis History — BizMind AI" },
      { property: "og:description", content: "Revisit past analyses and their results." },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { state } = useWorkspace(user?.workspaceId);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"new" | "health">("new");

  const rows = (state?.analyses ?? [])
    .filter((a) => a.fileName.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === "new"
        ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        : b.kpis.healthScore - a.kpis.healthScore,
    );

  const open = (id: string) => {
    if (!user) return;
    setActiveAnalysis(user.workspaceId, id);
    navigate({ to: "/analysis" });
  };

  return (
    <AppShell title="Analysis History" description="Every dataset analysed in this workspace" backTo="/dashboard">
      {!state?.analyses.length ? (
        <EmptyState icon={HistoryIcon} title="No analyses yet" body="Analyses appear here as soon as you upload and process a dataset." />
      ) : (
        <Panel title="Past analyses" subtitle={`${rows.length} records`}>
          <div className="mb-4 flex flex-wrap gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by file name…" className="max-w-xs" />
            <Button variant="outline" size="sm" onClick={() => setSort(sort === "new" ? "health" : "new")}>
              Sort: {sort === "new" ? "Newest" : "Health score"}
            </Button>
          </div>
          <div className="space-y-2.5">
            {rows.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-card/60 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium">{a.fileName}</p>
                    {a.sample && <Badge variant="outline">Sample</Badge>}
                    {state.activeAnalysisId === a.id && <Badge variant="secondary">Active</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {new Date(a.createdAt).toLocaleString("en-IN")} · {a.validation.checkedRows.toLocaleString("en-IN")} rows ·{" "}
                    {inr(a.kpis.revenue)} revenue · health {a.kpis.healthScore}/100 · {a.anomalies.length} anomalies
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => open(a.id)}>
                  <Eye className="mr-1.5 size-4" /> View
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (!user) return;
                    deleteAnalysis(user.workspaceId, a.id);
                    toast.success("Analysis deleted");
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </AppShell>
  );
}
