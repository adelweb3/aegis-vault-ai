"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Bot,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Cpu,
  Info,
  Loader2,
  MessageSquareText,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useCopilot } from "@/context/copilot-context";
import { useVault } from "@/context/vault-context";
import { useTypewriter } from "@/hooks/use-typewriter";
import type { CheckStatus } from "@/lib/copilot/engine";
import { QUICK_QUESTIONS } from "@/lib/copilot/knowledge";
import { cn, formatNumber, formatPoints, shortAddress } from "@/lib/format";
import { Badge, Card, CardHeader, SectionLabel } from "../ui/primitives";

function Section({ id, title, right, children, delay = 0 }: { id?: string; title: string; right?: ReactNode; children: ReactNode; delay?: number }) {
  return (
    <section id={id} className="scroll-mt-24 animate-fade-up border-t border-line px-4 py-4 sm:px-5" style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <SectionLabel>{title}</SectionLabel>
        {right}
      </div>
      {children}
    </section>
  );
}

/* ---------------------------------------------------------------- Verdict */

function Verdict() {
  const { report } = useCopilot();
  const safe = report.verdict.level === "safe";
  return (
    <div className="px-4 pb-4 pt-4 sm:px-5">
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg border p-3",
          safe ? "border-accent-line bg-accent-soft" : "border-warn-line bg-warn-soft",
        )}
      >
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-md", safe ? "bg-accent/15 text-accent" : "bg-warn/15 text-warn")}>
          {safe ? <ShieldCheck className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn("font-mono text-xs font-semibold tracking-wider", safe ? "text-accent" : "text-warn")}>{report.verdict.label}</p>
          <p className="mt-0.5 text-xs text-muted">{report.verdict.headline}</p>
        </div>
        <div className="hidden text-right sm:block">
          <p className="font-mono text-lg leading-none text-fg">{report.verdict.drainRisk}%</p>
          <p className="mt-1 font-mono text-2xs uppercase tracking-wider text-subtle">drain risk</p>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Summary */

