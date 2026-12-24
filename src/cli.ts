#!/usr/bin/env bun
/**
 * shipyard: the status of your projects, over time.
 *
 * One record per project, six statuses, a Dropped marker, and a dated history
 * of every change. Shipyard only tracks status: it does not manage work, check
 * evidence, decide who may change a status, or publish anything.
 */
import { parseArgs } from "node:util";

import { boardText, buildBoard, historyText, isMissing, isStale, logText, projectText } from "./board.ts";
import { manualText } from "./manual.ts";
import {
  LIMITS,
  STATUSES,
  STATUS_LABEL,
  ShipyardError,
  checkAreas,
  checkLinks,
  checkMissing,
  checkSince,
  checkSlug,
  checkStaleDays,
  checkStatus,
  checkText,
  checkYard,
  fail,
  isDropped,
  type Project,
} from "./model.ts";
import { VERSION, createProject, open, readProject, readYard, readYardLog, replaceProject, type Stored } from "./store.ts";
import { serve } from "./web.ts";

const DEFAULT_PORT = 4180;

const USAGE = `shipyard ${VERSION}: the status of your projects, over time

Usage:
  shipyard [board] [--area <name>]... [--dropped]
      The board: every project on it, grouped by status.
  shipyard list [--status <status>] [--area <name>]... [--dropped]
               [--stale-days <n>] [--missing north-star|links]...
      A flat list. \`shipyard list --status public --json\` is the public set.
      --stale-days keeps projects not changed for n days or more; --missing
      keeps projects with that field empty.
  shipyard show <slug>                 one project and its history
  shipyard history <slug>              the history only
  shipyard log [--since <date>]        every project's history, merged by time
  shipyard add <slug> --name <text> [--status <status>] [--area <name>]...
               [--owner <name>] [--north-star <text>] [--public-text <text>]
               [--link <url-or-id>]... [--reason <text>]
  shipyard edit <slug> [--name] [--area]... [--owner] [--north-star]
               [--public-text] [--link]...
      --area and --link replace the whole list. Pass "" to clear one.
  shipyard set <slug> <status> --reason <text>
  shipyard drop <slug> --reason <text>       take a project off the board
  shipyard restore <slug> --reason <text>    put a dropped project back
  shipyard serve [--port ${DEFAULT_PORT}]             a read-only web view on 127.0.0.1
  shipyard manual                          the full manual, for people and agents

Statuses: ${STATUSES.join(", ")}.
Dropped is a marker, not a status: a dropped project keeps its status and history.

Options:
  --yard <name>   the register of projects (default: $SHIPYARD_YARD, else "main")
  --by <name>     who makes the change (default: $SHIPYARD_ACTOR, else $USER)
  --json          machine-readable output
  -h, --help
  --version

Every change records who made it, when, and why. Shipyard does not decide who
may change a status.
`;

type Opts = {
  yard?: string;
  by?: string;
  json?: boolean;
  area?: string[];
  dropped?: boolean;
  status?: string;
  name?: string;
  owner?: string;
  "north-star"?: string;
  "public-text"?: string;
  link?: string[];
  "stale-days"?: string;
  missing?: string[];
  since?: string;
  reason?: string;
  port?: string;
  help?: boolean;
  version?: boolean;
};

function yardOf(opts: Opts): string {
  return checkYard(opts.yard ?? process.env.SHIPYARD_YARD ?? "main");
}

function actorOf(opts: Opts): string {
  const actor = checkText("by", opts.by ?? process.env.SHIPYARD_ACTOR ?? process.env.USER, LIMITS.actor, false);
  if (!actor) fail("missing", "Who makes this change? Pass --by <name> or set SHIPYARD_ACTOR.");
  return actor;
}

function emit(opts: Opts, value: unknown, text: () => string): void {
  console.log(opts.json ? JSON.stringify(value, null, 2) : text());
}

function requireProject(stored: Stored | null, slug: string, yard: string): Stored {
  if (!stored) fail("not_found", `No project "${slug}" in yard "${yard}".`, "Run `shipyard list --dropped` to see every project.");
  return stored;
}

