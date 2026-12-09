# Open Agentic Web Challenge — Devpost Submission Copy (AgentMesh Studio)

- **Project Name:** AgentMesh Studio
- **Tagline:** Browser-native Open Agentic Web runtime, MVP Profile 0.3 spec auditor, and consent-gated peer orchestrator — zero backend, zero-key default + BYOK.
- **Public Open Agentic Web URL:** https://ntnfit.github.io/agentmesh-studio/
- **Public GitHub Repo (MIT):** https://github.com/ntnfit/agentmesh-studio
- **Conforming Public Artifacts:**
  - `https://ntnfit.github.io/agentmesh-studio/agent-manifest.json`
  - `https://ntnfit.github.io/agentmesh-studio/agentmesh_studio.network.json`
  - `https://ntnfit.github.io/agentmesh-studio/links.json`
  - `https://ntnfit.github.io/agentmesh-studio/runtime.js`

## What It Does
**AgentMesh Studio** is both a conforming Open Agentic Web site (4-agent Neuro SAN network running 100% in the browser) and a reusable developer tool for the entire Open Agentic Web ecosystem:
1. **Browser-Native Multi-Agent Console (`orchestrator`):** Routes visitor or external-agent requests across local specialists (`spec_auditor`, `peer_caller`, `network_architect`) and real external peer sites (`worldwideagenticweb.org`, `shutdown-clerk.pages.dev`, `plainly-agent`, `agent-customs`).
2. **Consent-Gated Cross-Origin Peer Loading (Tenet 2):** Enforces an explicit visitor approval modal before fetching any cross-origin `.network.json` with `credentials: "omit"`, and logs every step in a Live Execution & Trust Trace.
3. **MVP Profile 0.3 Spec Auditor:** Scores any public `.network.json` from 0–100 across data-only JSON validity, Neuro SAN `tools[]` graph structure, front agent reachability, documentation completeness, and prompt-injection/credential-exfiltration hygiene.
4. **Network Architect:** Lets any web developer generate and download a 100/100 conforming `agent-manifest.json`, `<site>.network.json`, and `links.json` bundle in seconds.
5. **Pluggable Inference (Tenet 3):** Runs out of the box with zero API keys (deterministic local mode) and supports optional visitor BYOK (OpenAI, Anthropic, Gemini, OpenRouter, custom) kept strictly in browser memory and never sent to peer origins.

## 2-Minute Demo Video Script (YouTube Public, < 2 min)
- **0:00–0:20:** Open https://ntnfit.github.io/agentmesh-studio/ and show the 4 public MVP Profile 0.3 artifacts linked in the header (`agent-manifest.json`, `network.json`, `links.json`, `runtime.js`).
- **0:20–0:55:** In **Agent Console**, click **Audit Shutdown Clerk** -> show the **Cross-Origin Peer Consent Modal** -> approve -> show the live CORS fetch, 0–100 conformance score, and Live Execution Trace.
- **0:55–1:25:** Switch to **Live Spec Auditor & Peers**, audit **AgentMesh Studio (This Site)** (100/100 CONFORMING) and **Agent Customs**, showing the discovered agent graph.
- **1:25–1:50:** Switch to **Network Architect** to generate & download a new site's bundle, and briefly show **LLM / BYOK Settings** (Zero-Key Local vs BYOK with strict memory-only key isolation).
