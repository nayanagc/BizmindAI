import { createFileRoute } from "@tanstack/react-router";
import { Users, Download } from "lucide-react";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";
import { inr } from "@/lib/format";
import { exportRowsCsv } from "@/lib/services/report.service";
import { useState } from "react";

export const Route = createFileRoute("/customers")({
  head: () => ({
    meta: [
      { title: "Customers — BizMind AI" },
      { name: "description", content: "Customer revenue, outstanding balances and AI risk scoring." },
      { property: "og:title", content: "Customers — BizMind AI" },
      { property: "og:description", content: "Understand who drives your revenue and where the risk sits." },
    ],
  }),
  component: CustomersPage,
});

function CustomersPage() {
  const { user } = useAuth();
  const { state } = useWorkspace(user?.workspaceId);
  const [q, setQ] = useState("");
  const rows = (state?.customers ?? []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <AppShell
      title="Customers"
      description="Revenue contribution and credit exposure by account"
      backTo="/dashboard"
      actions={
        rows.length ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              exportRowsCsv(
                "customers.csv",
                rows.map((c) => ({
                  Name: c.name,
                  Revenue: c.revenue,
                  Transactions: c.transactions,
                  Outstanding: c.outstanding,
                  Risk: c.risk,
                })),
              )
            }
          >
            <Download className="mr-1.5 size-4" /> Export
          </Button>
        ) : null
      }
    >
      {!state?.customers.length ? (
        <EmptyState
          icon={Users}
          title="No customers yet"
          body="Upload and analyse a dataset and BizMind will build your customer book automatically."
        />
      ) : (
        <Panel title="Customer book" subtitle={`${rows.length} accounts`}>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search customers…"
            className="mb-4 max-w-xs"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="pb-3">Customer</th>
                  <th className="pb-3">Revenue</th>
                  <th className="pb-3">Txns</th>
                  <th className="pb-3">Outstanding</th>
                  <th className="pb-3">Risk</th>
                  <th className="pb-3">Last activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 font-medium">{c.name}</td>
                    <td className="py-3">{inr(c.revenue)}</td>
                    <td className="py-3 text-muted-foreground">{c.transactions}</td>
                    <td className="py-3">{inr(c.outstanding)}</td>
                    <td className="py-3">
                      <Badge variant={c.risk === "High" ? "destructive" : c.risk === "Medium" ? "secondary" : "outline"}>
                        {c.risk}
                      </Badge>
                    </td>
                    <td className="py-3 text-muted-foreground">{c.lastActivity}</td>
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
