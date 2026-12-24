import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import {
  BrainCircuit,
  ShieldAlert,
  TrendingUp,
  Bot,
  UploadCloud,
  FileBarChart,
  ArrowRight,
  Sparkles,
  Check,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { signInDemo } from "@/lib/auth";
import { useNavigate } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BizMind AI — AI Business Intelligence for SMEs" },
      {
        name: "description",
        content:
          "BizMind AI turns user-uploaded business datasets into structured analysis, charts and natural-language answers grounded in the selected data.",
      },
      { property: "og:title", content: "BizMind AI — AI Business Intelligence for SMEs" },
      {
        property: "og:description",
        content:
          "Upload business data, analyse it, visualise category performance and chat with your own records.",
      },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: ShieldAlert, title: "Anomaly-ready Analysis", body: "Analyse uploaded business data and surface supported risk or anomaly signals without inventing missing information." },
  { icon: TrendingUp, title: "Dataset-aware Insights", body: "Compare category values, percentages and numeric fields using the actual rows you upload." },
  { icon: Bot, title: "Live AI Business Assistant", body: "Ask natural-language questions and get calculations directly from your selected uploaded dataset and date." },
  { icon: UploadCloud, title: "Date-wise Upload Center", body: "Choose a calendar date, classify the dataset, describe it, select a category column and store the real rows locally." },
  { icon: FileBarChart, title: "Reports & Export", body: "Generate analysis reports and export the actual processed dataset without sample rows." },
  { icon: BrainCircuit, title: "AI-ready Architecture", body: "The current standalone build is ready to connect future RAG, ML, OCR and agent services without changing the data workflow." },
];

function Landing() {
  const navigate = useNavigate();
  const openDemo = () => { void signInDemo().then(() => navigate({ to: "/dashboard" })); };
  return (
    <div className="aurora min-h-screen overflow-x-hidden">
      <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-5">
        <div className="flex items-center gap-2.5">
          <span className="gradient-brand flex size-9 items-center justify-center rounded-xl">
            <BrainCircuit className="size-5 text-brand-foreground" />
          </span>
          <span className="font-display text-lg font-semibold">BizMind AI</span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" asChild>
            <Link to="/login">Sign in</Link>
          </Button>
          <Button asChild>
            <Link to="/register">Get started</Link>
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 pb-20 pt-10 text-center sm:pt-16">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <Badge variant="secondary" className="mb-6 gap-1.5 rounded-full px-3 py-1.5">
            <Sparkles className="size-3.5" /> Version 1 · MVP for SMEs
          </Badge>
          <h1 className="mx-auto max-w-4xl font-display text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
            Your business data, <span className="gradient-text">finally thinking</span> for itself
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-muted-foreground sm:text-lg">
            BizMind AI turns your uploaded business datasets into structured analysis, visual insights and natural-language answers from the data you actually provide.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button size="lg" asChild className="glow-ring">
              <Link to="/register">
                Start free trial <ArrowRight className="ml-1 size-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" onClick={openDemo}>View live demo</Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            No card required · Demo workspace pre-loaded with sample data
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="glass mt-16 rounded-3xl p-3"
        >
          <div className="surface-panel grid gap-3 rounded-2xl p-5 sm:grid-cols-4">
            {[
              { k: "Storage", v: "IndexedDB" },
              { k: "Upload Flow", v: "Date-wise" },
              { k: "Analysis", v: "Live data" },
              { k: "Assistant", v: "Data-grounded" },
            ].map((s) => (
              <div key={s.k} className="rounded-xl bg-card/60 p-4 text-left">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">{s.k}</p>
                <p className="mt-1.5 font-display text-xl font-semibold">{s.v}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <h2 className="text-center font-display text-3xl font-semibold">One platform, every signal</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-muted-foreground">
          Built as a modular architecture so ML models, RAG pipelines and automation can plug in
          without rewriting the product.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: i * 0.05 }}
            >
              <Card className="glass h-full">
                <CardContent className="pt-1">
                  <span className="gradient-brand mb-4 flex size-10 items-center justify-center rounded-xl">
                    <f.icon className="size-5 text-brand-foreground" />
                  </span>
                  <h3 className="font-display text-base font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="surface-panel rounded-3xl px-6 py-14 text-center">
          <h2 className="font-display text-3xl font-semibold">Built for the way SMEs actually work</h2>
          <div className="mx-auto mt-8 flex max-w-2xl flex-wrap justify-center gap-x-8 gap-y-3 text-sm">
            {["Role-based access", "GST-aware invoicing", "OCR document intake", "Audit trail", "Export to PDF & CSV", "Workflow automation ready"].map(
              (p) => (
                <span key={p} className="flex items-center gap-2 text-muted-foreground">
                  <Check className="size-4 text-success" /> {p}
                </span>
              ),
            )}
          </div>
          <Button size="lg" className="mt-9" asChild>
            <Link to="/register">Create your workspace</Link>
          </Button>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-xs text-muted-foreground sm:flex-row">
          <span>© 2026 BizMind AI · Business intelligence for growing companies</span>
          <span>Made for SMEs · v1.0 MVP</span>
        </div>
      </footer>
    </div>
  );
}
