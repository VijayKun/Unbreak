# Roadmap

## v0.3.0 alpha

- File baselines, protected paths and package-script comparisons.
- Optional Playwright checks, explicit read-only interactions, masked screenshots, local approvals and offline reports.
- Alpha validation matched 36 controlled outcomes on three small fixtures. See [measurements and limitations](docs/validation.md). The hosted matrix runs the core suites on nine OS and Node combinations and adds static validation to Ubuntu / Node 24.

## Phase 4 candidates

1. Exercise larger projects and repeated cold and warm runs before setting performance budgets. Start with browser reuse across viewports and bounded report generation.
2. Distinguish individual failing tests within a failing package script and identify newly introduced errors with the same signature.
3. Calibrate readiness and screenshot tolerances across browser builds and OS fonts. Broaden coverage to server-rendered App Router routes and client navigation.
4. Evaluate externally retained baseline integrity and recovery from interrupted writes.

Preserve explicit script trust and interaction authorization. No stable release date or registry publication is planned here.
