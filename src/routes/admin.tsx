import { createFileRoute } from "@tanstack/react-router";
import { Database, ShieldCheck, Trash2, User } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/app-shell";
import { Panel, StatCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/hooks";
import { clearWorkspaceData, useWorkspace } from "@/lib/workspace-store";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin Panel — BizMind AI" }] }),
  component: AdminPage,
});

function AdminPage() {
  const { user } = useAuth();
  const { state, refresh } = useWorkspace(user?.workspaceId, user?.demo === true);

  if (!user) return null;

  return (
    <AppShell title="Admin Panel" description="Your BizMind workspace settings and data controls">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Role" value="Admin" icon={<ShieldCheck className="size-4" />} index={0} />
        <StatCard label="Datasets" value={String(state?.datasets.length ?? 0)} icon={<Database className="size-4" />} index={1} />
        <StatCard label="Customers" value={String(state?.customers.length ?? 0)} icon={<User className="size-4" />} index={2} />
        <StatCard label="Transactions" value={String(state?.transactions.length ?? 0)} index={3} />
      </div>

      <Panel title="Workspace data" subtitle={user.demo ? "Demo workspace" : "Real user workspace · IndexedDB only"} className="mt-4">
        <p className="text-sm text-muted-foreground">
          {user.demo ? "Demo data is intentionally available here for demonstration." : "No sample business data is created for this account. All records come only from data you upload or create."}
        </p>
        {!user.demo && state && (state.datasets.length || state.customers.length || state.vendors.length || state.transactions.length || state.invoices.length) ? (
          <Button variant="destructive" className="mt-5" onClick={() => void clearWorkspaceData(user.workspaceId).then(refresh).then(() => toast.success("Workspace data cleared"))}>
            <Trash2 className="mr-2 size-4" /> Clear workspace data
          </Button>
        ) : null}
      </Panel>
    </AppShell>
  );
}