function Summary() {
  const { report, llm, narrative, requestNarrative } = useCopilot();
  const { output, done } = useTypewriter(report.summary, `${report.action}:${report.verdict.level}`);

  return (
    <Section
      title="Plain-English summary"
      right={
        llm.enabled ? (
          <button
            type="button"
            onClick={() => void requestNarrative()}
            disabled={narrative.status === "running"}
            className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-0.5 text-2xs text-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50"
          >
            {narrative.status === "running" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
            AI narrative
          </button>
        ) : null
      }
    >
      <p className="text-sm leading-relaxed text-muted">
        {output}
        {!done ? <span className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse bg-accent" /> : null}
      </p>
      {narrative.status === "done" ? (
        <div className="mt-3 animate-fade-up rounded-lg border border-line bg-bg/60 p-3">
          <p className="mb-1.5 flex items-center gap-1.5 font-mono text-2xs uppercase tracking-wider text-subtle">
            <Sparkles className="h-3 w-3" /> {llm.model ?? narrative.data.source}
          </p>
          <p className="text-sm leading-relaxed text-muted">{narrative.data.text}</p>
        </div>
      ) : null}
      {narrative.status === "error" ? <p className="mt-2 text-xs text-danger">{narrative.error.title}. The local report above is unaffected.</p> : null}
    </Section>
  );
}

/* ------------------------------------------------------------- State diff */

function StateDiff() {
  const { report } = useCopilot();
  return (
    <Section title="State changes" delay={40}>
      <dl className="divide-y divide-line rounded-lg border border-line bg-bg/60 px-3 font-mono text-xs">
        {report.stateChanges.map((change) => (
          <div key={change.label} className="flex items-center justify-between gap-3 py-2">
            <dt className="text-subtle">{change.label}</dt>
            <dd className="flex items-center gap-1.5 text-muted">
              <span>{change.before}</span>
              <ChevronRight className="h-3 w-3 text-subtle" />
              <span className={cn(change.tone === "up" && "text-accent", change.tone === "down" && "text-warn", change.tone === "neutral" && "text-fg")}>
                {change.after}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/* ------------------------------------------------------ Instruction view */

function InstructionInspector() {
  const { report } = useCopilot();
  const ix = report.instruction;
  return (
    <Section title="Instruction inspection" delay={80}>
      <div className="rounded-lg border border-line bg-bg/60">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
          <span className="font-mono text-sm text-fg">
            {ix.rustName}
            <span className="text-subtle">(</span>
            {ix.args.map((arg) => (
              <span key={arg.name}>
                <span className="text-muted">{arg.name}</span>
                <span className="text-subtle">: {arg.type} = </span>
                <span className="text-accent">{arg.value}</span>
              </span>
            ))}
            <span className="text-subtle">)</span>
          </span>
          <span className="font-mono text-2xs text-subtle" title="sha256('global:<name>')[0..8]">
            disc 0x{ix.discriminator}
          </span>
        </div>
        <table className="w-full table-fixed text-left font-mono text-xs">
          <thead>
            <tr className="text-2xs uppercase tracking-wider text-subtle">
              <th className="w-[38%] px-3 py-2 font-normal">Account</th>
              <th className="px-3 py-2 font-normal">Address</th>
              <th className="w-[92px] px-3 py-2 text-right font-normal">Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ix.accounts.map((account) => (
              <tr key={account.name} title={account.note}>
                <td className="px-3 py-2">
                  <span className="block truncate text-fg">{account.label}</span>
                  <span className="block truncate text-2xs text-subtle">{account.name}</span>
                </td>
                <td className="truncate px-3 py-2 text-muted">{shortAddress(account.address, 4, 4)}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap justify-end gap-1">
                    <span className={cn("rounded px-1 text-2xs", account.writable ? "bg-warn-soft text-warn" : "bg-surface-2 text-subtle")}>
                      {account.writable ? "W" : "R"}
                    </span>
                    {account.signer ? <span className="rounded bg-accent-soft px-1 text-2xs text-accent">SIG</span> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-2xs text-subtle">W = writable · R = read-only · SIG = must sign. Flags read directly from the IDL.</p>
    </Section>
  );
}

/* ---------------------------------------------------------- Simulation */

function PreflightSimulation() {
  const { simulation } = useCopilot();
  const vault = useVault();
  const [showLogs, setShowLogs] = useState(false);

  let body: ReactNode;
  if (!vault.connected) {
    body = <p className="text-xs text-subtle">Connect a wallet or start the sandbox to simulate this exact transaction.</p>;
  } else if (simulation.status === "running" || simulation.status === "idle") {
    body = (
      <p className="flex items-center gap-2 text-xs text-muted">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {vault.mode === "live" ? "Running simulateTransaction on devnet…" : "Running the sandbox program model…"}
      </p>
    );
  } else if (simulation.status === "error") {
    body = <p className="text-xs text-danger">{simulation.error.title}: {simulation.error.detail}</p>;
  } else {
    const result = simulation.data;
    body = (
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {result.ok ? <Badge tone="accent">Would succeed</Badge> : <Badge tone="danger">Would revert</Badge>}
          {result.unitsConsumed !== null ? (
            <span className="inline-flex items-center gap-1 font-mono text-xs text-muted">
              <Cpu className="h-3.5 w-3.5" /> {formatNumber(result.unitsConsumed)} CU
            </span>
          ) : null}
          {result.post ? (
            <span className="font-mono text-xs text-muted">
              post: balance <span className="text-fg">{formatPoints(result.post.balance)}</span> · interactions{" "}
              <span className="text-fg">{formatPoints(result.post.interactions)}</span>
            </span>
          ) : null}
        </div>
        {result.error ? (
          <p className="mt-2 text-xs text-muted">
            <span className="text-danger">{result.error.title}</span>
            {result.error.code !== undefined ? <span className="font-mono text-subtle"> · {result.error.codeName ?? ""} {result.error.code}</span> : null}
          </p>
        ) : null}
        {result.logs.length > 0 ? (
          <>
            <button type="button" onClick={() => setShowLogs((v) => !v)} className="mt-2 text-2xs text-subtle hover:text-fg">
              {showLogs ? "Hide" : "Show"} program logs ({result.logs.length})
            </button>
            {showLogs ? (
              <pre className="mt-2 max-h-40 overflow-auto rounded-md border border-line bg-bg p-2 font-mono text-2xs leading-relaxed text-subtle">
                {result.logs.join("\n")}
              </pre>
            ) : null}
          </>
        ) : null}
      </div>
    );
  }

  return (
    <Section
      title="Pre-flight simulation"
      delay={120}
      right={
        vault.connected ? (
          <span className="font-mono text-2xs text-subtle">{vault.mode === "live" ? "devnet · sigVerify off" : "modeled from devnet"}</span>
        ) : null
      }
    >
      {body}
    </Section>
  );
}

/* -------------------------------------------------------------- Checklist */

const CHECK_ICON: Record<CheckStatus, ReactNode> = {
  pass: <CheckCircle2 className="h-4 w-4 text-accent" />,
  info: <Info className="h-4 w-4 text-muted" />,
  warn: <CircleAlert className="h-4 w-4 text-warn" />,
  fail: <XCircle className="h-4 w-4 text-danger" />,
};

function ProtectionChecklist() {
  const { report } = useCopilot();
  return (
    <Section title="Proofs of protection" delay={160}>
      <ul className="space-y-2.5">
        {report.checks.map((check) => (
          <li key={check.id} className="flex gap-2.5">
            <span className="mt-0.5 shrink-0">{CHECK_ICON[check.status]}</span>
            <div className="min-w-0">
              <p className={cn("text-sm", check.status === "fail" ? "text-danger" : "text-fg")}>{check.label}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-subtle">{check.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ------------------------------------------------------------------- Chat */

function CopilotChat() {
  const { messages, ask, answering, llm } = useCopilot();
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, answering]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    void ask(draft);
    setDraft("");
  };

  return (
    <Section title="Quick technical Q&A" delay={240} right={<MessageSquareText className="h-3.5 w-3.5 text-subtle" />}>
      <div className="flex flex-col gap-1.5">
        {QUICK_QUESTIONS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            disabled={answering}
            onClick={() => void ask(entry.question)}
            className="flex items-center justify-between gap-2 rounded-lg border border-line bg-bg/60 px-3 py-2 text-left text-xs text-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50"
          >
            {entry.question}
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-subtle" />
          </button>
        ))}
      </div>

      {messages.length > 0 ? (
        <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "animate-fade-up rounded-lg px-3 py-2 text-xs leading-relaxed",
                message.role === "user" ? "ml-8 border border-line-strong bg-surface-2 text-fg" : "mr-2 border border-line bg-bg/60 text-muted",
              )}
            >
              {message.role === "assistant" ? (
                <p className="mb-1 flex items-center gap-1 font-mono text-2xs uppercase tracking-wider text-subtle">
                  <Bot className="h-3 w-3" /> {message.source === "local" ? "local engine" : (llm.model ?? message.source)}
                </p>
              ) : null}
              {message.text}
            </div>
          ))}
          {answering ? (
            <p className="flex items-center gap-2 px-1 text-xs text-subtle">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
            </p>
          ) : null}
          <div ref={endRef} />
        </div>
      ) : null}

      <form onSubmit={submit} className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-bg px-3 focus-within:border-line-strong">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value.slice(0, 500))}
          placeholder={llm.enabled ? "Ask anything about this transaction…" : "Ask about PDAs, rent, has_one, security…"}
          className="h-10 min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
          aria-label="Ask the copilot"
        />
        <button type="submit" disabled={!draft.trim() || answering} aria-label="Send" className="text-subtle transition-colors hover:text-fg disabled:opacity-40">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </Section>
  );
}

/* ------------------------------------------------------------------ Panel */

export function CopilotPanel() {
  const { report, llm, intent } = useCopilot();
  const vault = useVault();
  const ix = report.instruction;
  const animationKey = `${report.action}:${report.verdict.level}:${vault.mode}`;

  return (
    <Card className="lg:flex lg:max-h-[calc(100vh-88px)] lg:flex-col">
      <CardHeader
        icon={<ShieldCheck className="h-3.5 w-3.5 text-accent" />}
        title="Pre-Sign Security Auditor"
        subtitle={
          <span className="font-mono">
            {intent.origin === "hover" ? "previewing" : "analyzing"} · {ix.rustName}({ix.args.map((a) => a.value).join(", ")})
          </span>
        }
        right={<Badge tone={llm.enabled ? "accent" : "neutral"}>{llm.enabled ? `AI · ${llm.provider}` : "Local engine"}</Badge>}
      />
      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto [scrollbar-color:#323238_transparent] [scrollbar-width:thin]">
        <div key={animationKey}>
          <Verdict />
          <Summary />
          <StateDiff />
          <InstructionInspector />
          <PreflightSimulation />
          <ProtectionChecklist />
        </div>
        <CopilotChat />
      </div>
    </Card>
  );
}
