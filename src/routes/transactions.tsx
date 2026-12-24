import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, Download, Filter, ArrowLeftRight } from "lucide-react";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";
import { exportRowsCsv } from "@/lib/services/report.service";
import { inr } from "@/lib/format";

export const Route = createFileRoute("/transactions")({
  head: () => ({
    meta: [
      { title: "Transactions — BizMind AI" },
      { name: "description", content: "Search, filter and review every credit and debit in your business ledger." },
      { property: "og:title", content: "Transactions — BizMind AI" },
      { property: "og:description", content: "Complete ledger with AI risk scoring on every transaction." },
    ],
  }),
  component: TransactionsPage,
});

function TransactionsPage() {
  const { user } = useAuth();
  const { state, ready } = useWorkspace(user?.workspaceId);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [risk, setRisk] = useState("all");

  const all = state?.transactions ?? [];
  const rows = useMemo(
    () =>
      all.filter(
        (t) =>
          (t.party.toLowerCase().includes(q.toLowerCase()) || t.id.toLowerCase().includes(q.toLowerCase())) &&
          (status === "all" || t.status === status) &&
          (risk === "all" || t.risk === risk),
      ),
    [all, q, status, risk],
  );

  const credits = rows.filter((r) => r.type === "Credit").reduce((s, r) => s + r.amount, 0);
  const debits = rows.filter((r) => r.type === "Debit").reduce((s, r) => s + r.amount, 0);

  if (!ready) {
    return (
      <AppShell title="Transactions" description="Loading ledger…" backTo="/dashboard">
        <Skeleton className="h-96 rounded-2xl" />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Transactions"
      description="Every credit and debit, scored for risk"
      backTo="/dashboard"
      actions={
        rows.length ? (
          <Button
            variant="outline"
            size="sm"
            className="hidden sm:flex"
            onClick={() =>
              exportRowsCsv(
                "transactions.csv",
                rows.map((t) => ({
                  ID: t.id,
                  Date: t.date,
                  Party: t.party,
                  Category: t.category,
                  Type: t.type,
                  Amount: t.amount,
                  Risk: t.risk,
                  Status: t.status,
                })),
              )
            }
          >
            <Download className="mr-1.5 size-4" /> Export
          </Button>
        ) : null
      }
    >
      {!all.length ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No ledger records yet"
          body="Your ledger is built from analysed datasets. Upload a statement or ledger export to populate it."
        />
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            {[
              { k: "Matching records", v: String(rows.length) },
              { k: "Total inflow", v: inr(credits) },
              { k: "Total outflow", v: inr(debits) },
            ].map((s) => (
              <div key={s.k} className="glass rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">{s.k}</p>
                <p className="mt-2 font-display text-xl font-semibold">{s.v}</p>
              </div>
            ))}
          </div>

          <Panel title="Ledger" subtitle={`${all.length} records in this workspace`}>
            <div className="mb-4 flex flex-wrap gap-2">
              <div className="relative min-w-56 flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Search party or transaction ID" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
              </div>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-40">
                  <Filter className="mr-1 size-3.5" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["all", "Completed", "Pending", "Flagged", "Failed"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s === "all" ? "All statuses" : s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={risk} onValueChange={setRisk}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["all", "Low", "Medium", "High"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s === "all" ? "All risk" : `${s} risk`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Transaction</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-mono text-xs">{t.id}</TableCell>
                      <TableCell className="text-muted-foreground">{t.date}</TableCell>
                      <TableCell className="font-medium">{t.party}</TableCell>
                      <TableCell className="text-muted-foreground">{t.category}</TableCell>
                      <TableCell>{t.type}</TableCell>
                      <TableCell className={`text-right font-medium ${t.type === "Credit" ? "text-success" : ""}`}>
                        {inr(t.amount)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={t.risk === "High" ? "destructive" : t.risk === "Medium" ? "outline" : "secondary"}>
                          {t.risk}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={t.status === "Flagged" || t.status === "Failed" ? "destructive" : "secondary"}>
                          {t.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                        No transactions match your filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Panel>
        </>
      )}
    </AppShell>
  );
}
