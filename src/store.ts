/**
 * Reads and writes. Every read names a key or one hash:
 *
 * - a whole yard is one range read under the yard hash;
 * - one project and its history are two reads in one request;
 * - a change writes the project record and its history entry in one request,
 *   so both commit or neither does.
 */
import {
  APP_API_READS_PER_REQUEST,
  AppApiError,
  NodeVersionError,
  connect,
  type LastDbClient,
  type Range,
  type ReadItem,
  type Record as DbRecord,
  type WriteItem,
} from "@lastdb/app-sdk";

import manifest from "../lastdb-app.json" with { type: "json" };
import {
  HISTORY_KINDS,
  STATUSES,
  ShipyardError,
  fail,
  type HistoryEntry,
  type HistoryKind,
  type LogEntry,
  type Project,
  type Status,
} from "./model.ts";

export const APP_ID: string = manifest.app_id;
export const VERSION: string = manifest.version;
const PROJECT = `${APP_ID}/Project`;
const HISTORY = `${APP_ID}/HistoryEntry`;

const PAGE_LIMIT = 1000;
const MAX_PAGES = 100;

/** Stored field names. */
const P = {
  yard: "shipyard_yard_name",
  slug: "shipyard_project_slug",
  name: "shipyard_project_name",
  areas: "shipyard_project_area_names",
  status: "shipyard_project_status",
  statusSince: "shipyard_project_status_since_at",
  northStar: "shipyard_project_north_star_text",
  owner: "shipyard_project_owner_name",
  publicText: "shipyard_project_public_text",
  links: "shipyard_project_link_texts",
  droppedAt: "shipyard_project_dropped_at",
  droppedReason: "shipyard_project_dropped_reason_text",
  createdAt: "shipyard_project_created_at",
  updatedAt: "shipyard_project_updated_at",
} as const;

const H = {
  projectKey: "shipyard_history_project_key",
  id: "shipyard_history_entry_id",
  kind: "shipyard_history_kind",
  status: "shipyard_history_status",
  previousStatus: "shipyard_history_previous_status",
  actor: "shipyard_history_actor_name",
  reason: "shipyard_history_reason_text",
  at: "shipyard_history_at",
} as const;

export type Db = LastDbClient;

/** A project with the revision it was read at, for a conditional replace. */
export type Stored = { project: Project; revision: string };

