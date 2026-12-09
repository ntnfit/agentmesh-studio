import { useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  Globe,
  KeyRound,
  Network,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  auditNetworkJson,
  generateAgenticBundle,
  invokeByokLlm,
  REAL_OAW_PEERS,
  type ExecutionStep,
  type LlmConfig,
  type NetworkAuditReport,
} from './engine/oawEngine';

type Tab = 'console' | 'auditor' | 'architect' | 'llm';

interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  agentName?: string;
  content: string;
  meta?: string;
}

interface PendingConsent {
  peerName: string;
  url: string;
  origin: string;
  onApprove: () => void;
  onDeny: () => void;
}

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [tab, setTab] = useState<Tab>('console');
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({
    mode: 'local',
    provider: 'openai',
    apiKey: '',
    model: 'gpt-4o-mini',
    baseUrl: '',
  });

  // Console state
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'agent',
      agentName: 'orchestrator',
      content:
        'Welcome to AgentMesh Studio (Open Agentic Web MVP Profile 0.3). I run directly in your browser with zero server backend. Ask me to audit a live peer agentic website, delegate to a peer network (with your explicit consent), or generate a conforming manifest bundle.',
      meta: 'Browser-local runtime ready · BYOK optional',
    },
  ]);
  const [trace, setTrace] = useState<ExecutionStep[]>([
    {
      id: 'boot-1',
      timestamp: nowTime(),
      agent: 'runtime.js',
      action: 'LOAD_MANIFEST',
      origin: typeof window !== 'undefined' ? window.location.origin : 'browser',
      status: 'ok',
      detail: 'Loaded agent-manifest.json, agentmesh_studio.network.json (4 agents), and links.json (4 peers).',
    },
  ]);
  const [busy, setBusy] = useState(false);

  // Consent modal state (Tenet 2 Trust Boundary)
  const [pendingConsent, setPendingConsent] = useState<PendingConsent | null>(null);

  // Auditor state
  const [auditUrl, setAuditUrl] = useState(REAL_OAW_PEERS[0].networkUrl);
  const [auditReport, setAuditReport] = useState<NetworkAuditReport | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);

  // Architect state
  const [siteName, setSiteName] = useState('Marrow Point Bakery');
  const [siteUrl, setSiteUrl] = useState('https://bakery.example.com/');
  const [sitePurpose, setSitePurpose] = useState(
    'Answer menu & allergen questions, check daily stock, and delegate local delivery to peer courier agents.'
  );
  const bundle = generateAgenticBundle(siteName, siteUrl, sitePurpose);

  const pushTrace = (step: Omit<ExecutionStep, 'id' | 'timestamp'>) => {
    setTrace((prev) => [
      { ...step, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: nowTime() },
      ...prev,
    ]);
  };

  const requestConsent = (peerName: string, url: string): Promise<boolean> => {
    const resolved = new URL(url, window.location.href);
    if (resolved.origin === window.location.origin) return Promise.resolve(true);
    pushTrace({
      agent: 'peer_caller',
      action: 'CONSENT_GATE',
      origin: resolved.origin,
      status: 'consent',
      detail: `Awaiting visitor approval before fetching cross-origin peer ${resolved.origin}`,
    });
    return new Promise((resolve) => {
      setPendingConsent({
        peerName,
        url: resolved.href,
        origin: resolved.origin,
        onApprove: () => {
          setPendingConsent(null);
          pushTrace({
            agent: 'peer_caller',
            action: 'CONSENT_GRANTED',
            origin: resolved.origin,
            status: 'ok',
            detail: `Visitor approved cross-origin GET (credentials: omit) to ${resolved.origin}`,
          });
          resolve(true);
        },
        onDeny: () => {
          setPendingConsent(null);
          pushTrace({
            agent: 'peer_caller',
            action: 'CONSENT_DENIED',
            origin: resolved.origin,
            status: 'warn',
            detail: `Visitor denied cross-origin load for ${resolved.origin}. Blocked safely.`,
          });
          resolve(false);
        },
      });
    });
  };

  const runLiveAudit = async (urlToInspect: string, label?: string) => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const approved = await requestConsent(label || urlToInspect, urlToInspect);
      if (!approved) {
        setAuditError('Cross-origin fetch cancelled by visitor consent gate.');
        return null;
      }
      const res = await fetch(urlToInspect, { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${urlToInspect}`);
      const json = await res.json();
      const report = auditNetworkJson(json, urlToInspect);
      setAuditReport(report);
      pushTrace({
        agent: 'spec_auditor',
        action: 'AUDIT_COMPLETE',
        origin: new URL(urlToInspect, window.location.href).origin,
        status: report.verdict === 'CONFORMING' ? 'ok' : 'warn',
        detail: `${report.verdict} (${report.score}/100) — ${report.agentCount} agents, front_man=${report.frontAgent}`,
      });
      return report;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAuditError(msg);
      pushTrace({
        agent: 'spec_auditor',
        action: 'AUDIT_ERROR',
        origin: urlToInspect,
        status: 'warn',
        detail: msg,
      });
      return null;
    } finally {
      setAuditLoading(false);
    }
  };

  const handleConsoleSubmit = async (customText?: string) => {
    const text = (customText ?? prompt).trim();
    if (!text || busy) return;
    setPrompt('');
    setBusy(true);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: text }]);
    pushTrace({
      agent: 'orchestrator',
      action: 'ROUTE_REQUEST',
      origin: window.location.origin,
      status: 'ok',
      detail: `Received goal: "${text.slice(0, 80)}"`,
    });

    try {
      const lower = text.toLowerCase();
      const matchedPeer =
        REAL_OAW_PEERS.find(
          (p) =>
            lower.includes(p.id.replace('_', ' ')) ||
            lower.includes(p.name.toLowerCase()) ||
            (p.id === 'wwaw_guide' && (lower.includes('worldwide') || lower.includes('guide'))) ||
            (p.id === 'shutdown_clerk' && lower.includes('shutdown')) ||
            (p.id === 'plainly' && lower.includes('plainly')) ||
            (p.id === 'agent_customs' && lower.includes('customs'))
        ) || (lower.includes('this site') || lower.includes('self') ? REAL_OAW_PEERS[0] : null);

      const urlMatch = text.match(/https?:\/\/\S+/);

      if (urlMatch || matchedPeer) {
        const target = urlMatch ? urlMatch[0] : matchedPeer!.networkUrl;
        const targetName = matchedPeer ? matchedPeer.name : target;
        const report = await runLiveAudit(target, targetName);
        if (report) {
          const summaryLines = [
            `**Peer Network Loaded & Audited:** \`${targetName}\``,
            `- **MVP Profile 0.3 Score:** **${report.score}/100 (${report.verdict})**`,
            `- **Front Agent:** \`${report.frontAgent ?? 'none'}\` · **Total Agents:** ${report.agentCount}`,
            `- **Capabilities:** ${report.agents.map((a) => `\`${a.name}\``).join(', ')}`,
            report.externalRefs.length
              ? `- **External Peer/MCP Refs:** ${report.externalRefs.join(', ')}`
              : `- **External Peer/MCP Refs:** None declared`,
          ];

          let extraLlm = '';
          if (llmConfig.mode === 'byok' && llmConfig.apiKey.trim()) {
            pushTrace({
              agent: 'orchestrator',
              action: 'BYOK_INFERENCE',
              origin: llmConfig.provider,
              status: 'ok',
              detail: `Synthesizing peer capabilities using visitor BYOK (${llmConfig.provider}) — key isolated from peer origin`,
            });
            const llmReply = await invokeByokLlm(
              llmConfig,
              'You are AgentMesh Studio orchestrator. Summarize the audited Open Agentic Web peer network concisely in 2-3 sentences.',
              `User request: ${text}\nAudit report: ${JSON.stringify({
                score: report.score,
                verdict: report.verdict,
                frontAgent: report.frontAgent,
                agents: report.agents.map((a) => ({ name: a.name, description: a.description })),
              })}`
            );
            if (llmReply) extraLlm = `\n\n**BYOK Synthesis (${llmConfig.provider}):**\n${llmReply}`;
          }

          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'agent',
              agentName: 'spec_auditor + peer_caller',
              content: summaryLines.join('\n') + extraLlm,
              meta: `${report.verdict} · ${report.score}/100 · Credentials omitted on peer GET`,
            },
          ]);
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'agent',
              agentName: 'peer_caller',
              content: `Could not load \`${target}\` (either visitor denied consent or the remote host blocked CORS).`,
              meta: 'Trust boundary enforced',
            },
          ]);
        }
      } else if (lower.includes('generate') || lower.includes('scaffold') || lower.includes('manifest')) {
        pushTrace({
          agent: 'network_architect',
          action: 'GENERATE_BUNDLE',
          origin: window.location.origin,
          status: 'ok',
          detail: `Generated MVP Profile 0.3 bundle for "${siteName}"`,
        });
        setTab('architect');
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'agent',
            agentName: 'network_architect',
            content: `Opened **Network Architect** with a ready-to-deploy MVP Profile 0.3 bundle (\`agent-manifest.json\`, \`${bundle.slug}.network.json\`, \`links.json\`) that scores **100/100 CONFORMING**.`,
            meta: 'Delegated to network_architect',
          },
        ]);
      } else {
        let reply =
          'I can inspect or call any Open Agentic Web site in your browser. Try asking: **"Audit Shutdown Clerk"**, **"Inspect Agent Customs"**, **"Audit this site"**, or **"Generate a manifest for my website"**.';
        if (llmConfig.mode === 'byok' && llmConfig.apiKey.trim()) {
          const llmReply = await invokeByokLlm(
            llmConfig,
            'You are AgentMesh Studio, a browser-native Open Agentic Web (MVP Profile 0.3) orchestrator. Be helpful and concise.',
            text
          );
          if (llmReply) reply = llmReply;
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'agent',
            agentName: 'orchestrator',
            content: reply,
            meta: llmConfig.mode === 'byok' ? `BYOK (${llmConfig.provider})` : 'Local deterministic runtime',
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'agent',
          agentName: 'orchestrator',
          content: `Runtime error: ${err instanceof Error ? err.message : String(err)}`,
          meta: 'Error handled safely',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">AgentMesh Studio</h1>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                  OAW MVP 0.3
                </span>
                <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-medium text-cyan-300 ring-1 ring-cyan-500/30">
                  {llmConfig.mode === 'byok' && llmConfig.apiKey ? `BYOK: ${llmConfig.provider}` : 'Zero-Key Local'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Browser-Native Multi-Agent Runtime, Spec Auditor & Consent-Gated Peer Orchestrator
              </p>
            </div>
          </div>

          {/* Public Spec Artifact Links */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              { label: 'agent-manifest.json', href: './agent-manifest.json' },
              { label: 'network.json', href: './agentmesh_studio.network.json' },
              { label: 'links.json', href: './links.json' },
              { label: 'runtime.js', href: './runtime.js' },
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 font-mono text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-300"
              >
                <FileJson className="h-3.5 w-3.5" />
                {item.label}
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            ))}
          </div>
        </div>

        {/* Nav Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 px-5 pb-2">
          {(
            [
              { id: 'console', label: 'Agent Console & Trace', icon: Bot },
              { id: 'auditor', label: 'Live Spec Auditor & Peers', icon: ShieldCheck },
              { id: 'architect', label: 'Network Architect', icon: Wrench },
              { id: 'llm', label: 'LLM / BYOK Settings', icon: KeyRound },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                tab === id
                  ? 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-5 py-6">
        {tab === 'console' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Chat Column */}
            <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/60 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-cyan-400" />
                  Browser-Native Agent Network (`orchestrator`)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Audit this site',
                    'Audit Shutdown Clerk',
                    'Audit Agent Customs',
                    'Generate manifest',
                  ].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => handleConsoleSubmit(preset)}
                      disabled={busy}
                      className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4" style={{ minHeight: 380, maxHeight: 480 }}>
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-cyan-600 text-white'
                          : 'border border-slate-800 bg-slate-950/80 text-slate-200'
                      }`}
                    >
                      {m.agentName && (
                        <div className="mb-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-cyan-400">
                          <Bot className="h-3.5 w-3.5" />
                          {m.agentName}
                        </div>
                      )}
                      {m.content}
                      {m.meta && <div className="mt-2 text-[11px] text-slate-400">{m.meta}</div>}
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleConsoleSubmit();
                }}
                className="flex gap-2 border-t border-slate-800 p-3"
              >
                <input
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask orchestrator to audit a peer URL, call a peer network, or generate a manifest..."
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  Run
                </button>
              </form>
            </section>

            {/* Execution Trace Column */}
            <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/60">
              <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-3 text-sm font-semibold text-white">
                <Activity className="h-4 w-4 text-emerald-400" />
                Live Browser Execution & Trust Trace
              </div>
              <div className="flex-1 space-y-2.5 overflow-y-auto p-4" style={{ maxHeight: 520 }}>
                {trace.map((step) => (
                  <div
                    key={step.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-cyan-300">{step.agent}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          step.status === 'ok'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : step.status === 'consent'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {step.action}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-300">{step.detail}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span className="truncate">{step.origin}</span>
                      <span>{step.timestamp}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'auditor' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <h2 className="text-base font-semibold text-white">
                Live Open Agentic Web Peer Explorer & MVP Profile 0.3 Spec Auditor
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Fetch any live cross-origin `.network.json` directly in your browser (with visitor consent & zero credentials sent) and validate Neuro SAN graph conformance + prompt hygiene.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {REAL_OAW_PEERS.map((peer) => (
                  <button
                    key={peer.id}
                    onClick={() => {
                      setAuditUrl(peer.networkUrl);
                      runLiveAudit(peer.networkUrl, peer.name);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/60 hover:text-cyan-300"
                  >
                    <Globe className="h-3.5 w-3.5 text-cyan-400" />
                    {peer.name}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  value={auditUrl}
                  onChange={(e) => setAuditUrl(e.target.value)}
                  placeholder="https://example.com/my_agent.network.json"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                />
                <button
                  onClick={() => runLiveAudit(auditUrl)}
                  disabled={auditLoading}
                  className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  {auditLoading ? 'Auditing...' : 'Audit Network'}
                </button>
              </div>

              {auditError && (
                <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
                  {auditError}
                </div>
              )}
            </div>

            {auditReport && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Conformance Score
                  </div>
                  <div className="mt-2 flex items-baseline gap-3">
                    <span className="text-4xl font-bold text-white">{auditReport.score}</span>
                    <span className="text-sm text-slate-400">/ 100</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        auditReport.verdict === 'CONFORMING'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : auditReport.verdict === 'PARTIAL'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {auditReport.verdict}
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-slate-300">
                    Front Agent: <code className="text-cyan-300">{auditReport.frontAgent ?? 'N/A'}</code> ·{' '}
                    {auditReport.agentCount} node(s)
                  </p>
                  <div className="mt-4 space-y-2">
                    {auditReport.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs"
                      >
                        {chk.passed ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                        )}
                        <div>
                          <div className="font-medium text-slate-200">{chk.label}</div>
                          <div className="text-slate-400">{chk.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-2">
                  <h3 className="text-sm font-semibold text-white">Discovered Agent Graph</h3>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {auditReport.agents.map((a) => (
                      <div
                        key={a.name}
                        className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-cyan-300">{a.name}</span>
                          {a.name === auditReport.frontAgent && (
                            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300">
                              front_man
                            </span>
                          )}
                        </div>
                        {a.description && <p className="mt-1.5 text-slate-300">{a.description}</p>}
                        {a.subtools.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {a.subtools.map((st, idx) => (
                              <span
                                key={idx}
                                className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                              >
                                {typeof st === 'string' ? st : st.url}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'architect' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <h2 className="text-base font-semibold text-white">Agentify Any Website (MVP 0.3)</h2>
              <p className="text-xs text-slate-400">
                Generate conforming static JSON artifacts ready for GitHub Pages, Cloudflare Pages, or any HTTPS host.
              </p>
              <div>
                <label className="text-xs font-medium text-slate-300">Website Name</label>
                <input
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-300">Public HTTPS URL</label>
                <input
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-300">Agent Network Purpose</label>
                <textarea
                  rows={4}
                  value={sitePurpose}
                  onChange={(e) => setSitePurpose(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  onClick={() => downloadJson('agent-manifest.json', bundle.manifest)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  <Download className="h-4 w-4" />
                  Download agent-manifest.json
                </button>
                <button
                  onClick={() => downloadJson(`${bundle.slug}.network.json`, bundle.network)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500/50"
                >
                  <Download className="h-4 w-4" />
                  Download {bundle.slug}.network.json
                </button>
                <button
                  onClick={() => downloadJson('links.json', bundle.links)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500/50"
                >
                  <Download className="h-4 w-4" />
                  Download links.json
                </button>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-2">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-cyan-300">
                  <span>agent-manifest.json</span>
                  <span className="text-emerald-400">Spec 0.3 Ready</span>
                </div>
                <pre className="max-h-60 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-300">
                  {JSON.stringify(bundle.manifest, null, 2)}
                </pre>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-cyan-300">
                  <span>{bundle.slug}.network.json</span>
                  <span className="text-emerald-400">100/100 CONFORMING</span>
                </div>
                <pre className="max-h-64 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-300">
                  {JSON.stringify(bundle.network, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        )}

        {tab === 'llm' && (
          <div className="mx-auto max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="text-base font-semibold text-white">
              Pluggable Inference & Visitor BYOK (Tenet 3)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Your API key stays strictly inside this browser tab’s memory. It is NEVER persisted to any backend and NEVER sent to peer agentic websites when loading cross-origin networks.
            </p>

            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setLlmConfig((c) => ({ ...c, mode: 'local' }))}
                className={`flex-1 rounded-xl border p-3.5 text-left text-xs transition ${
                  llmConfig.mode === 'local'
                    ? 'border-cyan-500 bg-cyan-500/10 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-400'
                }`}
              >
                <div className="font-semibold">Browser-Local Deterministic (Default)</div>
                <div className="mt-1 opacity-80">Zero API key required. Instant offline/CORS execution.</div>
              </button>
              <button
                onClick={() => setLlmConfig((c) => ({ ...c, mode: 'byok' }))}
                className={`flex-1 rounded-xl border p-3.5 text-left text-xs transition ${
                  llmConfig.mode === 'byok'
                    ? 'border-cyan-500 bg-cyan-500/10 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-400'
                }`}
              >
                <div className="font-semibold">Bring Your Own Key (BYOK)</div>
                <div className="mt-1 opacity-80">Direct browser calls to OpenAI, Anthropic, Gemini, or OpenRouter.</div>
              </button>
            </div>

            {llmConfig.mode === 'byok' && (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-medium text-slate-300">Provider</label>
                  <select
                    value={llmConfig.provider}
                    onChange={(e) =>
                      setLlmConfig((c) => ({
                        ...c,
                        provider: e.target.value as LlmConfig['provider'],
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  >
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="custom_openai_compatible">Custom OpenAI-Compatible</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-300">Model</label>
                  <input
                    value={llmConfig.model}
                    onChange={(e) => setLlmConfig((c) => ({ ...c, model: e.target.value }))}
                    placeholder="gpt-4o-mini / claude-3-5-haiku-latest / gemini-2.0-flash"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                {llmConfig.provider === 'custom_openai_compatible' && (
                  <div>
                    <label className="text-xs font-medium text-slate-300">Base URL</label>
                    <input
                      value={llmConfig.baseUrl}
                      onChange={(e) => setLlmConfig((c) => ({ ...c, baseUrl: e.target.value }))}
                      placeholder="https://api.example.com/v1"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>
                )}
                <div>
                  <label className="text-xs font-medium text-slate-300">API Key (Memory-Only)</label>
                  <input
                    type="password"
                    value={llmConfig.apiKey}
                    onChange={(e) => setLlmConfig((c) => ({ ...c, apiKey: e.target.value }))}
                    placeholder="sk-..."
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Tenet 2 Visitor Consent Modal */}
      {pendingConsent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
              <h3 className="text-base font-bold">Cross-Origin Peer Consent Required</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Per Open Agentic Web MVP Profile 0.3 (Trust Boundary), your browser is about to fetch a public agent network from an external origin:
            </p>
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-cyan-300 break-all">
              <div>Origin: {pendingConsent.origin}</div>
              <div className="mt-1 text-slate-400">URL: {pendingConsent.url}</div>
            </div>
            <p className="mt-3 text-[11px] text-emerald-300">
              Safety Guarantee: Request uses <code>credentials: &quot;omit&quot;</code>. Your BYOK API key is NEVER shared with this peer.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={pendingConsent.onDeny}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
              >
                Deny
              </button>
              <button
                onClick={pendingConsent.onApprove}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Approve & Load Peer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