async function run(argv: string[]): Promise<number> {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      yard: { type: "string" },
      by: { type: "string" },
      json: { type: "boolean" },
      area: { type: "string", multiple: true },
      dropped: { type: "boolean" },
      status: { type: "string" },
      name: { type: "string" },
      owner: { type: "string" },
      "north-star": { type: "string" },
      "public-text": { type: "string" },
      link: { type: "string", multiple: true },
      "stale-days": { type: "string" },
      missing: { type: "string", multiple: true },
      since: { type: "string" },
      reason: { type: "string" },
      port: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean" },
    },
  });
  const opts = parsed.values as Opts;
  const [command = "board", ...rest] = parsed.positionals;
  if (opts.help || command === "help") {
    console.log(USAGE);
    return 0;
  }
  if (opts.version || command === "version") {
    console.log(`shipyard ${VERSION}`);
    return 0;
  }
  if (command === "manual") {
    // No node is needed to read the manual.
    const manual = manualText();
    if (opts.json) console.log(JSON.stringify({ app: "shipyard", version: VERSION, manual }, null, 2));
    else process.stdout.write(manual);
    return 0;
  }
  const known = ["board", "list", "show", "history", "log", "add", "edit", "set", "drop", "restore", "serve"];
  if (!known.includes(command)) fail("usage", `Unknown command "${command}".`, "Run `shipyard --help`.");

  const yard = yardOf(opts);
  const now = new Date().toISOString();
  const date = now.slice(0, 10);
  const db = await open();

  switch (command) {
    case "board": {
      const board = buildBoard(yard, await readYard(db, yard), { areas: checkAreas(opts.area), date });
      emit(opts, board, () => boardText(board, opts.dropped === true));
      return 0;
    }
    case "list": {
      const areas = new Set(checkAreas(opts.area));
      const status = opts.status !== undefined ? checkStatus(opts.status) : null;
      const staleDays = checkStaleDays(opts["stale-days"]);
      const missing = checkMissing(opts.missing);
      const projects = (await readYard(db, yard)).filter(
        (p) =>
          (opts.dropped === true || !isDropped(p)) &&
          (staleDays === null || isStale(p, staleDays, date)) &&
          (missing.length === 0 || isMissing(p, missing)) &&
          (status === null || p.status === status) &&
          (areas.size === 0 || p.areas.some((area) => areas.has(area))),
      );
      emit(opts, projects, () =>
        projects.length
          ? projects
              .map((p) => `${p.slug}  ${STATUS_LABEL[p.status]}${isDropped(p) ? " (dropped)" : ""}  ${p.name}`)
              .join("\n")
          : `No matching projects in yard "${yard}".`,
      );
      return 0;
    }
    case "show": {
      const slug = checkSlug(rest[0]);
      const { stored, history } = await readProject(db, yard, slug);
      const { project } = requireProject(stored, slug, yard);
      emit(opts, { ...project, history }, () => projectText(project, history, date));
      return 0;
    }
    case "history": {
      const slug = checkSlug(rest[0]);
      const { stored, history } = await readProject(db, yard, slug);
      requireProject(stored, slug, yard);
      emit(opts, history, () => historyText(history));
      return 0;
    }
    case "log": {
      const since = checkSince(opts.since);
      const entries = await readYardLog(db, yard, since);
      emit(opts, entries, () =>
        entries.length ? logText(entries) : `No history${since ? ` since ${since}` : ""} in yard "${yard}".`,
      );
      return 0;
    }
    case "add": {
      const slug = checkSlug(rest[0]);
      const status = opts.status !== undefined ? checkStatus(opts.status) : "brainstorm";
      const project: Project = {
        yard,
        slug,
        name: checkText("name", opts.name, LIMITS.name, true),
        areas: checkAreas(opts.area),
        status,
        status_since: now,
        north_star: checkText("north-star", opts["north-star"], LIMITS.northStar, false),
        owner: checkText("owner", opts.owner, LIMITS.owner, false),
        public_text: checkText("public-text", opts["public-text"], LIMITS.publicText, false),
        links: checkLinks(opts.link),
        dropped_at: "",
        dropped_reason: "",
        created_at: now,
        updated_at: now,
      };
      const reason = checkText("reason", opts.reason, LIMITS.reason, false) || "added";
      await createProject(db, project, { kind: "created", previous_status: "", by: actorOf(opts), reason });
      emit(opts, project, () => `added ${slug} (${STATUS_LABEL[status]})`);
      return 0;
    }
    case "edit": {
      const slug = checkSlug(rest[0]);
      const { project, revision } = requireProject((await readProject(db, yard, slug)).stored, slug, yard);
      const next: Project = {
        ...project,
        name: opts.name !== undefined ? checkText("name", opts.name, LIMITS.name, true) : project.name,
        areas: opts.area !== undefined ? checkAreas(opts.area) : project.areas,
        owner: opts.owner !== undefined ? checkText("owner", opts.owner, LIMITS.owner, false) : project.owner,
        north_star:
          opts["north-star"] !== undefined ? checkText("north-star", opts["north-star"], LIMITS.northStar, false) : project.north_star,
        public_text:
          opts["public-text"] !== undefined ? checkText("public-text", opts["public-text"], LIMITS.publicText, false) : project.public_text,
        links: opts.link !== undefined ? checkLinks(opts.link) : project.links,
        updated_at: now,
      };
      if (opts.status !== undefined) fail("usage", "`edit` does not change the status.", `Use \`shipyard set ${slug} <status> --reason <text>\`.`);
      await replaceProject(db, next, revision);
      emit(opts, next, () => `updated ${slug}`);
      return 0;
    }
    case "set": {
      const slug = checkSlug(rest[0]);
      const status = checkStatus(rest[1]);
      const reason = checkText("reason", opts.reason, LIMITS.reason, true);
      const by = actorOf(opts);
      const { project, revision } = requireProject((await readProject(db, yard, slug)).stored, slug, yard);
      if (project.status === status) fail("no_change", `Project "${slug}" is already ${STATUS_LABEL[status]}.`);
      const next: Project = { ...project, status, status_since: now, updated_at: now };
      await replaceProject(db, next, revision, { kind: "status", previous_status: project.status, by, reason });
      emit(opts, next, () => `${slug}: ${STATUS_LABEL[project.status]} -> ${STATUS_LABEL[status]}`);
      return 0;
    }
    case "drop":
    case "restore": {
      const slug = checkSlug(rest[0]);
      const reason = checkText("reason", opts.reason, LIMITS.reason, true);
      const by = actorOf(opts);
      const { project, revision } = requireProject((await readProject(db, yard, slug)).stored, slug, yard);
      const dropping = command === "drop";
      if (dropping === isDropped(project)) {
        fail("no_change", dropping ? `Project "${slug}" is already dropped.` : `Project "${slug}" is not dropped.`);
      }
      const next: Project = {
        ...project,
        dropped_at: dropping ? now : "",
        dropped_reason: dropping ? reason : "",
        updated_at: now,
      };
      await replaceProject(db, next, revision, {
        kind: dropping ? "dropped" : "restored",
        previous_status: project.status,
        by,
        reason,
      });
      emit(opts, next, () => (dropping ? `dropped ${slug}` : `restored ${slug} (${STATUS_LABEL[project.status]})`));
      return 0;
    }
    case "serve": {
      const port = opts.port !== undefined ? Number(opts.port) : DEFAULT_PORT;
      if (!Number.isInteger(port) || port < 1 || port > 65535) fail("usage", "--port is a whole number from 1 to 65535.");
      let view: ReturnType<typeof serve>;
      try {
        view = serve(db, yard, port);
      } catch (error) {
        return fail("port_in_use", `Could not listen on 127.0.0.1:${port}: ${error instanceof Error ? error.message : String(error)}`, "Pass another --port.");
      }
      console.log(`Shipyard board for yard "${yard}": ${view.url}`);
      await new Promise<void>((resolve) => {
        for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => resolve());
      });
      view.stop();
      return 0;
    }
  }
  return 2;
}

/** An error as a stable code, a message, a hint ("" when there is none) and the exit status. */
function describe(error: unknown): { code: string; message: string; hint: string; exit: number } {
  if (error instanceof ShipyardError) {
    return { code: error.code, message: error.message, hint: error.hint ?? "", exit: error.code === "usage" ? 2 : 1 };
  }
  const message = error instanceof Error ? error.message : String(error);
  const code = error instanceof Error ? (error as { code?: unknown }).code : undefined;
  if (typeof code === "string" && code.startsWith("ERR_PARSE_ARGS")) return { code: "usage", message, hint: "", exit: 2 };
  return { code: typeof code === "string" && code ? code : "internal", message, hint: "", exit: 1 };
}

const argv = process.argv.slice(2);

run(argv).then(
  (code) => process.exit(code),
  (error: unknown) => {
    const { code, message, hint, exit } = describe(error);
    // Read from argv, not from the parsed options: the parse may be what failed.
    if (argv.includes("--json")) {
      console.error(JSON.stringify({ error: { code, message, hint } }));
    } else {
      console.error(`shipyard: ${message}`);
      if (hint) console.error(`hint: ${hint}`);
    }
    process.exit(exit);
  },
);
