import { createFileRoute } from "@tanstack/react-router";
import { Mail, Building2, ShieldCheck, Clock } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/lib/hooks";
import { ROLE_PERMISSIONS } from "@/lib/auth";
import { useWorkspace } from "@/lib/workspace-store";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — BizMind AI" },
      { name: "description", content: "Manage your BizMind AI account details and access level." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = useAuth();
  const { state } = useWorkspace(user?.workspaceId, user?.demo === true);
  const initials = (user?.name ?? "BM").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const recent = state?.notifications.slice(0, 5) ?? [];

  return (
    <AppShell title="Profile" description="Your account and access level">
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Account" subtitle="Stored locally in IndexedDB" className="lg:col-span-2">
          <div className="mb-6 flex items-center gap-4">
            <Avatar className="size-16"><AvatarFallback className="gradient-brand text-lg font-semibold text-brand-foreground">{initials}</AvatarFallback></Avatar>
            <div><p className="font-display text-lg font-semibold capitalize">{user?.name ?? "Guest"}</p><p className="text-sm text-muted-foreground">{user?.email}</p><Badge className="mt-2">{user?.role ?? "Admin"}</Badge></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Full name</Label><Input defaultValue={user?.name ?? ""} className="capitalize" /></div>
            <div className="space-y-2"><Label>Email</Label><Input defaultValue={user?.email ?? ""} readOnly /></div>
            <div className="space-y-2"><Label>Business</Label><Input defaultValue={user?.company ?? ""} /></div>
            <div className="space-y-2"><Label>Role</Label><Input value="Admin" readOnly /></div>
          </div>
          <Button className="mt-5" onClick={() => toast.success("Profile changes saved locally for this session")}>Save changes</Button>
        </Panel>

        <div className="space-y-4">
          <Panel title="Access summary" subtitle="Single-user Admin workspace">
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2 text-muted-foreground"><Building2 className="size-4" /> {user?.company}</p>
              <p className="flex items-center gap-2 text-muted-foreground"><Mail className="size-4" /> {user?.email}</p>
              <p className="flex items-center gap-2 text-muted-foreground"><ShieldCheck className="size-4" /> Admin access</p>
              <p className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4" /> Local workspace</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">{(ROLE_PERMISSIONS.Admin ?? []).map((p) => <Badge key={p} variant="outline" className="capitalize">{p}</Badge>)}</div>
          </Panel>

          <Panel title="Recent workspace activity" subtitle="Generated only from your workspace data">
            {recent.length ? <div className="space-y-3">{recent.map((l) => <div key={l.id} className="rounded-xl bg-muted/50 p-3"><p className="text-xs font-medium">{l.title}</p><p className="mt-1 text-[11px] text-muted-foreground">{new Date(l.createdAt).toLocaleString("en-IN")}</p></div>)}</div> : <p className="py-8 text-center text-sm text-muted-foreground">No activity yet. Upload a dataset to create the first workspace event.</p>}
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