export async function open(): Promise<Db> {
  let db: Db;
  try {
    db = connect({ appId: APP_ID });
  } catch (error) {
    throw new ShipyardError(
      "node_unreachable",
      `Could not reach the LastDB node: ${error instanceof Error ? error.message : String(error)}`,
      "Check `lastdb status`. Install the app with `lastdb app install shipyard`.",
    );
  }
  // One app API version, no range: refuse a node that serves another one
  // before any read or write is sent to it.
  try {
    await db.checkVersion();
  } catch (error) {
    if (error instanceof NodeVersionError) {
      throw new ShipyardError(
        "node_version",
        `This LastDB node (${error.build}) serves app API ${error.reported}. Shipyard ${VERSION} needs app API ${error.expected}.`,
        "Run `lastdb app upgrade shipyard` to get the Shipyard release for this LastDB, or update LastDB.",
      );
    }
    throw error;
  }
  return db;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
const asStatus = (value: unknown): Status | "" =>
  (STATUSES as readonly unknown[]).includes(value) ? (value as Status) : "";

function toProject(row: DbRecord): Project {
  const f = row.record;
  return {
    yard: text(f[P.yard]) || (row.key.hash ?? ""),
    slug: text(f[P.slug]) || (row.key.range ?? ""),
    name: text(f[P.name]),
    areas: texts(f[P.areas]),
    status: asStatus(f[P.status]) || "brainstorm",
    status_since: text(f[P.statusSince]),
    north_star: text(f[P.northStar]),
    owner: text(f[P.owner]),
    public_text: text(f[P.publicText]),
    links: texts(f[P.links]),
    dropped_at: text(f[P.droppedAt]),
    dropped_reason: text(f[P.droppedReason]),
    created_at: text(f[P.createdAt]),
    updated_at: text(f[P.updatedAt]),
  };
}

function projectFields(project: Project): Record<string, string | string[]> {
  return {
    [P.yard]: project.yard,
    [P.slug]: project.slug,
    [P.name]: project.name,
    [P.areas]: project.areas,
    [P.status]: project.status,
    [P.statusSince]: project.status_since,
    [P.northStar]: project.north_star,
    [P.owner]: project.owner,
    [P.publicText]: project.public_text,
    [P.links]: project.links,
    [P.droppedAt]: project.dropped_at,
    [P.droppedReason]: project.dropped_reason,
    [P.createdAt]: project.created_at,
    [P.updatedAt]: project.updated_at,
  };
}

function toEntry(row: DbRecord): HistoryEntry {
  const f = row.record;
  const kind = text(f[H.kind]);
  return {
    id: text(f[H.id]) || (row.key.range ?? ""),
    kind: (HISTORY_KINDS as readonly string[]).includes(kind) ? (kind as HistoryKind) : "status",
    status: asStatus(f[H.status]) || "brainstorm",
    previous_status: asStatus(f[H.previousStatus]),
    by: text(f[H.actor]),
    reason: text(f[H.reason]),
    at: text(f[H.at]),
  };
}

const historyHash = (yard: string, slug: string): string => `${yard}/${slug}`;

/** An id that sorts by time: the entry time, then a random suffix. */
function entryId(at: string): string {
  return `${at}-${crypto.randomUUID().slice(0, 8)}`;
}

function readFailure(error: { code: string; message: string }): never {
  if (error.code === "schema_absent") {
    fail("not_installed", "This LastDB node does not hold the Shipyard schemas.", "Install the app with `lastdb app install shipyard`.");
  }
  fail(error.code, `LastDB refused the read: ${error.message}`);
}

/** One page of a range under one hash. */
function rangeRead(schema: string, range: Range, cursor?: string): ReadItem {
  return { kind: "range", schema, range, limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) };
}

/** Every record under one hash, following the cursor to the end. */
async function readHash(db: Db, schema: string, hash: string): Promise<DbRecord[]> {
  return readRange(db, schema, { kind: "all", hash });
}

/** Every record of one range, from `cursor` on. */
async function readRange(db: Db, schema: string, range: Range, cursor?: string): Promise<DbRecord[]> {
  const rows: DbRecord[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const read = rangeRead(schema, range, cursor);
    const {
      results: [result],
    } = await db.read({ reads: [read] });
    if (result === undefined) fail("bad_reply", "LastDB returned no result for the read.");
    if ("error" in result) readFailure(result.error);
    if (!("records" in result)) fail("bad_reply", "LastDB returned keys where records were requested.");
    rows.push(...result.records);
    if (!result.next_cursor) return rows;
    cursor = result.next_cursor;
  }
  return fail("too_large", `The read under "${range.hash}" did not finish in ${MAX_PAGES} pages.`);
}

/** Every project of a yard, dropped ones included, ordered by slug. */
export async function readYard(db: Db, yard: string): Promise<Project[]> {
  return (await readHash(db, PROJECT, yard)).map(toProject);
}

/**
 * The history of every project of a yard, dropped ones included, oldest first.
 * One read lists the yard; the histories are then range reads sent together, up
 * to the read limit of one request. `since` is a date and limits each range.
 */
export async function readYardLog(db: Db, yard: string, since: string): Promise<LogEntry[]> {
  const slugs = (await readYard(db, yard)).map((project) => project.slug);
  const entries: LogEntry[] = [];
  for (let start = 0; start < slugs.length; start += APP_API_READS_PER_REQUEST) {
    const batch = slugs.slice(start, start + APP_API_READS_PER_REQUEST);
    // An entry id starts with its time, so a date bounds the range directly.
    const ranges: Range[] = batch.map((slug) => {
      const hash = historyHash(yard, slug);
      return since ? { kind: "bounds", hash, start: since, end: "9999" } : { kind: "all", hash };
    });
    const { results } = await db.read({ reads: ranges.map((range) => rangeRead(HISTORY, range)) });
    for (const [i, slug] of batch.entries()) {
      const result = results[i];
      const range = ranges[i];
      if (result === undefined || range === undefined) fail("bad_reply", "LastDB returned no result for the read.");
      if ("error" in result) readFailure(result.error);
      if (!("records" in result)) fail("bad_reply", "LastDB returned keys where records were requested.");
      const rows = result.next_cursor
        ? [...result.records, ...(await readRange(db, HISTORY, range, result.next_cursor))]
        : result.records;
      for (const row of rows) entries.push({ slug, ...toEntry(row) });
    }
  }
  return entries.sort((a, b) => a.id.localeCompare(b.id));
}

