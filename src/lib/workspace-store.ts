import { useCallback, useEffect, useState } from "react";

import type {
  Analysis,
  AppNotification,
  BusinessReport,
  Conversation,
  Customer,
  Dataset,
  DatasetTypeConfig,
  Invoice,
  Message,
  NotificationKind,
  Transaction,
  Vendor,
} from "@/lib/types";
import { chooseMetricField, findField, numberValue, sampleAnalysis, uid } from "@/lib/services/analysis.service";
import { idbGet, idbSet, WORKSPACE_STORE } from "@/lib/db/indexeddb";
import { transactions as mockTxns, invoices as mockInvoices, topCustomers, topVendors } from "@/lib/mock-data";

export interface WorkspaceState {
  workspaceId: string;
  datasets: Dataset[];
  datasetTypes: DatasetTypeConfig[];
  analyses: Analysis[];
  transactions: Transaction[];
  invoices: Invoice[];
  customers: Customer[];
  vendors: Vendor[];
  conversations: Conversation[];
  reports: BusinessReport[];
  notifications: AppNotification[];
  activeAnalysisId: string | null;
}

const EVENT = "bizmind-workspace";
const nowIso = () => new Date().toISOString();

function emptyState(ws: string): WorkspaceState {
  return {
    workspaceId: ws,
    datasets: [],
    datasetTypes: [],
    analyses: [],
    transactions: [],
    invoices: [],
    customers: [],
    vendors: [],
    conversations: [],
    reports: [],
    notifications: [],
    activeAnalysisId: null,
  };
}

function seedDemoEntities(ws: string, state: WorkspaceState) {
  state.transactions = mockTxns.map((t) => ({ ...t, workspaceId: ws, analysisId: state.activeAnalysisId ?? undefined }));
  state.invoices = mockInvoices.map((inv) => ({
    id: uid("inv"), workspaceId: ws, number: inv.number, party: inv.vendor, direction: "Payable" as const, gst: inv.gst,
    date: inv.uploadedAt, dueDate: inv.uploadedAt, subtotal: Math.round(inv.amount / 1.18), tax: inv.amount - Math.round(inv.amount / 1.18), discount: 0, total: inv.amount,
    status: inv.status === "Processing" ? "Pending" : inv.status, ocr: inv.ocr,
  }));
  state.customers = topCustomers.map((c, i) => ({ id: uid("cus"), workspaceId: ws, name: c.name, revenue: c.value, transactions: 18 + i * 7, outstanding: 0, risk: "Low", lastActivity: state.datasets[0]?.reportDate ?? new Date().toISOString().slice(0, 10) }));
  state.vendors = topVendors.map((v, i) => ({ id: uid("ven"), workspaceId: ws, name: v.name, spend: v.value, transactions: 10 + i * 5, outstanding: 0, paymentTerms: "Net 30", risk: "Low", lastActivity: state.datasets[0]?.reportDate ?? new Date().toISOString().slice(0, 10) }));
}

function seededState(ws: string): WorkspaceState {
  const analysis = sampleAnalysis(ws);
  const state = emptyState(ws);
  state.datasets = [{ id: analysis.datasetId, workspaceId: ws, fileName: analysis.fileName, fileType: "csv", sizeBytes: 184_320, uploadedAt: analysis.createdAt, rows: analysis.validation.checkedRows, datasetType: "Demo Business Ledger", description: "Demo financial dataset", reportDate: analysis.createdAt.slice(0, 10), categoryColumn: "Category", rawRows: [] }];
  state.analyses = [analysis];
  state.activeAnalysisId = analysis.id;
  seedDemoEntities(ws, state);
  state.notifications = [{ id: uid("ntf"), workspaceId: ws, kind: "Analysis", title: "Demo dataset analysed", detail: `${analysis.fileName} · ${analysis.validation.checkedRows} records`, createdAt: nowIso(), read: false, href: "/analysis" }];
  return state;
}

export async function loadWorkspace(ws: string, demo = false): Promise<WorkspaceState> {
  if (typeof window === "undefined") return emptyState(ws);
  const isDemo = demo || ws === "ws_demo";
  try {
    const existing = await idbGet<WorkspaceState>(WORKSPACE_STORE, ws);
    if (existing) {
      const normalized = { ...emptyState(ws), ...existing, workspaceId: ws, datasetTypes: existing.datasetTypes ?? [] };
      // Demo is always allowed to keep its intentionally seeded records.
      // Real workspaces containing old demo seeds are migrated back to a clean state.
      if (!isDemo && normalized.analyses.some((a) => a.sample)) {
        const fresh = emptyState(ws);
        await saveWorkspace(fresh);
        return fresh;
      }
      return normalized;
    }
  } catch {
    // Create fresh state below.
  }
  const fresh = isDemo ? seededState(ws) : emptyState(ws);
  await saveWorkspace(fresh);
  return fresh;
}

export async function saveWorkspace(state: WorkspaceState) {
  if (typeof window === "undefined") return;
  await idbSet(WORKSPACE_STORE, state.workspaceId, state);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: state.workspaceId }));
}

