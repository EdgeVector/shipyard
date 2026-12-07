## What Shipyard is, and is not (Tom, 2026-12-07)

Shipyard only tracks the status of projects. Keep it that way.

- Do not add reviewer roles, approvals, or a rule on who may change a status.
- Do not add evidence checks before a status change.
- Do not make Shipyard publish to a website or trigger a build. A reader outside the app takes the public set.
- Do not add tickets, tasks, sprints, versions, or a query language.
- The statuses are `brainstorm`, `spike`, `building`, `alpha`, `beta`, `public`. Dropped is a marker, not a status.

Design: `brain get design-shipyard-feature-register --type design`.

`MANUAL.md` is what users and agents read (`shipyard manual`, and `/manual` in the web view).
When a command, an option, a JSON field, an error or a limit changes, update `MANUAL.md` in the
same change. `scripts/ci.sh` checks that it names every command.

<!-- last-stack:generated-evidence:start (managed by last-stack setup; edits inside are overwritten) -->
## Keep raw output outside Git (Tom, 2026-10-23)

- Do not commit raw logs, samples, request/reply dumps, generated receipts, or compressed copies.
- Use the CI summary and artifacts as the validation record. Link the run in the PR.
- Do not create a separate report or `artifact.json` for routine CI. This rule replaces older proof-file requirements.
- Keep useful source scripts and durable design conclusions in Git. Optional evidence files have a cap of 10 files and 100,000 bytes per PR.
- CI keeps raw output in the runner's temporary directory. Other output uses a unique directory outside Git. Use `LAST_STACK_EVIDENCE_ROOT`, or `${XDG_STATE_HOME:-$HOME/.local/state}/last-stack/artifacts/<repo>/`.
- CI records the source revision, download URL, checksum, and expiration. Archive selected results when long retention is necessary.
- Keep secrets out of all output. Verify retained output before cleanup.
- Keep the required `generated-evidence` check and output ignores. Do not evade the check. Product-data exceptions require an exact path and reason in the accepted base policy.

Policy: https://github.com/EdgeVector/.github/tree/main/generated-evidence.
<!-- last-stack:generated-evidence:end -->

<!-- last-stack:no-tests:start -->
## No tests or test coverage requirements (Tom, 2026-10-09)

Situation: `no-tests-all-repos-20261009`.
Decision: `decision-2026-10-09-retire-all-tests-and-test-coverage`.

- Do not write, add, run, restore, or require tests.
- Remove tests and test coverage requirements from CI and all linters.
- Remove earlier test requirements from agent rules, skills, and routines when found.
- This rule supersedes fixture-test, mutation-probe, coverage, and test-gate rules.
- Keep product code and non-test build, format, lint, secret, and deployment checks.
<!-- last-stack:no-tests:end -->
