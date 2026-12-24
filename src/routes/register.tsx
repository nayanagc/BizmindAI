import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { BrainCircuit } from "lucide-react";
import { motion } from "motion/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { registerUser } from "@/lib/auth";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Create your workspace — BizMind AI" },
      {
        name: "description",
        content: "Register your business on BizMind AI and start analysing financial data with AI.",
      },
      { property: "og:title", content: "Create your workspace — BizMind AI" },
      { property: "og:description", content: "Register your SME and unlock AI business intelligence." },
    ],
  }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    registerUser(form.name, form.email, form.password, form.company).then(() => { toast.success("Workspace created"); navigate({ to: "/dashboard" }); })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Unable to create the account.")).finally(() => setLoading(false));
  };

  return (
    <div className="aurora flex min-h-screen items-center justify-center px-5 py-12">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="gradient-brand flex size-9 items-center justify-center rounded-xl">
            <BrainCircuit className="size-5 text-brand-foreground" />
          </span>
          <span className="font-display text-lg font-semibold">BizMind AI</span>
        </Link>

        <Card className="glass">
          <CardContent className="pt-2">
            <h1 className="font-display text-2xl font-semibold">Create your workspace</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Create a clean workspace and upload your own business data.
            </p>

            <form onSubmit={submit} className="mt-7 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company">Business name</Label>
                <Input
                  id="company"
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="remail">Work email</Label>
                <Input
                  id="remail"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rpass">Password</Label>
                <Input
                  id="rpass"
                  type="password"
                  placeholder="At least 8 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                  minLength={8}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Creating…" : "Create workspace"}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              Already registered?{" "}
              <Link to="/login" className="font-medium text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
