import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  ArrowLeftRight,
  FileText,
  UploadCloud,
  ShieldAlert,
  TrendingUp,
  Activity,
  FileBarChart,
  Bot,
  User,
  Settings,
  Shield,
  Bell,
  Moon,
  Sun,
  LogOut,
  Menu,
  X,
  BrainCircuit,
  Users,
  Truck,
  Microscope,
  History,
  ChevronLeft,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useAuth, useTheme } from "@/lib/hooks";
import { signOut, can } from "@/lib/auth";
import { markNotificationsRead, useWorkspace } from "@/lib/workspace-store";

const NAV: { group: string; items: { to: string; label: string; icon: typeof LayoutDashboard; area: string }[] }[] = [
  {
    group: "Overview",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, area: "dashboard" },
      { to: "/upload", label: "Upload Center", icon: UploadCloud, area: "upload" },
      { to: "/analysis", label: "Data Analysis", icon: Microscope, area: "analysis" },
      { to: "/history", label: "Analysis History", icon: History, area: "history" },
    ],
  },
  {
    group: "Business",
    items: [
      { to: "/transactions", label: "Transactions", icon: ArrowLeftRight, area: "transactions" },
      { to: "/invoices", label: "Invoices", icon: FileText, area: "invoices" },
      { to: "/customers", label: "Customers", icon: Users, area: "customers" },
      { to: "/vendors", label: "Vendors", icon: Truck, area: "vendors" },
    ],
  },
  {
    group: "Intelligence",
    items: [
      { to: "/fraud", label: "Fraud Detection", icon: ShieldAlert, area: "fraud" },
      { to: "/forecast", label: "Forecast", icon: TrendingUp, area: "forecast" },
      { to: "/risk", label: "Risk Analysis", icon: Activity, area: "risk" },
      { to: "/reports", label: "Reports", icon: FileBarChart, area: "reports" },
      { to: "/assistant", label: "AI Assistant", icon: Bot, area: "assistant" },
    ],
  },
  {
    group: "Account",
    items: [
      { to: "/notifications", label: "Notifications", icon: Bell, area: "notifications" },
      { to: "/profile", label: "Profile", icon: User, area: "dashboard" },
      { to: "/settings", label: "Settings", icon: Settings, area: "dashboard" },
      { to: "/admin", label: "Admin Panel", icon: Shield, area: "admin" },
    ],
  },
];

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function AppShell({
  children,
  title,
  description,
  actions,
  backTo,
}: {
  children: ReactNode;
  title: string;
  description?: string;
  actions?: ReactNode;
  backTo?: string;
}) {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { state, activeAnalysis } = useWorkspace(user?.workspaceId, user?.demo === true);

  useEffect(() => {
    if (ready && !user) navigate({ to: "/login" });
  }, [ready, user, navigate]);

  useEffect(() => setOpen(false), [pathname]);

  const initials = (user?.name ?? "BM")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const notifications = state?.notifications ?? [];
  const unread = notifications.filter((n) => !n.read).length;
  const score = activeAnalysis?.kpis.healthScore ?? 0;
  const analysisFields = activeAnalysis?.availableFields ?? [];
  const isBankStatement = /bank\s*(statement|account)/i.test(`${activeAnalysis?.datasetType ?? ""} ${activeAnalysis?.fileName ?? ""}`);
  const hasRevenueAndExpense = analysisFields.some((field) => /revenue|^sales$|sales amount|total sales|^income$|credit/i.test(field))
    && analysisFields.some((field) => /expense|cost|^debit$/i.test(field));
  const showHealthScore = Boolean(activeAnalysis?.sample || (activeAnalysis && hasRevenueAndExpense && !isBankStatement));

  return (
    <div className="min-h-screen bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-sidebar-border bg-sidebar transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <span className="gradient-brand flex size-9 items-center justify-center rounded-xl">
              <BrainCircuit className="size-5 text-brand-foreground" />
            </span>
            <span className="font-display text-lg font-semibold tracking-tight">BizMind AI</span>
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(false)}>
            <X className="size-4" />
          </Button>
        </div>

        {user?.demo && (
          <div className="mx-3 mb-2 flex items-center gap-2 rounded-xl border border-border bg-accent/50 px-3 py-2 text-xs">
            <Sparkles className="size-3.5 text-primary" />
            <span className="flex-1">Demo workspace</span>
            <Link to="/register" className="font-medium text-primary hover:underline">
              Sign up
            </Link>
          </div>
        )}

        <ScrollArea className="flex-1 px-3 pb-4">
          {NAV.map((section) => {
            const visible = section.items.filter((i) => can(user?.role, i.area));
            if (!visible.length) return null;
            return (
              <div key={section.group} className="mb-5">
                <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {section.group}
                </p>
                <nav className="space-y-1">
                  {visible.map((item) => {
                    const active = pathname === item.to;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className={cn(
                          "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-sidebar-accent text-sidebar-accent-foreground"
                            : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                        )}
                      >
                        <item.icon className="size-4" />
                        <span className="flex-1">{item.label}</span>
                        {item.area === "notifications" && unread > 0 && (
                          <span className="gradient-brand rounded-full px-1.5 text-[10px] font-semibold text-brand-foreground">
                            {unread}
                          </span>
                        )}
                        {active && <motion.span layoutId="nav-dot" className="gradient-brand size-1.5 rounded-full" />}
                      </Link>
                    );
                  })}
                </nav>
              </div>
            );
          })}
        </ScrollArea>

        {showHealthScore && <div className="surface-panel m-3 rounded-2xl p-4">
          <p className="text-xs font-semibold">Financial Health Score</p>
          <p className="gradient-text mt-1 font-display text-3xl font-bold">{score || "—"}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{activeAnalysis?.fileName}</p>
        </div>}
      </aside>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-foreground/40 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="lg:pl-[264px]">
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 px-4 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)}>
            <Menu className="size-4" />
          </Button>
          {backTo && (
            <Button variant="ghost" size="icon" aria-label="Go back" onClick={() => navigate({ to: backTo } as never)}>
              <ChevronLeft className="size-4" />
            </Button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-base font-semibold sm:text-lg">{title}</h1>
            {description && (
              <p className="hidden truncate text-xs text-muted-foreground sm:block">{description}</p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {actions}
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                  <Bell className="size-4" />
                  {unread > 0 && <span className="gradient-brand absolute right-1.5 top-1.5 size-2 rounded-full" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuLabel className="flex items-center justify-between">
                  Notification Center
                  {unread > 0 && user && (
                    <button
                      className="text-xs font-normal text-primary hover:underline"
                      onClick={() => markNotificationsRead(user.workspaceId)}
                    >
                      Mark all read
                    </button>
                  )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {notifications.length === 0 && (
                  <p className="px-2 py-6 text-center text-xs text-muted-foreground">You're all caught up.</p>
                )}
                {notifications.slice(0, 6).map((n) => (
                  <DropdownMenuItem
                    key={n.id}
                    className="flex-col items-start gap-1 py-2.5"
                    onClick={() => {
                      if (user) markNotificationsRead(user.workspaceId, n.id);
                      if (n.href) navigate({ to: n.href } as never);
                    }}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <Badge variant={n.read ? "outline" : "secondary"} className="text-[10px]">
                        {n.kind}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">{timeAgo(n.createdAt)}</span>
                    </div>
                    <span className="text-xs leading-snug">{n.title}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/notifications" className="justify-center text-xs">
                    View all notifications
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 flex items-center gap-2 rounded-full p-0.5 pr-2 transition-colors hover:bg-accent">
                  <Avatar className="size-8">
                    <AvatarFallback className="gradient-brand text-xs font-semibold text-brand-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden text-xs font-medium sm:inline">{user?.role ?? "Guest"}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="capitalize">{user?.name ?? "Guest"}</DropdownMenuLabel>
                <p className="px-2 pb-1 text-xs text-muted-foreground">{user?.email}</p>
                <p className="px-2 pb-1 text-[11px] text-muted-foreground">{user?.company}</p>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile">Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings">Settings</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    signOut();
                    navigate({ to: "/login" });
                  }}
                >
                  <LogOut className="mr-2 size-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <motion.main
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:py-8"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}

/** Shown on pages that require an analysed dataset. */
export function EmptyState({
  title,
  body,
  actionLabel = "Go to Upload Center",
  to = "/upload",
  icon: Icon = UploadCloud,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  to?: string;
  icon?: typeof UploadCloud;
}) {
  return (
    <div className="glass flex flex-col items-center justify-center rounded-3xl px-6 py-20 text-center">
      <span className="gradient-brand mb-5 flex size-14 items-center justify-center rounded-2xl">
        <Icon className="size-6 text-brand-foreground" />
      </span>
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{body}</p>
      <Button asChild className="mt-6">
        <Link to={to as never}>{actionLabel}</Link>
      </Button>
    </div>
  );
}
