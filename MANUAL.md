# Shipyard manual

For anyone who uses Shipyard: a person at a terminal, or an agent. Read it any
time with `shipyard manual`, or open `/manual` in the web view.

Shipyard records the status of each project and the history of every status
change. It tracks status and nothing else. It does not manage work, check
evidence, approve anything, or publish anything. It records who made a change;
it does not decide who may make one. Follow your own rules for when you are
allowed to change a status.

Run it as the `shipyard` command. Every command except `shipyard manual`,
`--help` and `--version` needs the LastDB node running. Add `--json` to a
command for machine-readable output.

## Words

- **Yard**: one register of projects. The default yard is `main`.
- **Project**: one record, found by its slug (1-80 lowercase letters, digits
  or dashes, for example `one-click-connect`).
- **Status**: one of `brainstorm`, `spike`, `building`, `alpha`, `beta`,
  `public`.
- **Dropped**: a marker, not a status. A dropped project leaves the board and
  keeps its status and history. `restore` puts it back.
- **Area**: a plain label such as `engine`, `apps`, `sharing`, `website`. A
  project can carry several.

## Read commands

```
shipyard [board] [--area <name>]... [--dropped]
shipyard list [--status <status>] [--area <name>]... [--dropped]
              [--stale-days <n>] [--missing north-star|links]...
shipyard show <slug>
shipyard history <slug>
shipyard log [--since <date>]
shipyard manual
shipyard serve [--port 4180]
```

- `board`: every project on the board, grouped by status. `--dropped` also
  shows the dropped projects.
- `list`: a flat list. `--dropped` includes dropped projects (without it they
  are left out). `shipyard list --status public --json` is the public set.
  `--stale-days <n>` keeps the projects whose `updated_at` date (UTC) is `n`
  days old or more (`n` from 1). `--missing north-star` and `--missing links`
  keep the projects with that field empty; with both, either one is enough.
  The other filters still apply.
- `show`: one project with its history.
- `history`: the history only, oldest first.
- `log`: the history of every project in the yard, dropped ones included,
  merged, oldest first. `--since <date>` (`YYYY-MM-DD`, UTC) keeps the entries
  from the start of that day on. It shows history entries only, so a change
  made with `edit` is not in it.
- `manual`: this text. It does not need the node.
- `serve`: a read-only web view on 127.0.0.1: the board at `/`, one page per
  project at `/p/<slug>`, this manual at `/manual`, and the board as JSON at
  `/api/board`. It runs until you stop it. It answers only requests whose
  `Host` is `127.0.0.1:<port>` or `localhost:<port>`; others get HTTP 403.

## Write commands

```
shipyard add <slug> --name <text> [--status <status>] [--area <name>]...
             [--owner <name>] [--north-star <text>] [--public-text <text>]
             [--link <url-or-id>]... [--reason <text>]
shipyard edit <slug> [--name <text>] [--area <name>]... [--owner <name>]
             [--north-star <text>] [--public-text <text>] [--link <url-or-id>]...
shipyard set <slug> <status> --reason <text>
shipyard drop <slug> --reason <text>
shipyard restore <slug> --reason <text>
```

- `add` creates a project. Without `--status` it starts at `brainstorm`.
- `edit` changes the descriptive fields. `--area` and `--link` replace the
  whole list; pass `""` to clear one. `edit` does not change the status and
  writes no history entry.
- `set` changes the status. `--reason` is required. Any move between statuses
  is allowed. Setting the status a project already has is refused.
- `drop` and `restore` require `--reason`.
- Every `add`, `set`, `drop` and `restore` writes one history entry: what
  changed, who, when, and why.

## Options for every command

```
--yard <name>   the register (default: $SHIPYARD_YARD, else "main")
--by <name>     who makes the change (default: $SHIPYARD_ACTOR, else $USER)
--json          machine-readable output
-h, --help
--version
```

An agent passes `--by <its own name>` on every write, or sets
`SHIPYARD_ACTOR`. Write a reason a person can act on: what is true now and the
evidence, for example
`--reason "1.0.18 on PROD stable; the sharing run is green"`.

## JSON shapes

A project (`list` returns an array of these; `show` returns one plus `history`):

