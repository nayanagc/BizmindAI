import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FileText, ScanLine, Download, Eye } from "lucide-react";
import { toast } from "sonner";

import { AppShell, EmptyState } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/hooks";
import { useWorkspace } from "@/lib/workspace-store";
import { exportRowsCsv } from "@/lib/services/report.service";
import { inr } from "@/lib/format";
import type { Invoice } from "@/lib/types";

export const Route = createFileRoute("/invoices")({
  head: () => ({
    meta: [
      { title: "Invoice Management — BizMind AI" },
      { name: "description", content: "Track invoices, GST details, payment status and OCR extraction confidence." },
      { property: "og:title", content: "Invoice Management — BizMind AI" },
      { property: "og:description", content: "GST-aware invoice tracking with OCR document intake." },
    ],
  }),
  component: InvoicesPage,
});

function InvoicesPage() {
  const { user } = useAuth();
  const { state, ready } = useWorkspace(user?.workspaceId);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Invoice | null>(null);

  const invoices = state?.invoices ?? [];
  const rows = invoices.filter(
    (i) => i.party.toLowerCase().includes(q.toLowerCase()) || i.number.toLowerCase().includes(q.toLowerCase()),
  );

  const totals = {
    outstanding: invoices.filter((i) => i.status !== "Paid").reduce((s, i) => s + i.total, 0),
    overdue: invoices.filter((i) => i.status === "Overdue").reduce((s, i) => s + i.total, 0),
    paid: invoices.filter((i) => i.status === "Paid").reduce((s, i) => s + i.total, 0),
  };
  const needsReview = invoices.filter((i) => i.ocr === "Review").length;

  if (!ready) {
    return (
      <AppShell title="Invoice Management" description="Loading invoices…" backTo="/dashboard">
        <Skeleton className="h-96 rounded-2xl" />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Invoice Management"
      description="Invoices with GST details and OCR extraction state"
      backTo="/dashboard"
      actions={
        rows.length ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportRowsCsv(
                "invoices.csv",
                rows.map((i) => ({
                  Number: i.number,
                  Party: i.party,
                  GSTIN: i.gst,
                  Date: i.date,
                  Due: i.dueDate,
                  Subtotal: i.subtotal,
                  Tax: i.tax,
                  Total: i.total,
                  Status: i.status,
                  OCR: i.ocr,
                })),
              )
            }
          >
            <Download className="mr-1.5 size-4" /> Export
          </Button>
        ) : null
      }
    >
      {!invoices.length ? (
        <EmptyState
          icon={FileText}
          title="No invoices yet"
          body="Upload a PDF or scanned invoice in the Upload Center — OCR extracts the number, GSTIN, line items and totals automatically."
        />
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-4">
            {[
              { k: "Total invoices", v: String(invoices.length) },
              { k: "Outstanding", v: inr(totals.outstanding) },
              { k: "Overdue", v: inr(totals.overdue) },
              { k: "Paid", v: inr(totals.paid) },
            ].map((s) => (
              <div key={s.k} className="glass rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">{s.k}</p>
                <p className="mt-2 font-display text-xl font-semibold">{s.v}</p>
              </div>
            ))}
          </div>

          <div className="surface-panel mb-4 flex flex-wrap items-center gap-3 rounded-2xl p-5">
            <span className="gradient-brand flex size-10 items-center justify-center rounded-xl">
              <ScanLine className="size-5 text-brand-foreground" />
            </span>
            <div className="min-w-56 flex-1">
              <p className="text-sm font-semibold">OCR extraction</p>
              <p className="text-xs text-muted-foreground">
                {needsReview
                  ? `${needsReview} invoice${needsReview > 1 ? "s" : ""} extracted with low confidence and flagged for review.`
                  : "All extracted invoices passed the confidence threshold."}
              </p>
            </div>
            <Badge variant={needsReview ? "destructive" : "secondary"}>
              {needsReview ? `${needsReview} to review` : "Clean"}
            </Badge>
          </div>

          <Panel title="Invoices" subtitle={`${rows.length} shown`}>
            <Input
              placeholder="Search invoice number or party"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="mb-4 max-w-sm"
            />
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>GSTIN</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>OCR</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="font-mono text-xs">
                        <span className="flex items-center gap-2">
                          <FileText className="size-3.5 text-muted-foreground" />
                          {i.number}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium">{i.party}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{i.gst}</TableCell>
                      <TableCell className="text-right font-medium">{inr(i.total)}</TableCell>
                      <TableCell>
                        <Badge variant={i.status === "Overdue" ? "destructive" : i.status === "Paid" ? "secondary" : "outline"}>
                          {i.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={i.ocr === "Review" ? "destructive" : "outline"}>{i.ocr}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{i.date}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" aria-label="View invoice" onClick={() => setSelected(i)}>
                          <Eye className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Download invoice"
                          onClick={() => {
                            exportRowsCsv(`${i.number}.csv`, [
                              { Number: i.number, Party: i.party, GSTIN: i.gst, Subtotal: i.subtotal, Tax: i.tax, Total: i.total },
                              ...(i.items ?? []).map((it) => ({
                                Number: it.description,
                                Party: "",
                                GSTIN: "",
                                Subtotal: it.qty,
                                Tax: it.rate,
                                Total: it.qty * it.rate,
                              })),
                            ]);
                            toast.success(`${i.number} exported`);
                          }}
                        >
                          <Download className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Panel>

          {selected && (
            <Panel
              title={`Invoice ${selected.number}`}
              subtitle={`${selected.party} · ${selected.direction}`}
              className="mt-4"
              action={
                <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                  Close
                </Button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-4">
                {[
                  ["GSTIN", selected.gst],
                  ["Date", selected.date],
                  ["Due", selected.dueDate],
                  ["Total", inr(selected.total)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-muted/50 p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">{k}</p>
                    <p className="mt-1 text-sm font-medium">{v}</p>
                  </div>
                ))}
              </div>
              {selected.items?.length ? (
                <Table className="mt-4">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selected.items.map((it, idx) => (
                      <TableRow key={idx}>
                        <TableCell>{it.description}</TableCell>
                        <TableCell className="text-right">{it.qty}</TableCell>
                        <TableCell className="text-right">{inr(it.rate)}</TableCell>
                        <TableCell className="text-right font-medium">{inr(it.qty * it.rate)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">No line items were extracted for this invoice.</p>
              )}
            </Panel>
          )}
        </>
      )}
    </AppShell>
  );
}
