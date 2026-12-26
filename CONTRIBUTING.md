# Contributing

Install with pnpm install --frozen-lockfile. Follow AGENTS.md. Include a minimal reproduction, tests and the platform used. Use disposable Git fixtures and synthetic data. Keep runtime dependencies small and document exit code changes. Submit security concerns privately.
Build and run node dist/cli.js browser install before pnpm test. Browser fixtures bind ephemeral loopback ports. Do not use live accounts or remote applications in CI.

## Validation fixtures

The [validation runner](validation/run.mjs) uses throwaway Git repositories under validation/run-* and a loopback server. Run node validation/run.mjs static for the lightweight matrix. Install the separate validation dependencies for real React and Next.js builds as described in [validation results](docs/validation.md). Keep synthetic reports, local paths and images out of commits. Static validation also runs on Ubuntu with Node 24 in CI.
