# Agent instructions

Use strict TypeScript, Node 22+ and pnpm. Keep the CLI local and independent of AI vendors. Preserve user work, exclude secrets before hashing and require explicit trust for package scripts. Never reset, revert or publish automatically.

Add regression fixtures to test/ for behavior changes. Run pnpm run lint, pnpm run typecheck, pnpm test and pnpm run build. Exercise dist/cli.js against disposable projects. Report failures and untested platforms honestly. Update HANDOFF.md after every milestone and keep CLI documentation synchronized.

Install the browser test dependency with node dist/cli.js browser install after building. Run the complete suite before submitting. Keep fixture servers on loopback, use synthetic secrets, and test that requests forbidden by the browser policy never reach the server. Never weaken the read-only flow model implicitly.
