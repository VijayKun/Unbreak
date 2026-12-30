# Security policy

[Report a vulnerability privately to the Unbreak maintainers](https://github.com/VijayKun/Unbreak/security/advisories/new) through GitHub. Sign in and select **Security → Report a vulnerability** in VijayKun/Unbreak. Use public issues only for non-sensitive bugs.

In private, include the affected version, platform, impact and minimal synthetic reproduction. Never post vulnerability details publicly or provide secrets, logs or real snapshots.

Review your repository, Git configuration, executable search path and package scripts. Trusted scripts inherit your permissions and environment and may access the network or change files. Timeouts cannot guarantee termination of detached processes. Never run untrusted code with --trust.

Unbreak skips symlinks, common dependency and build directories, .env variants, common credential files and key extensions. Name filters can miss arbitrary secrets and exclude legitimate source files. Keep secrets outside scanned trees. Git metadata can include filenames. Without Git, ignore rules are unavailable. Local snapshots contain paths, hashes, Git metadata and outcomes. Keep .unbreak private and retain an independent copy when agents can modify it.

## Browser boundary

Use disposable test services with read-only GET semantics. Review all paths and flow definitions before running. The browser runs page JavaScript. Origin restrictions and request interception are safeguards, not an operating-system network sandbox. Use isolation for untrusted pages. Browser checks block non-GET/HEAD requests, WebSockets, service workers, other origins, redirects and selected destructive path names. A GET endpoint with side effects remains dangerous. Avoid real accounts and production data. No credential entry, authenticated session import, mutation flows or payment automation are supported.

Only use public paths, titles, labels, test IDs and flow names. They may be stored verbatim. Dynamic strings are fingerprinted, not encrypted. Never put secrets in configuration, filenames or Git metadata. Browser reports omit raw network URLs, query strings, cookies, headers, field values, response bodies and exception text. Keep reports private. Protect package search paths and the optional Playwright cache. Browser binaries are downloaded only by the explicit install command.

Git-aware projects with root .git or .gitignore fail closed during hashing if Git cannot enumerate the working tree. Plain directories still use name filters. External Git helpers and explicitly trusted package scripts remain part of the local trust boundary.

## Screenshot and interaction safety

Treat PNGs, reports and their containing folders as sensitive. Exclude .unbreak/ from Git and CI uploads. HTML embeds copies of screenshots, even when source PNGs are pruned. The default 256 MiB budget (visual.maxMB, 1–4096) covers PNGs only. Each image or comparison canvas is capped at 12 million pixels and 16384 pixels per side. Large HTML files can consume substantial memory. Only confirmed pruning removes obsolete images. History and HTML are retained.

No screenshot is taken without visual opt-in and a public route declaration. Use unauthenticated synthetic data. Public is your declaration, not a privacy detector. All inputs, textareas, contenteditable=true and data-unbreak-private elements are masked by default. Configure additional project or route masks for sensitive text and unstable regions. Missing configured masks invalidate capture. Canvas, frames, dynamic overlays, changing selectors and private data outside masks can still expose information. Never rely on masks as your sole privacy measure.

Interactions require both reviewed configuration and --interact. Only button, link, menuitem and tab roles are accepted. Form-associated controls, downloads and selected dangerous labels are rejected. Non-read requests remain blocked. Additional network restrictions during clicks can prevent legitimate client data loading. A label cannot certify that JavaScript or a GET operation is harmless. Restrict use to trusted disposable test services. Never authorize real purchases, record changes or privileged pages.

Visual file lookup accepts fixed-format content IDs, verifies hashes and rejects unsafe links. The project directory and local index must still be trusted. Avoid concurrent external edits or running in hostile working trees.

Use a trusted installation of Git, Node and the selected package manager. Windows resolution excludes the project working directory, but other PATH entries are still trusted. Git metadata or ignore files in a parent directory now also cause snapshot enumeration to fail closed when Git is unavailable. Do not concurrently modify project content during hashing. Metadata checks cannot detect every same-size replacement or symlink race.

## Reporter and prompt boundaries

Trusted scripts can forge reports or change local files. A unique directory, timestamps, file identity checks and a checksum guard against accidents. They cannot authenticate a hostile runner. Temporary JSON may contain sensitive data until cleanup. Inspect .unbreak/run-* after interruptions. Keep .unbreak private and ignored.

Case names and messages become hashes, which may still be guessable. Use non-sensitive scope labels and filenames. The prompt limits evidence to 20 observations and 4,800 bytes of JSON lines, marks omissions and uses constrained fields. Treat even quoted paths as untrusted. Review before sharing. Offline checks cannot detect changes in remote state, excluded files or external services.

## Continuous execution

Watch defaults to file observation. **Trusted source code, tests, package lifecycle hooks and dependencies can execute arbitrary code with your permissions on every check.** Only authorize a controlled working tree. Browser permission is separate. Use disposable read-only services. Watch never invokes agents or executes repair requests.

Execution guards compare metadata for the selected snapshot, Unbreak configuration, Git configuration, package manifests and locks, common tool configuration, root environment files and recognizable literal script entry points. Sensitive environment and package-manager file contents stay excluded. A detected change revokes execution until a reviewed restart.

This cannot prevent races, resolve every shell expansion, track external configuration or validate installed dependencies. An active script may act before cancellation. Process-tree shutdown is best effort, especially with detached descendants. Never authorize repeated execution while untrusted parties can edit the project.

## Watch cache boundaries

A watch session never persists cached file hashes outside normal snapshots and reports. It repeats Git selection and sensitive-name exclusions on every scan. The worker inherits the local trust boundary and does not execute project checks. Cache inconsistencies trigger a new full walk. Interrupted scans cannot publish a partially filled inventory.

Metadata and events cannot provide an atomic snapshot or guarantee immediate detection on every filesystem. A missed edit that also preserves all identity fields can remain invisible until full reconciliation, now due after 30 seconds when idle. This can delay detection compared with the previous 15-second interval when both notifications and metadata miss an edit. Active verification retains the 15-second deadline. A writer can change files again after verification. Use a fresh standalone `unbreak check` before important decisions, and never treat watch mode as protection from hostile local code.

## MCP

The stdio server grants any connected client the capabilities authorized at launch. By default, verification and local report writes are disabled. Default inspection omits raw test logs, environment, screenshot bytes and network metadata. Tool calls cannot grant script, browser or interaction permissions. Only launch with reviewed flags. Session grants are revoked when reviewed configuration and recognizable script entry points change, including ignored files. Symlinked entry points are refused. The guard does not monitor every transitive script dependency or detect a change restored between requests. Output is derived from untrusted local data and can be shared by a client with its model provider. Keep sensitive data outside projects and review client policies. MCP is not an operating-system sandbox.

The local verification lock coordinates check, snapshot, scan, flows run, watch and MCP verification. Visual comparisons additionally use the visual lock. Visual approval uses the visual lock. Avoid other concurrent report writers. Cancellation and detached subprocess cleanup remain best effort.

## Development onboarding

Setup does not persist trust. Review scripts and lifecycle hooks before consenting. Full setup accepts loopback origins only and never starts the app. Screenshots need separate consent. Doctor inspects local metadata without running package scripts. Only --probe requests a reviewed local route via HEAD. Keep .unbreak private.

## Project-local client settings

Review the exact absolute paths and persistent grants before confirming connect. Only connect trusted projects with trusted installations. A local client can start the configured executable automatically. Never commit machine-specific registrations or backups. Keep the OS temporary directory private. Unbreak never needs client login data or global configuration writes. Project files can already contain credentials. Parsing is local, and previews include only the generated registration and selected grants.

The writer rejects linked files and unexpected directory links, validates syntax and checks the edited document against the requested change. It coordinates its own writers using exclusive locks, saves an existing file privately, stages a replacement and rechecks the original before rename. New files use exclusive creation. File modes and ACLs can change on replacement. This cannot defend against a hostile local process swapping paths in a race or a crash during a first write. Close editors and review permissions after changes. Follow [recovery instructions](docs/connect.md). Disconnect does not stop a running client or revoke a separate global registration.

## Verification profiles

Profiles never grant script, interaction, browser or remote access. Quick checks files only. A narrower report replaces the latest report and cannot attest to skipped layers. Inspect verification.profile, layers and incomplete before relying on a result. Profile selection cannot upgrade MCP operator grants. Run Full in the foreground CLI. Neither watch nor MCP authorizes screenshot capture through a profile.

## Compact exports

Compact HTML contains private screenshots, including hidden and filtered items. Keep it local. A fixed script authorized by a SHA-256 content security policy restores repeated images and filters cards. Report values are escaped as data and never inserted into script source. External resources are blocked. Only open trusted exports. The standard export remains script-free. A shared browser process lasts one capture operation, with fresh contexts and unchanged origin and interaction restrictions.

## Candidate upgrades

Check the archive SHA-256 against a trusted copy before installing. Keep backups and reports private. Recheck client launch paths and grants after an upgrade. Disconnect obsolete registrations before removing their executable. A successful Quick check provides no script or browser assurance.
