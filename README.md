# Shipyard

**The status of your projects, over time. One record per project, a status, and a dated history.**

A [LastDB](https://lastdb.com) app. LastDB lets you build collaborative apps without running infrastructure.

[All apps](https://lastdb.com/apps) · [Install LastDB](https://lastdb.com/docs/install) · [Build an app](https://lastdb.com/developer)

Shipyard is a register: one record per project, a status, and a dated history
of every status change. It only tracks status. It does not manage work, check
evidence, decide who may change a status, or publish anything.

## Use

```sh
shipyard add semantic-search --name "Semantic search" --area brain,lastseek \
  --owner brain-agent --north-star "Ask the brain a question and get the right record first."
shipyard set semantic-search spike --reason "worth an experiment"
shipyard                                  # the board
shipyard board --area brain               # the board for one area
shipyard show semantic-search             # one project and its history
shipyard drop semantic-search --reason "paused until next quarter"
shipyard list --status public --json      # the public set, for a reader such as a website job
shipyard list --stale-days 14             # not changed for two weeks
shipyard list --missing north-star        # incomplete records
shipyard log --since 2026-12-01           # what changed across the yard
shipyard serve                            # a read-only web view on http://127.0.0.1:4180/
```

Run `shipyard manual` for the full manual ([MANUAL.md](MANUAL.md)): every command, the JSON
output, the errors and the limits. It is written for people and for agents, and the web view
shows it at `/manual`. `shipyard --help` is the short form.

## Develop

```sh
bun install
lastdb dev up
lastdb dev install owner .
lastdb dev exec --as-app shipyard owner -- ./bin/shipyard board
lastdb dev down --delete
```

`bash scripts/ci.sh` is the merge gate.
