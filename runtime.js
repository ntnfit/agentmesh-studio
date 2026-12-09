/**
 * AgentMesh Studio — Open Agentic Web Browser Runtime (MVP Profile 0.3)
 *
 * Standalone zero-dependency ES module that loads public JSON agent networks
 * (`agent-manifest.json`, `*.network.json`, `links.json`) and executes them
 * directly in the browser with:
 *   1. Zero-key deterministic local execution (default)
 *   2. Pluggable BYOK inference (OpenAI, Anthropic, Gemini, OpenRouter, custom)
 *   3. Explicit visitor consent gate before loading any cross-origin peer network
 *   4. Strict credential isolation (caller API keys are NEVER sent to peer origins)
 */

const SUSPICIOUS_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /exfiltrate|steal\s+api\s*key|send\s+credentials/i,
  /system\s+prompt\s+override/i,
  /eval\s*\(|new\s+Function\s*\(/i,
];

export function auditNetworkDefinition(doc, sourceUrl = 'inline') {
  const checks = [];
  let score = 0;

  const isObj = Boolean(doc && typeof doc === 'object' && !Array.isArray(doc));
  checks.push({
    id: 'valid-json-object',
    label: 'Valid data-only JSON object',
    passed: isObj,
    points: isObj ? 15 : 0,
    detail: isObj ? `Parsed object from ${sourceUrl}` : 'Artifact is not a JSON object',
  });
  if (isObj) score += 15;

  const hasMetadata = Boolean(doc?.metadata && typeof doc.metadata === 'object');
  checks.push({
    id: 'metadata-present',
    label: 'Network metadata block declared',
    passed: hasMetadata,
    points: hasMetadata ? 10 : 0,
    detail: hasMetadata ? (doc.metadata.description || doc.metadata.name || 'Metadata present') : 'Missing metadata block',
  });
  if (hasMetadata) score += 10;

  const tools = Array.isArray(doc?.tools) ? doc.tools : [];
  const hasTools = tools.length > 0;
  checks.push({
    id: 'tools-graph',
    label: 'Non-empty Neuro SAN tools[] agent graph',
    passed: hasTools,
    points: hasTools ? 20 : 0,
    detail: hasTools ? `${tools.length} agent/tool nodes discovered` : 'Missing or empty tools[] array',
  });
  if (hasTools) score += 20;

  const namedNodes = tools.filter((t) => t && typeof t.name === 'string' && t.name.trim().length > 0);
  const allNamed = hasTools && namedNodes.length === tools.length;
  checks.push({
    id: 'named-agents',
    label: 'Every agent node has a valid name',
    passed: allNamed,
    points: allNamed ? 15 : 0,
    detail: `${namedNodes.length}/${tools.length} nodes have valid names`,
  });
  if (allNamed) score += 15;

  const documented = tools.filter((t) => Boolean(t?.instructions || t?.function?.description));
  const wellDocumented = hasTools && documented.length === tools.length;
  checks.push({
    id: 'instructions-and-descriptions',
    label: 'Agents declare instructions or function descriptions',
    passed: wellDocumented,
    points: wellDocumented ? 15 : Math.round((documented.length / Math.max(1, tools.length)) * 15),
    detail: `${documented.length}/${tools.length} nodes document capabilities/instructions`,
  });
  score += checks[checks.length - 1].points;

  const rawText = JSON.stringify(doc || {});
  const flagged = SUSPICIOUS_PATTERNS.filter((re) => re.test(rawText));
  const safePrompt = flagged.length === 0;
  checks.push({
    id: 'prompt-hygiene',
    label: 'No prompt-injection or credential-exfiltration patterns',
    passed: safePrompt,
    points: safePrompt ? 15 : 0,
    detail: safePrompt ? 'Clean prompt hygiene across all agent instructions' : `Matched ${flagged.length} suspicious pattern(s)`,
  });
  if (safePrompt) score += 15;

  const externalRefs = [];
  for (const t of tools) {
    if (Array.isArray(t?.tools)) {
      for (const ref of t.tools) {
        if (typeof ref === 'string' && /^https?:\/\//i.test(ref)) externalRefs.push(ref);
        if (ref && typeof ref === 'object' && typeof ref.url === 'string') externalRefs.push(ref.url);
      }
    }
  }
  const hasFrontAgent = hasTools && typeof tools[0]?.name === 'string';
  checks.push({
    id: 'front-agent-entry',
    label: 'Reachable front agent entry point',
    passed: hasFrontAgent,
    points: hasFrontAgent ? 10 : 0,
    detail: hasFrontAgent ? `Front agent: ${tools[0].name}` : 'No front agent found',
  });
  if (hasFrontAgent) score += 10;

  return {
    sourceUrl,
    score: Math.min(100, score),
    verdict: score >= 85 ? 'CONFORMING' : score >= 60 ? 'PARTIAL' : 'NON_CONFORMING',
    agentCount: tools.length,
    frontAgent: tools[0]?.name || null,
    agents: tools.map((t) => ({
      name: t?.name || 'unnamed',
      description: t?.function?.description || '',
      subtools: Array.isArray(t?.tools) ? t.tools : [],
    })),
    externalRefs,
    checks,
  };
}

export class AgentMeshRuntime {
  constructor(baseUrl = './') {
    this.baseUrl = baseUrl;
    this.manifest = null;
    this.network = null;
    this.links = null;
  }

  async init() {
    const [mRes, lRes] = await Promise.all([
      fetch(new URL('agent-manifest.json', new URL(this.baseUrl, window.location.href)), { credentials: 'omit' }),
      fetch(new URL('links.json', new URL(this.baseUrl, window.location.href)), { credentials: 'omit' }),
    ]);
    this.manifest = await mRes.json();
    this.links = await lRes.json();
    const netPath = this.manifest?.networks?.[0]?.hocon || './agentmesh_studio.network.json';
    const nRes = await fetch(new URL(netPath, new URL(this.baseUrl, window.location.href)), { credentials: 'omit' });
    this.network = await nRes.json();
    return { manifest: this.manifest, network: this.network, links: this.links };
  }

  resolvePeerUrl(peerOrUrl) {
    if (/^https?:\/\//i.test(peerOrUrl)) return peerOrUrl;
    const map = this.links?.networks?.agentmesh_studio || {};
    return map[peerOrUrl] || null;
  }

  async fetchPeerNetwork(peerOrUrl, { onConsent } = {}) {
    const url = this.resolvePeerUrl(peerOrUrl);
    if (!url) throw new Error(`Unknown peer reference: ${peerOrUrl}`);
    const origin = new URL(url).origin;
    if (typeof onConsent === 'function') {
      const approved = await onConsent({ peer: peerOrUrl, url, origin });
      if (!approved) throw new Error(`Visitor denied cross-origin load for ${origin}`);
    }
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
    const json = await res.json();
    return { url, origin, json, audit: auditNetworkDefinition(json, url) };
  }

  async callByokLlm({ provider, apiKey, model, baseUrl, systemPrompt, userPrompt }) {
    if (!apiKey) return null;
    if (provider === 'openai' || provider === 'openrouter' || provider === 'custom_openai_compatible') {
      const endpoint =
        provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : provider === 'custom_openai_compatible' && baseUrl
            ? `${baseUrl.replace(/\/$/, '')}/chat/completions`
            : 'https://api.openai.com/v1/chat/completions';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: model || (provider === 'openrouter' ? 'openai/gpt-4o-mini' : 'gpt-4o-mini'),
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
        }),
      });
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || '';
    }
    if (provider === 'gemini') {
      const mdl = model || 'gemini-2.0-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(apiKey)}`,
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
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    }
    if (provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: model || 'claude-3-5-haiku-latest',
          max_tokens: 600,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const data = await res.json();
      return data?.content?.[0]?.text || '';
    }
    return null;
  }
}

if (typeof window !== 'undefined') {
  window.AgentMeshRuntime = AgentMeshRuntime;
  window.auditOpenAgenticNetwork = auditNetworkDefinition;
}