/** One project and the first page of its history, in one request. */
export async function readProject(
  db: Db,
  yard: string,
  slug: string,
): Promise<{ stored: Stored | null; history: HistoryEntry[] }> {
  const hash = historyHash(yard, slug);
  const {
    results: [project, history],
  } = await db.read({
    reads: [
      { kind: "key", schema: PROJECT, key: { hash: yard, range: slug } },
      { kind: "range", schema: HISTORY, range: { kind: "all", hash }, limit: PAGE_LIMIT },
    ],
  });
  if (project === undefined || history === undefined) fail("bad_reply", "LastDB returned no result for the read.");
  if ("error" in project) readFailure(project.error);
  if ("error" in history) readFailure(history.error);
  if (!("records" in project) || !("records" in history)) fail("bad_reply", "LastDB returned keys where records were requested.");
  const row = project.records[0];
  // A long history continues past the first page.
  const rows = history.next_cursor ? await readHash(db, HISTORY, hash) : history.records;
  return {
    stored: row ? { project: toProject(row), revision: row.revision } : null,
    history: rows.map(toEntry).sort((a, b) => a.id.localeCompare(b.id)),
  };
}

export type Change = {
  kind: HistoryKind;
  previous_status: Status | "";
  by: string;
  reason: string;
};

function historyCreate(project: Project, change: Change, at: string): WriteItem {
  const id = entryId(at);
  return {
    schema: HISTORY,
    op: "create",
    key: { hash: historyHash(project.yard, project.slug), range: id },
    record: {
      [H.projectKey]: historyHash(project.yard, project.slug),
      [H.id]: id,
      [H.kind]: change.kind,
      [H.status]: project.status,
      [H.previousStatus]: change.previous_status,
      [H.actor]: change.by,
      [H.reason]: change.reason,
      [H.at]: at,
    },
  };
}

async function commit(db: Db, mutations: WriteItem[], slug: string): Promise<void> {
  let answer;
  try {
    answer = await db.write({ mutations });
  } catch (error) {
    if (error instanceof AppApiError) {
      const reason = error.error.reason;
      if (reason === "exists") fail("exists", `Project "${slug}" already exists.`, "Use `shipyard edit` or `shipyard set` to change it.");
      if (reason === "revision" || reason === "absent" || error.code === "conflict" || error.code === "cas_conflict") {
        fail("conflict", `Project "${slug}" changed at the same time. Read it again and retry.`);
      }
      fail(error.code, `LastDB refused the write: ${error.message}`);
    }
    throw error;
  }
  if (answer.status !== "applied") {
    fail("not_applied", `The write waits for approval on this database (status ${answer.status}). Shipyard expects its own database.`);
  }
}

/** Add a project and its first history entry. Refused when the slug exists. */
export async function createProject(db: Db, project: Project, change: Change): Promise<void> {
  await commit(
    db,
    [
      { schema: PROJECT, op: "create", key: { hash: project.yard, range: project.slug }, record: projectFields(project) },
      historyCreate(project, change, project.created_at),
    ],
    project.slug,
  );
}

/** Replace a project at the revision it was read at. With `change`, also add a history entry. */
export async function replaceProject(db: Db, next: Project, revision: string, change?: Change): Promise<void> {
  const mutations: WriteItem[] = [
    { schema: PROJECT, op: "replace", key: { hash: next.yard, range: next.slug }, revision, record: projectFields(next) },
  ];
  if (change) mutations.push(historyCreate(next, change, next.updated_at));
  await commit(db, mutations, next.slug);
}