export async function updateWorkspace(ws: string, fn: (state: WorkspaceState) => WorkspaceState | Promise<WorkspaceState>) {
  const current = await loadWorkspace(ws, ws === "ws_demo");
  const next = await fn(current);
  await saveWorkspace(next);
  return next;
}

export async function resetWorkspace(ws: string, demo = false) {
  const fresh = demo ? seededState(ws) : emptyState(ws);
  await saveWorkspace(fresh);
  return fresh;
}

export async function clearWorkspaceData(ws: string) {
  return resetWorkspace(ws, false);
}

export async function pushNotification(ws: string, kind: NotificationKind, title: string, detail?: string, href?: string) {
  return updateWorkspace(ws, (s) => ({
    ...s,
    notifications: [{ id: uid("ntf"), workspaceId: ws, kind, title, detail, createdAt: nowIso(), read: false, href }, ...s.notifications].slice(0, 60),
  }));
}

export async function markNotificationsRead(ws: string, id?: string) {
  return updateWorkspace(ws, (s) => ({ ...s, notifications: s.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n)) }));
}

export async function clearNotifications(ws: string) {
  return updateWorkspace(ws, (s) => ({ ...s, notifications: [] }));
}

export async function saveDatasetType(ws: string, config: Omit<DatasetTypeConfig, "id" | "workspaceId" | "createdAt" | "updatedAt">) {
  return updateWorkspace(ws, (s) => {
    const existing = s.datasetTypes.find((d) => d.name.toLowerCase() === config.name.trim().toLowerCase());
    const now = nowIso();
    const next: DatasetTypeConfig = existing
      ? { ...existing, ...config, name: config.name.trim(), updatedAt: now }
      : { id: uid("dst"), workspaceId: ws, ...config, name: config.name.trim(), createdAt: now, updatedAt: now };
    return { ...s, datasetTypes: [next, ...s.datasetTypes.filter((d) => d.id !== next.id)] };
  });
}

export async function commitAnalysis(ws: string, dataset: Dataset, analysis: Analysis) {
  return updateWorkspace(ws, (s) => {
    const rows = dataset.rawRows ?? [];
    const date = dataset.reportDate ?? analysis.createdAt.slice(0, 10);

    const customerField = dataset.columnMappings?.customer ?? findField(rows, [/customer/, /client/, /buyer/]);
    const vendorField = dataset.columnMappings?.vendor ?? findField(rows, [/vendor/, /supplier/]);
    const metricField = chooseMetricField(rows, dataset.categoryColumn) ?? (rows.length ? Object.keys(rows[0] ?? {}).find((f) => numberValue(rows[0]?.[f]) !== null) : null);

    const customerMap = new Map<string, { value: number; transactions: number }>();
    if (customerField) {
      for (const row of rows) {
        const name = String(row[customerField] ?? "").trim();
        if (!name) continue;
        const amount = metricField ? numberValue(row[metricField]) ?? 0 : 0;
        const current = customerMap.get(name.toLowerCase()) ?? { value: 0, transactions: 0 };
        current.value += amount;
        current.transactions += 1;
        customerMap.set(name.toLowerCase(), { ...current });
      }
    }
    const customers: Customer[] = customerField
      ? [...customerMap.entries()].map(([key, info]) => ({
          id: `cus-${ws}-${key.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}`,
          workspaceId: ws,
          name: rows.find((r) => String(r[customerField] ?? "").trim().toLowerCase() === key)?.[customerField] as string,
          revenue: info.value,
          transactions: info.transactions,
          outstanding: 0,
          risk: "Low",
          lastActivity: date,
        }))
      : [];

    const vendorMetric = dataset.columnMappings?.debit ?? findField(rows, [/expense/, /cost/, /debit/]) ?? dataset.columnMappings?.amount ?? metricField;
    const vendorMap = new Map<string, { value: number; transactions: number }>();
    if (vendorField) {
      for (const row of rows) {
        const name = String(row[vendorField] ?? "").trim();
        if (!name) continue;
        const amount = vendorMetric ? numberValue(row[vendorMetric]) ?? 0 : 0;
        const current = vendorMap.get(name.toLowerCase()) ?? { value: 0, transactions: 0 };
        current.value += amount;
        current.transactions += 1;
        vendorMap.set(name.toLowerCase(), { ...current });
      }
    }
    const vendors: Vendor[] = vendorField
      ? [...vendorMap.entries()].map(([key, info]) => ({
          id: `ven-${ws}-${key.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}`,
          workspaceId: ws,
          name: rows.find((r) => String(r[vendorField] ?? "").trim().toLowerCase() === key)?.[vendorField] as string,
          spend: info.value,
          transactions: info.transactions,
          outstanding: 0,
          paymentTerms: "—",
          risk: "Low",
          lastActivity: date,
        }))
      : [];

    const numericFields = Object.keys(rows[0] ?? {}).filter((key) => rows.some((r) => numberValue(r[key]) !== null));
    const transactionLike = Boolean(dataset.columnMappings?.amount || dataset.columnMappings?.debit || dataset.columnMappings?.credit) || /sales|sale|transaction|bank|statement|purchase|expense|ledger|invoice/i.test(`${dataset.datasetType ?? ""} ${dataset.description ?? ""}`) ||
      numericFields.some((f) => /amount|sales|saled|revenue|debit|credit/i.test(f));
    const txns: Transaction[] = transactionLike && dataset.categoryColumn
      ? rows.slice(0, 500).map((row, i) => {
          const party = String(row[dataset.categoryColumn!] ?? `Record ${i + 1}`);
          const amountField = dataset.columnMappings?.amount ?? dataset.columnMappings?.primaryMetric ?? dataset.columnMappings?.quantitySold ?? numericFields.find((f) => /amount|sales|saled|revenue|money|value|price|cost|expense|debit|credit|total/i.test(f)) ?? numericFields[0];
          const amount = amountField ? numberValue(row[amountField]) ?? 0 : 0;
          return {
            id: `ROW-${dataset.id}-${i + 1}`,
            workspaceId: ws,
            analysisId: analysis.id,
            date: dataset.columnMappings?.date ? String(row[dataset.columnMappings.date] ?? date).slice(0, 10) : date,
            party,
            category: dataset.datasetType ?? "Dataset",
            type: /debit|expense|purchase|cost/i.test(amountField ?? "") ? "Debit" : "Credit",
            amount,
            status: "Completed",
            risk: "Low",
          };
        })
      : [];

    const transactionMap = new Map(s.transactions.map((t) => [t.id, t]));
    for (const txn of txns) transactionMap.set(txn.id, txn);

    return {
      ...s,
      datasets: [dataset, ...s.datasets.filter((d) => d.id !== dataset.id)],
      analyses: [analysis, ...s.analyses.filter((a) => a.id !== analysis.id)],
      activeAnalysisId: analysis.id,
      transactions: [...transactionMap.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2500),
      customers: customers.length ? mergeByName(s.customers, customers) : s.customers,
      vendors: vendors.length ? mergeByName(s.vendors, vendors) : s.vendors,
      notifications: [{ id: uid("ntf"), workspaceId: ws, kind: "Analysis", title: `Analysis complete — ${dataset.fileName}`, detail: `${analysis.validation.checkedRows.toLocaleString("en-IN")} records analysed`, createdAt: nowIso(), read: false, href: "/analysis" }, ...s.notifications].slice(0, 60),
    };
  });
}

