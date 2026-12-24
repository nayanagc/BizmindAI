import { createFileRoute } from "@tanstack/react-router";
import { Plug, Bot, Database, Cloud, MessageSquare, Mail, HardDrive, Workflow } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useTheme } from "@/lib/hooks";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — BizMind AI" },
      { name: "description", content: "Configure appearance, notifications, AI services and third-party integrations." },
      { property: "og:title", content: "Settings — BizMind AI" },
      { property: "og:description", content: "Workspace preferences and integration placeholders." },
    ],
  }),
  component: SettingsPage,
});

const INTEGRATIONS = [
  { name: "TensorFlow Service", desc: "Deep learning anomaly models", icon: Bot },
  { name: "Scikit-learn Pipeline", desc: "Classical ML scoring jobs", icon: Bot },
  { name: "LangGraph Agents", desc: "Multi-agent reasoning layer", icon: Workflow },
  { name: "RAG Pipeline", desc: "Document retrieval + grounding", icon: Database },
  { name: "ChromaDB / Qdrant", desc: "Vector database", icon: Database },
  { name: "n8n Automation", desc: "Workflow automation", icon: Workflow },
  { name: "WhatsApp Business", desc: "Alert delivery", icon: MessageSquare },
  { name: "Email (SMTP)", desc: "Report delivery", icon: Mail },
  { name: "Google Drive", desc: "Document sync", icon: HardDrive },
  { name: "AWS S3", desc: "Object storage", icon: Cloud },
];

function SettingsPage() {
  const { theme, toggle } = useTheme();

  return (
    <AppShell title="Settings" description="Workspace preferences and service connections">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Panel title="Appearance" subtitle="Theme applies across the workspace">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-medium">Dark mode</Label>
                <p className="text-xs text-muted-foreground">Premium dark palette with glass surfaces</p>
              </div>
              <Switch checked={theme === "dark"} onCheckedChange={toggle} />
            </div>
          </Panel>

          <Panel title="Notifications" subtitle="Which alerts reach you">
            <div className="space-y-4">
              {[
                ["Fraud alerts", "Critical anomalies detected in your ledger", true],
                ["Payment due reminders", "Invoices approaching or past due date", true],
                ["Forecast ready", "When a new projection is generated", false],
                ["Weekly AI digest", "Narrative summary every Monday", true],
              ].map(([label, desc, on]) => (
                <div key={label as string}>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-sm font-medium">{label}</Label>
                      <p className="text-xs text-muted-foreground">{desc}</p>
                    </div>
                    <Switch defaultChecked={on as boolean} />
                  </div>
                  <Separator className="mt-4" />
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Integrations" subtitle="Architecture placeholders — not implemented in MVP">
            <div className="grid gap-3 sm:grid-cols-2">
              {INTEGRATIONS.map((i) => (
                <div key={i.name} className="flex items-center gap-3 rounded-xl border border-border p-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <i.icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{i.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{i.desc}</p>
                  </div>
                  <Badge variant="outline">Soon</Badge>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="API keys" subtitle="Server-side only">
            <div className="space-y-3 text-sm">
              <div className="rounded-xl bg-muted/50 p-3 font-mono text-xs">
                bm_live_••••••••••••••••4f2a
              </div>
              <Button variant="outline" size="sm" className="w-full" onClick={() => toast.info("Rotate key placeholder")}>
                <Plug className="mr-1.5 size-4" /> Rotate key
              </Button>
            </div>
          </Panel>

          <Panel title="Data & retention" subtitle="Compliance defaults">
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>Ledger retention · 7 years</li>
              <li>Document storage · encrypted at rest</li>
              <li>Audit logs · immutable</li>
              <li>Region · ap-south-1 (Mumbai)</li>
            </ul>
          </Panel>

          <Panel title="Danger zone" subtitle="Irreversible actions">
            <Button variant="destructive" size="sm" className="w-full" onClick={() => toast.error("Placeholder only")}>
              Delete workspace
            </Button>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
