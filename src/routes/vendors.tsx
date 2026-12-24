import { createFileRoute } from "@tanstack/react-router";
import { Truck, Download } from "lucide-react";
import { useState } from "react";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";
import { inr } from "@/lib/format";
import { exportRowsCsv } from "@/lib/services/report.service";

export const Route = createFileRoute("/vendors")({
  head: () => ({
    meta: [
      { title: "Vendors — BizMind AI" },
      { name: "description", content: "Vendor spend, payment terms and supplier risk in one view." },
      { property: "og:title", content: "Vendors — BizMind AI" },
      { property: "og:description", content: "Track supplier spend concentration and payment exposure." },
    ],
  }),
  component: VendorsPage,
});

function VendorsPage() {
  const { user } = useAuth();
  const { state } = useWorkspace(user?.workspaceId);
  const [q, setQ] = useState("");
  const rows = (state?.vendors ?? []).filter((v) => v.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <AppShell
      title="Vendors"
      description="Supplier spend, terms and risk"
      backTo="/dashboard"
      actions={
        rows.length ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              exportRowsCsv(
                "vendors.csv",
                rows.map((v) => ({
                  Name: v.name,
                  Spend: v.spend,
                  Transactions: v.transactions,
                  Outstanding: v.outstanding,
                  Terms: v.paymentTerms,
                  Risk: v.risk,
                })),
              )
            }
          >
            <Download className="mr-1.5 size-4" /> Export
          </Button>
        ) : null
      }
    >
      {!state?.vendors.length ? (
        <EmptyState
          icon={Truck}
          title="No vendors yet"
          body="Analyse a dataset and BizMind will build your supplier book automatically."
        />
      ) : (
        <Panel title="Vendor book" subtitle={`${rows.length} suppliers`}>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search vendors…" className="mb-4 max-w-xs" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="pb-3">Vendor</th>
                  <th className="pb-3">Spend</th>
                  <th className="pb-3">Txns</th>
                  <th className="pb-3">Outstanding</th>
                  <th className="pb-3">Terms</th>
                  <th className="pb-3">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((v) => (
                  <tr key={v.id}>
                    <td className="py-3 font-medium">{v.name}</td>
                    <td className="py-3">{inr(v.spend)}</td>
                    <td className="py-3 text-muted-foreground">{v.transactions}</td>
                    <td className="py-3">{inr(v.outstanding)}</td>
                    <td className="py-3 text-muted-foreground">{v.paymentTerms}</td>
                    <td className="py-3">
                      <Badge variant={v.risk === "High" ? "destructive" : v.risk === "Medium" ? "secondary" : "outline"}>
                        {v.risk}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </AppShell>
  );
}
