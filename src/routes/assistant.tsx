import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Send, BrainCircuit, User2, Database } from "lucide-react";
import { motion } from "motion/react";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/hooks";
import { useWorkspace, appendMessage, createConversation } from "@/lib/workspace-store";
import { answerQuestion } from "@/lib/services/ai.service";
import { askPythonAssistant } from "@/lib/services/ai-api.service";
import type { Message } from "@/lib/types";

export const Route = createFileRoute("/assistant")({
  head: () => ({ meta: [{ title: "AI Assistant — BizMind AI" }] }),
  component: AssistantPage,
});

type UIMessage = Message;

const GREETING_PATTERN = /^(hi|hello|hey|hiya|good morning|good afternoon|good evening|thanks|thank you|thank you so much|how are you)( there)?[.!?,\s]*$/i;
const HELP_PATTERN = /^(what can you do|how can you help|what do you do|help|show help)[.!?\s]*$/i;
const FAST_DATA_PATTERNS = [
  /\b(columns|fields|headers)\b/i,
  /\bhow many (rows|records|entries)\b/i,
  /\b(item|product)\b.*\b(sold|sales|sale)\b.*\b(most|highest|top)\b|\b(which|what)\b.*\b(item|product)\b.*\b(sold|sales|sale)\b/i,
  /\b(sales percentage|percentage sold|sold percentage)\b/i,
  /\bstudent\b.*\b(highest|top|most)\b.*\b(percentage|marks|score)\b|\b(student|marks|score)\b.*\bpercentage\b/i,
  /\b(disease|patient|case)\b.*\b(more|most|highest|top|percentage|share)\b|\b(more|most|highest)\b.*\b(cases|disease)\b/i,
  /\b(transaction|payment|money|amount|bank)\b.*\b(most|highest|largest|biggest|maximum)\b|\b(most|highest|largest|biggest)\b.*\b(transaction|payment|money|amount|bank)\b/i,
  /\b(remaining stock|stock left|stock balance|how much stock|inventory balance)\b/i,
  /\b(weather|climate|condition)\b.*\b(place|city|location)\b|\b(place|city|location)\b.*\b(weather|climate|condition)\b/i,
  /\b(which|what)\b.*\b(highest|most|top|maximum|greatest|best)\b/i,
  /\b(total|sum)\b.*\b(sales|revenue|expense|amount|quantity|stock)\b/i,
];

function isFastDataQuestion(text: string) {
  return FAST_DATA_PATTERNS.some((pattern) => pattern.test(text));
}

function renderMarkdownish(text: string) {
  return text.split("\n").map((line, i) => {
    if (!line.trim()) return <div key={i} className="h-2" />;
    const segments = line.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
    return <p key={i} className="leading-relaxed">{segments.map((segment, index) => segment.startsWith("**") && segment.endsWith("**") ? <strong key={index}>{segment.slice(2, -2)}</strong> : <span key={index}>{segment}</span>)}</p>;
  });
}

