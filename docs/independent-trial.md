# Independent beta trial

Awaiting a participant. Use a fresh terminal with Git, Node 22, 24 or 26 and npm. Obtain the candidate archive from the maintainer and start in its directory. No global installation, browser or AI account is needed.

Verify the archive before installing. Stop if the SHA-256 differs from `bdc3de699a2fee431782dd0b1f4b493f9ffdac051e6e04541cf5f4e5cc1badc8`.

```sh
node -e "console.log(require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync('unbreak-cli-0.5.0-beta.1.tgz')).digest('hex'))"
mkdir cart-trial
cd cart-trial
git init -q
npm init -y
npm install --ignore-scripts ../unbreak-cli-0.5.0-beta.1.tgz
npx --no-install unbreak --version
```

Expect `0.5.0-beta.1` and record the SHA from the candidate handoff. Set up the disposable app below.

```sh
node -e "require('fs').writeFileSync('.gitignore','node_modules/\n.unbreak/\n')"
npm pkg set "scripts.test=node test.cjs"
node -e "require('fs').writeFileSync('test.cjs', 'require(\'node:assert/strict\').equal(require(\'./total.cjs\')(450,3),1350)')"
node -e "require('fs').writeFileSync('total.cjs','module.exports = (price, quantity) => price * quantity;')"
npx --no-install unbreak init
npx --no-install unbreak protect add test.cjs
```

Review package.json, both scripts and .unbreak/config.json. Only the test check should run. Trusted scripts execute with your permissions. Stop if anything looks unfamiliar.

```sh
npx --no-install unbreak snapshot --trust
```

Record the baseline ID. In total.cjs replace `price * quantity` with `price`. Run these separately. The first should exit 1.

```sh
npx --no-install unbreak check --trust
npx --no-install unbreak prompt
```

Describe the evidence. Restore the multiplication and repeat the check against the same baseline. Expect exit 0 and zero findings. Do not snapshot again. Reports stay in .unbreak/.

Record OS, Node/npm versions, installation and download times, time to first protection (target five minutes excluding downloads), both outcomes and any blockers. Return sanitized observations only. Do not send local logs, paths or secrets. Record any help received. A coached or automated run cannot establish independent success.

## Additional Vitest acceptance task

Use a separate disposable project with the same beta. See [configuration](configuration.md).

1. Install the CLI from source using the repository documentation. Report the displayed version. No browser is required.
2. Protect a project file. Capture a baseline for a real Vitest suite with one existing failure and at least one passing test.
3. Introduce another failure. Identify the new regression and explain why the original failure is different.
4. Generate and review a corrective prompt. Repair only the new failure. Verify against the original baseline.
5. Explain the final exit status and locate the local data directory.

Record download time separately. The target for first basic protection is five minutes after prerequisites. If blocked, describe where the documentation stopped being sufficient. Do not ask the implementer for coaching during the trial.

## Return form

| Item | Participant response |
|---|---|
| SHA, operating system, Node and pnpm versions | |
| Installation and download times | |
| Time to first protection and total elapsed time | |
| Steps 1–5, completed or blocked individually | |
| New and existing findings, final exit and explanation | |
| Documentation gaps, interventions and sanitized blockers | |

The maintainer should retain a sanitized result and note any assistance. A coached run or automated installation does not count. Repeat with an independent developer after material onboarding changes.
