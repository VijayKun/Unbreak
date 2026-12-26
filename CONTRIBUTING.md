# Contributing

Install with pnpm install --frozen-lockfile. Follow AGENTS.md. Include a minimal reproduction, tests and the platform used. Use disposable Git fixtures and synthetic data. Keep runtime dependencies small and document exit code changes. Submit security concerns privately.
Build and run node dist/cli.js browser install before pnpm test. Browser fixtures bind ephemeral loopback ports. Do not use live accounts or remote applications in CI.
