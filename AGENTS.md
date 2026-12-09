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
