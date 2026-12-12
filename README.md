# Shipyard

**The status of your projects, over time. One record per project, a status, and a dated history.**

A [LastDB](https://lastdb.com) app. LastDB lets you build collaborative apps without running infrastructure.

[All apps](https://lastdb.com/apps) · [Install LastDB](https://lastdb.com/docs/install) · [Build an app](https://lastdb.com/developer)

Shipyard is a register: one record per project, a status, and a dated history
of every status change. It only tracks status. It does not manage work, check
evidence, decide who may change a status, or publish anything.

## What a project holds

| Field | Meaning |
|---|---|
| Name | The project. |
| Areas | Labels such as `brain` or `engine`. A project can carry several, so it can cross components. |
| Status | Where the project is now. |
| North Star | One sentence on the outcome, and how to know it is reached. |
| Owner | The person or agent responsible. |
| Public text | What a public page says about the project, once it is public. |
| Links | Where the detail lives: URLs, brain record slugs, work item ids. |
| History | One dated entry per change: what changed, who made it, when, and why. |

## Statuses

`brainstorm`, `spike`, `building`, `alpha`, `beta`, `public`.

Any move between statuses is allowed. Each move needs a reason and records who
made it.

**Dropped** is a marker, not a status. A dropped project leaves the board and
keeps its status and its history. `shipyard restore` puts it back.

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
shipyard serve                            # a read-only web view on http://127.0.0.1:4180/
```

Run `shipyard manual` for the full manual ([MANUAL.md](MANUAL.md)): every command, the JSON
output, the errors and the limits. It is written for people and for agents, and the web view
shows it at `/manual`. `shipyard --help` is the short form.

- `--by <name>` says who makes a change. The default is `$SHIPYARD_ACTOR`, then `$USER`.
- `--yard <name>` picks the register. The default is `$SHIPYARD_YARD`, then `main`.
- `--json` prints machine-readable output on every read and write.

## What Shipyard leaves to others

- It names no reviewer and has no roles. Who may promote a project is policy outside the app.
- It sends nothing to a website. A reader takes `shipyard list --status public --json` and acts on it.
- It holds no tasks or tickets, and no defects.

## How it stores data

Two schemas, both read by key:

- `shipyard/Project`: hash = the yard, range = the project slug. A whole board is one range read under one hash.
- `shipyard/HistoryEntry`: hash = `yard/slug`, range = the entry time plus a suffix. A project's history is one ordered range read.

A change writes the project record and its history entry in one request, so
both commit or neither does.

## Develop

```sh
bun install
lastdb dev up
lastdb dev install owner .
lastdb dev exec --as-app shipyard owner -- ./bin/shipyard board
lastdb dev down --delete
```

`bash scripts/ci.sh` is the merge gate. `bash scripts/product-operations.sh`
runs the actual command on a fresh isolated node and prints what it prints. CI
runs the same script on the stable LastDB release and on the newest nightly.
Both are warnings that do not block until a stable LastDB with app API 2 ships.

## Contributing

Open issues and pull requests in this repository. LastDB's
[contributing guide](https://github.com/EdgeVector/lastdb/blob/main/CONTRIBUTING.md)
and [code of conduct](https://github.com/EdgeVector/lastdb/blob/main/CODE_OF_CONDUCT.md)
apply here too. Ask questions in
[LastDB Discussions](https://github.com/EdgeVector/lastdb/discussions).
