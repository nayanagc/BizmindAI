import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, CheckCheck, Trash2 } from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/hooks";
import { clearNotifications, markNotificationsRead, useWorkspace } from "@/lib/workspace-store";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — BizMind AI" },
      { name: "description", content: "Every analysis, fraud alert, forecast and report event in your workspace." },
      { property: "og:title", content: "Notifications — BizMind AI" },
      { property: "og:description", content: "Workspace activity and AI alerts in one timeline." },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { user } = useAuth();
  const { state } = useWorkspace(user?.workspaceId);
  const items = state?.notifications ?? [];

  return (
    <AppShell
      title="Notifications"
      description="Analysis, fraud, forecast and report activity"
      backTo="/dashboard"
      actions={
        user && items.length > 0 ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => markNotificationsRead(user.workspaceId)}>
              <CheckCheck className="mr-1.5 size-4" /> Mark all read
            </Button>
            <Button variant="ghost" size="sm" onClick={() => clearNotifications(user.workspaceId)}>
              <Trash2 className="mr-1.5 size-4" /> Clear
            </Button>
          </>
        ) : null
      }
    >
      <div className="glass rounded-3xl p-2">
        {items.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-20 text-center">
            <Bell className="size-6 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          </div>
        )}
        <ul className="divide-y divide-border">
          {items.map((n) => (
            <li key={n.id} className="flex items-start gap-3 px-4 py-4">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-muted" : "gradient-brand"}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="text-[10px]">
                    {n.kind}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(n.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium">{n.title}</p>
                {n.detail && <p className="text-xs text-muted-foreground">{n.detail}</p>}
              </div>
              {n.href && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to={n.href as never}>Open</Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </AppShell>
  );
}