function AssistantPage() {
  const { user } = useAuth();
  const { state, activeAnalysis, ready } = useWorkspace(user?.workspaceId, user?.demo === true);
  const activeDataset = state?.datasets.find((d) => d.id === activeAnalysis?.datasetId) ?? state?.datasets.find((d) => d.rawRows?.length) ?? null;
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const existing = state?.conversations.find((c) => c.analysisId === activeAnalysis?.id) ?? state?.conversations[0];
    if (existing?.messages?.length) {
      setMessages(existing.messages);
    } else if (activeDataset) {
      setMessages([{ id: `intro-${activeDataset.id}`, role: "assistant", createdAt: new Date().toISOString(), content: `Hi ${user?.name?.split(" ")[0] ?? "there"} 👋 I’m your BizMind analyst. I’m working directly from **${activeDataset.fileName}**, uploaded for **${activeDataset.reportDate ?? "the selected date"}**, with **${activeDataset.rawRows?.length ?? 0} actual rows**. Ask me which item, student, disease, weather condition or transaction has the highest value. You can also include a date such as **Sep 15 2026** and I’ll look for that uploaded dataset.` }]);
    } else {
      setMessages([{ id: "empty", role: "assistant", createdAt: new Date().toISOString(), content: "Upload a dataset in Upload Center first. I will then calculate answers directly from the stored rows." }]);
    }
  }, [state?.conversations, activeAnalysis?.id, activeDataset?.id, user?.name]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  const persistExchange = async (question: Message, reply: Message, sourceDatasetId?: string) => {
    if (!user) return;
    const sourceAnalysisId = sourceDatasetId
      ? state?.analyses.find((a) => a.datasetId === sourceDatasetId)?.id
      : activeAnalysis?.id;
    let convo = state?.conversations.find((c) => c.analysisId === sourceAnalysisId);
    if (!convo) convo = await createConversation(user.workspaceId, sourceAnalysisId);
    await appendMessage(user.workspaceId, convo.id, question);
    await appendMessage(user.workspaceId, convo.id, reply);
  };

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const question: Message = { id: `msg-${Date.now()}`, role: "user", content: trimmed, createdAt: new Date().toISOString() };
    const historyBeforeQuestion = messages;
    setMessages((m) => [...m, question]);
    setInput("");

    // Greetings and help prompts are local. They should never wait for a model/API round trip.
    if (GREETING_PATTERN.test(trimmed) || HELP_PATTERN.test(trimmed)) {
      const firstName = user?.name?.split(" ")[0] ?? "there";
      const content = GREETING_PATTERN.test(trimmed)
        ? `Hello ${firstName}! 👋 I’m BizMind AI. Ask me about your uploaded data, sales, inventory, transactions, anomalies or business trends.`
        : "I can analyse your selected dataset, compare categories, calculate totals and percentages, explain anomaly results, and help interpret business trends. Upload and select a dataset to get data-backed answers.";
      const reply: Message = { id: `msg-${Date.now()}-a`, role: "assistant", content, createdAt: new Date().toISOString() };
      setMessages((m) => [...m, reply]);
      void persistExchange(question, reply).catch((error) => console.error("Could not save BizMind conversation:", error));
      return;
    }

    // Supported questions are calculated in the browser from IndexedDB rows. No Gemini call is needed.
    if (isFastDataQuestion(trimmed)) {
      const localResult = answerQuestion(trimmed, activeAnalysis, activeDataset, historyBeforeQuestion, state?.datasets ?? [], state?.analyses ?? []);
      const reply: Message = { id: `msg-${Date.now()}-a`, role: "assistant", content: localResult.content, createdAt: new Date().toISOString() };
      setMessages((m) => [...m, reply]);
      void persistExchange(question, reply, localResult.sourceDatasetId).catch((error) => console.error("Could not save BizMind conversation:", error));
      return;
    }

    setLoading(true);
    try {
      let answerText = "";
      let sourceDatasetId: string | undefined;
      try {
        if (!user) throw new Error("No active workspace.");

        // Resolve the most relevant local dataset first, then send only that dataset to FastAPI.
        const selectionHint = answerQuestion(trimmed, activeAnalysis, activeDataset, historyBeforeQuestion, state?.datasets ?? [], state?.analyses ?? []);
        const selectedDatasetId = selectionHint.sourceDatasetId ?? activeDataset?.id;
        const selectedDataset = state?.datasets.find((dataset) => dataset.id === selectedDatasetId) ?? activeDataset;
        const focusedDatasets = selectedDataset ? [selectedDataset] : [];

        const serverResult = await askPythonAssistant(trimmed, user.workspaceId, focusedDatasets, selectedDataset?.id, historyBeforeQuestion);
        answerText = serverResult.answer;
        if (serverResult.warning) answerText += `\n\n_Note: ${serverResult.warning}_`;
        sourceDatasetId = serverResult.sourceDatasetId ?? selectedDataset?.id;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const localResult = answerQuestion(trimmed, activeAnalysis, activeDataset, historyBeforeQuestion, state?.datasets ?? [], state?.analyses ?? []);
        answerText = localResult.content;
        sourceDatasetId = localResult.sourceDatasetId;
        answerText += `\n\n_(Python/Gemini assistant service error: ${reason}. This is a browser fallback, not a Gemini response.)_`;
      }
      const reply: Message = { id: `msg-${Date.now()}-a`, role: "assistant", content: answerText, createdAt: new Date().toISOString() };
      setMessages((m) => [...m, reply]);
      await persistExchange(question, reply, sourceDatasetId);
    } finally {
      setLoading(false);
    }
  };

  if (!ready) return <AppShell title="AI Assistant" description="Loading IndexedDB data…" />;

  return (
    <AppShell title="AI Assistant" description="Answers are calculated from the actual uploaded dataset selected by date.">
      <div className="glass flex h-[calc(100vh-11rem)] flex-col rounded-3xl">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="gradient-brand flex size-9 items-center justify-center rounded-xl"><BrainCircuit className="size-5 text-brand-foreground" /></span>
          <div className="flex-1"><p className="text-sm font-semibold">BizMind Analyst</p><p className="text-xs text-muted-foreground">Gemini explanations for complex questions · Instant local calculations · IndexedDB source data</p></div>
          <Badge variant="outline" className="gap-1"><Database className="size-3.5" />{activeDataset?.reportDate ?? "No date"}</Badge>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-6">
          {messages.map((m) => <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-3", m.role === "user" && "justify-end")}>
            {m.role === "assistant" && <span className="gradient-brand mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg"><BrainCircuit className="size-4 text-brand-foreground" /></span>}
            <div className={cn("max-w-[82%] text-sm", m.role === "user" ? "rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-primary-foreground" : "text-foreground")}>{renderMarkdownish(m.content)}</div>
            {m.role === "user" && <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted"><User2 className="size-4" /></span>}
          </motion.div>)}
          {loading && <div className="flex items-center gap-3 text-xs text-muted-foreground"><BrainCircuit className="size-4 animate-pulse" /> Analysing the selected dataset and preparing an AI explanation…</div>}
          <div ref={endRef} />
        </div>
        <div className="border-t border-border px-5 py-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {["Which item is sold the most?", "Which item has the highest sales percentage?", "Which student has the highest percentage?", "Which disease has more cases?", "Which transaction has the most money?", "Show the uploaded columns"].map((s) => <button key={s} onClick={() => void ask(s)} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent">{s}</button>)}
          </div>
          <div className="flex items-end gap-2"><Textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(input); } }} placeholder="Ask about the uploaded data and mention a date when needed…" className="max-h-32 min-h-11 resize-none" /><Button size="icon" onClick={() => void ask(input)} disabled={loading || !input.trim()}><Send className="size-4" /></Button></div>
        </div>
      </div>
    </AppShell>
  );
}
