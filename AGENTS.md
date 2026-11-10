# O-Finance HelixHarness Guardrails
1. Zero Mock UI Clutter: Never add static placeholder cards or fake indices to `.tsx` pages.
2. Page Size Cap: Single page components (`AgentCenterPage.tsx`, `MarketIntelligencePage.tsx`) must stay under 200 lines.
3. Pre-Commit Gate: Always run `cd backend && /usr/bin/python -m pytest -q` and `bun run lint && bun run build` before finishing.