function mergeByName<T extends { name: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map(existing.map((e) => [e.name.toLowerCase(), e]));
  incoming.forEach((i) => map.set(i.name.toLowerCase(), i));
  return [...map.values()];
}

export async function setActiveAnalysis(ws: string, id: string) {
  return updateWorkspace(ws, (s) => ({ ...s, activeAnalysisId: id }));
}

export async function deleteAnalysis(ws: string, id: string) {
  return updateWorkspace(ws, (s) => {
    const target = s.analyses.find((a) => a.id === id);
    const analyses = s.analyses.filter((a) => a.id !== id);
    return { ...s, analyses, activeAnalysisId: s.activeAnalysisId === id ? (analyses[0]?.id ?? null) : s.activeAnalysisId, reports: s.reports.filter((r) => r.analysisId !== id), datasets: target ? s.datasets.filter((d) => d.id !== target.datasetId) : s.datasets };
  });
}

export async function addInvoice(ws: string, invoice: Invoice) {
  return updateWorkspace(ws, (s) => ({ ...s, invoices: [invoice, ...s.invoices] }));
}

export async function saveReport(ws: string, report: BusinessReport) {
  return updateWorkspace(ws, (s) => ({ ...s, reports: [report, ...s.reports] }));
}

export async function createConversation(ws: string, analysisId?: string): Promise<Conversation> {
  const convo: Conversation = { id: uid("cnv"), workspaceId: ws, title: "New conversation", createdAt: nowIso(), updatedAt: nowIso(), analysisId, messages: [] };
  await updateWorkspace(ws, (s) => ({ ...s, conversations: [convo, ...s.conversations] }));
  return convo;
}

export async function appendMessage(ws: string, conversationId: string, message: Message) {
  return updateWorkspace(ws, (s) => ({ ...s, conversations: s.conversations.map((c) => c.id === conversationId ? { ...c, messages: [...c.messages, message], updatedAt: nowIso(), title: c.title === "New conversation" && message.role === "user" ? message.content.slice(0, 48) : c.title } : c) }));
}

export async function deleteConversation(ws: string, id: string) {
  return updateWorkspace(ws, (s) => ({ ...s, conversations: s.conversations.filter((c) => c.id !== id) }));
}

export function useWorkspace(workspaceId: string | undefined, demo = false) {
  const [state, setState] = useState<WorkspaceState | null>(null);
  const sync = useCallback(async () => {
    if (!workspaceId) { setState(null); return; }
    setState(await loadWorkspace(workspaceId, demo));
  }, [workspaceId, demo]);

  useEffect(() => {
    void sync();
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (!detail || detail === workspaceId) void sync();
    };
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, [sync, workspaceId]);

  const activeAnalysis = state?.analyses.find((a) => a.id === state.activeAnalysisId) ?? state?.analyses[0] ?? null;
  return { state, activeAnalysis, refresh: sync, ready: state !== null };
}