```json
{
  "yard": "main",
  "slug": "project-board",
  "name": "Project status board",
  "areas": ["apps", "tooling"],
  "status": "building",
  "status_since": "2026-12-07T19:29:05.827Z",
  "north_star": "Every active project has one clear status and dated history",
  "owner": "shipyard-owner",
  "public_text": "",
  "links": ["https://github.com/EdgeVector/shipyard"],
  "dropped_at": "",
  "dropped_reason": "",
  "created_at": "2026-12-07T19:29:05.827Z",
  "updated_at": "2026-12-07T19:29:05.827Z"
}
```

A project is dropped when `dropped_at` is not empty.

A history entry (`history --json` returns an array; `show --json` has it under
`history`):

```json
{
  "id": "2026-12-07T18:17:52.318Z-34e89db9",
  "kind": "created",
  "status": "building",
  "previous_status": "",
  "by": "claude",
  "reason": "v1 merged in EdgeVector/shipyard PR 1",
  "at": "2026-12-07T18:17:52.318Z"
}
```

`kind` is one of `created`, `status`, `dropped`, `restored`.

`log --json` returns an array of history entries, each with one more field,
`slug`: the project the entry is about.

The board (`shipyard board --json`, and `/api/board` in the web view):

```json
{
  "yard": "main",
  "date": "2026-12-07",
  "areas": [],
  "columns": [
    { "status": "brainstorm", "label": "Brainstorm", "projects": [] },
    { "status": "spike", "label": "Spike", "projects": [] }
  ],
  "dropped": [],
  "dropped_count": 4
}
```

`columns` always has the six statuses in order. Each `projects` entry is a
project as above.

## Errors

- Exit 0: done.
- Exit 1: refused. Examples: no such project, the slug already exists, the
  same status again, a missing `--reason`, or the project changed while you
  were writing (read it again and retry).
- Exit 2: wrong usage.

The error is plain text on stderr:

```
shipyard: No project "no-such-project" in yard "main".
hint: Run `shipyard list --dropped` to see every project.
```

With `--json` it is one JSON object on stderr instead. `hint` is `""` when
there is none:

```json
{"error":{"code":"not_found","message":"No project \"no-such-project\" in yard \"main\".","hint":"Run `shipyard list --dropped` to see every project."}}
```

Act on `code`, not on `message`:

| Code | Meaning |
|---|---|
| `usage` | Unknown command or option, or a bad option value (exit 2). |
| `missing` | A required value was not given. |
| `bad_yard`, `bad_slug`, `bad_status`, `bad_area`, `bad_link`, `bad_text` | That value is not valid. |
| `too_long`, `too_many` | A limit below was passed. |
| `not_found` | No such project in this yard. |
| `exists` | `add`: the slug is taken. |
| `no_change` | The project already has that status or marker. |
| `conflict` | The project changed while you were writing. Read it again, check the change is still needed, and retry. |
| `not_applied` | The write waits for approval on this database. |
| `node_unreachable` | The LastDB node did not answer. |
| `node_version` | The node serves another app API version. |
| `not_installed` | The node does not hold the Shipyard schemas. |
| `bad_reply` | LastDB sent a reply that Shipyard cannot use. |
| `too_large` | A read did not finish within the page limit. |
| `port_in_use` | `serve` could not listen on the port. |
| `internal` | Any other failure. |

A refusal from LastDB that is not listed here keeps LastDB's own code, so treat
an unknown code as a failure that you do not retry.

Keep stdout and stderr apart when you parse JSON:
`shipyard board --json > board.json 2> board.err`.

## Limits

Name 200 characters; owner and `--by` 100; reason and North Star 1000; public
text 4000; a link 500; at most 20 links and 20 areas per project.

## How to use it well

- Read the whole board with one `shipyard board --json` call. Do not call
  `show` once per project.
- To find what changed recently, run `shipyard log --since <date>` once. Read
  `history` only for the one project you need.
- Before you change a status, read the project and check that the change is
  still needed.
- Do not create a project for a task, a bug or a pull request. A project is a
  big track of work that has a status over weeks or months.
- To keep the board current, look through `shipyard list --stale-days 14` and
  `shipyard list --missing north-star --missing links`.
- Shipyard has no bulk import and no delete (use `drop`).
