import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { BrainCircuit } from "lucide-react";
import { motion } from "motion/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { signIn } from "@/lib/auth";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — BizMind AI" },
      { name: "description", content: "Sign in to your BizMind AI business intelligence workspace." },
      { property: "og:title", content: "Sign in — BizMind AI" },
      { property: "og:description", content: "Access your SME intelligence dashboard." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    void signIn(email, password).then(() => { toast.success("Signed in as Admin"); navigate({ to: "/dashboard" }); }).catch((error) => toast.error(error instanceof Error ? error.message : "Unable to sign in.")).finally(() => setLoading(false));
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
            <h1 className="font-display text-2xl font-semibold">Welcome back</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Sign in to your intelligence workspace.
            </p>

            <form onSubmit={submit} className="mt-7 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Work email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Verifying…" : "Sign in"}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              No account?{" "}
              <Link to="/register" className="font-medium text-primary hover:underline">
                Create one
              </Link>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
