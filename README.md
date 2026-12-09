# AgentMesh Studio — Open Agentic Web Runtime & Peer Orchestrator

**AgentMesh Studio** is an open-source, browser-native multi-agent website conforming to the **Worldwide Agentic Web MVP Profile 0.3** specification (Cognizant AI Lab / MIT NANDA / Mozilla Otari).

## Public Open Agentic Web Artifacts
- **Live Site:** https://ntnfit.github.io/agentmesh-studio/
- **Site Manifest:** `./agent-manifest.json`
- **Resolved Agent Network (Neuro SAN JSON):** `./agentmesh_studio.network.json`
- **Peer Link Map:** `./links.json`
- **Standalone Browser Runtime:** `./runtime.js`
- **A2A Agent Card (Optional Discovery):** `./.well-known/agent-card.json`

## Key Features
1. **4-Agent Browser-Native Network (`orchestrator`, `spec_auditor`, `peer_caller`, `network_architect`)** running 100% client-side with zero backend server.
2. **Live Spec Auditor & Peer Explorer:** Fetches real Open Agentic Web `.network.json` sites via CORS (`credentials: "omit"`), scores MVP Profile 0.3 conformance (0–100), visualizes agent graphs, and flags prompt-injection or credential-exfiltration patterns.
3. **Tenet 2 Consent Gate:** Prompts explicit visitor approval before contacting any cross-origin peer site.
4. **Tenet 3 Pluggable Inference (Zero-Key Local + BYOK):** Works out of the box with zero API keys, plus optional visitor BYOK (OpenAI, Anthropic, Gemini, OpenRouter, or custom OpenAI-compatible) kept strictly in tab memory.
5. **Network Architect:** Generates and downloads spec-compliant `agent-manifest.json`, `<slug>.network.json`, and `links.json` bundles for any website.

## Local Development & Tests
```bash
npm install
npm test
npm run build
npm run dev
```

## License
MIT
