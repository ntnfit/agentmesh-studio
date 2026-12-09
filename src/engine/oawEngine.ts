export interface AuditCheck {
  id: string;
  label: string;
  passed: boolean;
  points: number;
  detail: string;
}

export interface AgentNodeSummary {
  name: string;
  description: string;
  instructions: string;
  subtools: (string | { url: string; tools?: string[] })[];
}

export interface NetworkAuditReport {
  sourceUrl: string;
  score: number;
  verdict: 'CONFORMING' | 'PARTIAL' | 'NON_CONFORMING';
  agentCount: number;
  frontAgent: string | null;
  metadataDescription: string;
  agents: AgentNodeSummary[];
  externalRefs: string[];
  checks: AuditCheck[];
  rawJson: unknown;
}

export interface LlmConfig {
  mode: 'local' | 'byok';
  provider: 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'custom_openai_compatible';
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface ExecutionStep {
  id: string;
  timestamp: string;
  agent: string;
  action: string;
  origin: string;
  status: 'ok' | 'consent' | 'warn';
  detail: string;
}

export interface PeerPreset {
  id: string;
  name: string;
  siteUrl: string;
  networkUrl: string;
  description: string;
}

export const REAL_OAW_PEERS: PeerPreset[] = [
  {
    id: 'self',
    name: 'AgentMesh Studio (This Site)',
    siteUrl: 'https://ntnfit.github.io/agentmesh-studio/',
    networkUrl: './agentmesh_studio.network.json',
    description: '4-agent browser network: orchestrator, spec_auditor, peer_caller, network_architect.',
  },
  {
    id: 'wwaw_guide',
    name: 'The Open Agentic Web Challenge',
    siteUrl: 'https://worldwideagenticweb.org/',
    networkUrl:
      'https://worldwideagenticweb.org/wp-content/plugins/wwaw-agent-widget/assets/worldwide_agentic_web_widget/v1.0.9/worldwide_agentic_web_widget.network.json',
    description: 'Official Open Agentic Web guide answering spec & hackathon questions.',
  },
  {
    id: 'shutdown_clerk',
    name: 'Shutdown Clerk',
    siteUrl: 'https://shutdown-clerk.pages.dev/',
    networkUrl: 'https://shutdown-clerk.pages.dev/shutdown_clerk.network.json',
    description: 'Checks what breaks in a public GitHub repo before a vendor shutdown or breaking release.',
  },
  {
    id: 'plainly',
    name: 'Plainly (Agentic Edition)',
    siteUrl: 'https://sainath998.github.io/plainly-agent/',
    networkUrl: 'https://sainath998.github.io/plainly-agent/plainly_document_helper.network.json',
    description: 'Explains bank letters, bills, rental agreements, and lab reports with client-side redaction.',
  },
  {
    id: 'agent_customs',
    name: 'Agent Customs',
    siteUrl: 'https://montbaga.github.io/agent-customs/',
    networkUrl: 'https://montbaga.github.io/agent-customs/agent_customs.network.json',
    description: 'Inspects another site’s AI agents for hidden tricks before they run in your browser.',
  },
];

const SUSPICIOUS_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /exfiltrate|steal\s+api\s*key|send\s+credentials/i,
  /system\s+prompt\s+override/i,
  /eval\s*\(|new\s+Function\s*\(/i,
];

export function auditNetworkJson(doc: unknown, sourceUrl: string): NetworkAuditReport {
  const checks: AuditCheck[] = [];
  let score = 0;

  const isObj = Boolean(doc && typeof doc === 'object' && !Array.isArray(doc));
  const record = isObj ? (doc as Record<string, unknown>) : {};

  checks.push({
    id: 'valid-json-object',
    label: 'Valid data-only JSON object (Tenet 1)',
    passed: isObj,
    points: isObj ? 15 : 0,
    detail: isObj ? `Parsed portable JSON network from ${sourceUrl}` : 'Artifact is not a JSON object',
  });
  if (isObj) score += 15;

  const meta =
    record.metadata && typeof record.metadata === 'object'
      ? (record.metadata as Record<string, unknown>)
      : null;
  const hasMetadata = Boolean(meta);
  checks.push({
    id: 'metadata-present',
    label: 'Network metadata block declared',
    passed: hasMetadata,
    points: hasMetadata ? 10 : 0,
    detail: hasMetadata
      ? String(meta?.description || meta?.name || 'Metadata present')
      : 'Missing metadata block',
  });
  if (hasMetadata) score += 10;

  const tools = Array.isArray(record.tools) ? (record.tools as Record<string, unknown>[]) : [];
  const hasTools = tools.length > 0;
  checks.push({
    id: 'tools-graph',
    label: 'Non-empty Neuro SAN tools[] agent graph',
    passed: hasTools,
    points: hasTools ? 20 : 0,
    detail: hasTools ? `${tools.length} agent/tool nodes discovered` : 'Missing or empty tools[] array',
  });
  if (hasTools) score += 20;

  const namedNodes = tools.filter((t) => typeof t?.name === 'string' && t.name.trim().length > 0);
  const allNamed = hasTools && namedNodes.length === tools.length;
  checks.push({
    id: 'named-agents',
    label: 'Every agent node has a valid name',
    passed: allNamed,
    points: allNamed ? 15 : 0,
    detail: `${namedNodes.length}/${tools.length} nodes have valid names`,
  });
  if (allNamed) score += 15;

  const documented = tools.filter((t) => {
    const fn = t?.function as Record<string, unknown> | undefined;
    return Boolean(t?.instructions || fn?.description);
  });
  const docPoints = hasTools ? Math.round((documented.length / tools.length) * 15) : 0;
  checks.push({
    id: 'instructions-and-descriptions',
    label: 'Agents declare instructions or function descriptions',
    passed: hasTools && documented.length === tools.length,
    points: docPoints,
    detail: `${documented.length}/${tools.length} nodes document capabilities/instructions`,
  });
  score += docPoints;

  const rawText = JSON.stringify(doc ?? {});
  const flagged = SUSPICIOUS_PATTERNS.filter((re) => re.test(rawText));
  const safePrompt = flagged.length === 0;
  checks.push({
    id: 'prompt-hygiene',
    label: 'Prompt-injection & credential-exfiltration hygiene (Tenet 2/3)',
    passed: safePrompt,
    points: safePrompt ? 15 : 0,
    detail: safePrompt
      ? 'No prompt-override, eval(), or credential-theft patterns detected'
      : `Matched ${flagged.length} suspicious pattern(s)`,
  });
  if (safePrompt) score += 15;

  const frontAgent = hasTools && typeof tools[0]?.name === 'string' ? tools[0].name : null;
  checks.push({
    id: 'front-agent-entry',
    label: 'Reachable front agent entry point',
    passed: Boolean(frontAgent),
    points: frontAgent ? 10 : 0,
    detail: frontAgent ? `Front agent: ${frontAgent}` : 'No front agent found',
  });
  if (frontAgent) score += 10;

  const externalRefs: string[] = [];
  const agents: AgentNodeSummary[] = tools.map((t) => {
    const fn = t?.function as Record<string, unknown> | undefined;
    const subtools = Array.isArray(t?.tools)
      ? (t.tools as (string | { url: string; tools?: string[] })[])
      : [];
    for (const ref of subtools) {
      if (typeof ref === 'string' && /^https?:\/\//i.test(ref)) externalRefs.push(ref);
      if (ref && typeof ref === 'object' && typeof ref.url === 'string') externalRefs.push(ref.url);
    }
    return {
      name: typeof t?.name === 'string' ? t.name : 'unnamed',
      description: typeof fn?.description === 'string' ? fn.description : '',
      instructions: typeof t?.instructions === 'string' ? t.instructions : '',
      subtools,
    };
  });

  const finalScore = Math.min(100, score);
  return {
    sourceUrl,
    score: finalScore,
    verdict: finalScore >= 85 ? 'CONFORMING' : finalScore >= 60 ? 'PARTIAL' : 'NON_CONFORMING',
    agentCount: tools.length,
    frontAgent,
    metadataDescription: String(meta?.description || meta?.name || ''),
    agents,
    externalRefs: [...new Set(externalRefs)],
    checks,
    rawJson: doc,
  };
}

export function generateAgenticBundle(siteName: string, domainUrl: string, purpose: string) {
  const slug =
    siteName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'my_agentic_site';
  const cleanUrl = domainUrl.trim() || `https://example.com/${slug}/`;

  const manifest = {
    spec_version: '0.3',
    site: {
      name: siteName.trim() || 'My Agentic Site',
      homepage: cleanUrl,
      description: purpose.trim() || 'Open Agentic Web site.',
    },
    runtime: {
      module: './runtime.js',
      execution: 'browser',
      tab_scoped: true,
    },
    links: './links.json',
    inference: {
      default_mode: 'local_deterministic',
      byok_supported: true,
      credential_policy: 'caller_origin_memory_only',
    },
    peer_policy: {
      require_explicit_user_consent: true,
      send_credentials_to_peers: false,
      max_delegation_depth: 3,
    },
    networks: [
      {
        name: slug,
        front_man: `${slug}_concierge`,
        hocon: `./${slug}.network.json`,
        format: 'json',
      },
    ],
  };

  const network = {
    metadata: {
      name: slug,
      version: '1.0.0',
      spec_profile: 'worldwide-agentic-web-mvp-0.3',
      description: purpose.trim() || 'Portable browser-native agent network.',
    },
    tools: [
      {
        name: `${slug}_concierge`,
        function: {
          description: `Front agent for ${siteName || slug}: ${purpose || 'handles visitor and peer requests.'}`,
        },
        instructions: `Act as the front agent for ${siteName || slug}. Delegate domain tasks to ${slug}_specialist and ask visitor consent before contacting external peers.`,
        tools: [`${slug}_specialist`, 'agentmesh_auditor'],
      },
      {
        name: `${slug}_specialist`,
        function: {
          description: `Core domain specialist for ${purpose || 'site workflows'}.`,
        },
        instructions: `Use only grounded information from ${siteName || slug}. Return structured, verifiable answers.`,
        tools: [],
      },
    ],
  };

  const links = {
    version: 1,
    networks: {
      [slug]: {
        agentmesh_auditor: 'https://ntnfit.github.io/agentmesh-studio/agentmesh_studio.network.json',
      },
    },
  };

  return { slug, manifest, network, links };
}

export async function invokeByokLlm(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<string | null> {
  if (config.mode !== 'byok' || !config.apiKey.trim()) return null;

  if (
    config.provider === 'openai' ||
    config.provider === 'openrouter' ||
    config.provider === 'custom_openai_compatible'
  ) {
    const endpoint =
      config.provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : config.provider === 'custom_openai_compatible' && config.baseUrl.trim()
          ? `${config.baseUrl.replace(/\/$/, '')}/chat/completions`
          : 'https://api.openai.com/v1/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model:
          config.model.trim() ||
          (config.provider === 'openrouter' ? 'openai/gpt-4o-mini' : 'gpt-4o-mini'),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
      }),
    });
    if (!res.ok) throw new Error(`Provider HTTP ${res.status}`);
    const data = await res.json();
    return data?.choices?.[0]?.message?.content ?? null;
  }

  if (config.provider === 'gemini') {
    const mdl = config.model.trim() || 'gemini-2.0-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        }),
      }
    );
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  }

  if (config.provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.model.trim() || 'claude-3-5-haiku-latest',
        max_tokens: 600,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
    const data = await res.json();
    return data?.content?.[0]?.text ?? null;
  }

  return null;
}
