/**
 * The project register: what a project is, what a history entry is, and the
 * checks on values that a caller supplies.
 *
 * Shipyard only tracks status. It does not decide who may change a status and
 * it checks no evidence. Every change records who made it, when, and why.
 */

/** The statuses, in board order. Any move between them is allowed. */
export const STATUSES = ["brainstorm", "spike", "building", "alpha", "beta", "public"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  brainstorm: "Brainstorm",
  spike: "Spike",
  building: "Building",
  alpha: "Alpha",
  beta: "Beta",
  public: "Public",
};

export const HISTORY_KINDS = ["created", "status", "dropped", "restored"] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number];

export type Project = {
  yard: string;
  slug: string;
  name: string;
  areas: string[];
  status: Status;
  /** When the project entered its current status. */
  status_since: string;
  north_star: string;
  owner: string;
  public_text: string;
  links: string[];
  /** Empty while the project is on the board. Dropped is a marker, not a status. */
  dropped_at: string;
  dropped_reason: string;
  created_at: string;
  updated_at: string;
};

export type HistoryEntry = {
  id: string;
  kind: HistoryKind;
  status: Status;
  previous_status: Status | "";
  by: string;
  reason: string;
  at: string;
};

/** A history entry in the yard log, which also says which project it is about. */
export type LogEntry = HistoryEntry & { slug: string };

export class ShipyardError extends Error {
  readonly code: string;
  readonly hint?: string;

  constructor(code: string, message: string, hint?: string) {
    super(message);
    this.name = "ShipyardError";
    this.code = code;
    this.hint = hint;
  }
}

export function fail(code: string, message: string, hint?: string): never {
  throw new ShipyardError(code, message, hint);
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const AREA = /^[a-z0-9][a-z0-9-]{0,39}$/;
const YARD = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const CONTROL = /[\u0000-\u0008\u000b-\u001f]/;

export const LIMITS = { name: 200, owner: 100, actor: 100, reason: 1000, northStar: 1000, publicText: 4000, link: 500, links: 20, areas: 20 };

export function isDropped(project: Project): boolean {
  return project.dropped_at !== "";
}

export function checkYard(value: string): string {
  if (!YARD.test(value)) fail("bad_yard", "A yard name is 1-64 letters, digits, dots, dashes or underscores.");
  return value;
}

export function checkSlug(value: string | undefined): string {
  if (!value || !SLUG.test(value)) {
    fail("bad_slug", "A project slug is 1-80 lowercase letters, digits or dashes, starting with a letter or digit.");
  }
  return value;
}

export function checkStatus(value: string | undefined): Status {
  const status = (value ?? "").trim().toLowerCase();
  if (!(STATUSES as readonly string[]).includes(status)) {
    fail("bad_status", `A status is one of: ${STATUSES.join(", ")}.`);
  }
  return status as Status;
}

/** Trimmed text within a length limit. `required` refuses an empty value. */
export function checkText(name: string, value: string | undefined, max: number, required: boolean): string {
  const text = (value ?? "").trim();
  if (required && !text) fail("missing", `--${name} is required.`);
  if (text.length > max) fail("too_long", `--${name} is longer than ${max} characters.`);
  if (CONTROL.test(text)) fail("bad_text", `--${name} contains a control character.`);
  return text;
}

/** The fields that `list --missing` can ask about. */
export const MISSING_FIELDS = ["north-star", "links"] as const;
export type MissingField = (typeof MISSING_FIELDS)[number];

export function checkMissing(values: string[] | undefined): MissingField[] {
  const fields = (values ?? []).map((v) => v.trim().toLowerCase());
  for (const field of fields) {
    if (!(MISSING_FIELDS as readonly string[]).includes(field)) fail("usage", `--missing takes one of: ${MISSING_FIELDS.join(", ")}.`);
  }
  return fields as MissingField[];
}

export function checkStaleDays(value: string | undefined): number | null {
  if (value === undefined) return null;
  if (!/^[1-9][0-9]{0,4}$/.test(value)) fail("usage", "--stale-days is a whole number from 1 to 99999.");
  return Number(value);
}

/** A UTC calendar date, or "" when none was given. */
export function checkSince(value: string | undefined): string {
  if (value === undefined) return "";
  const time = Date.parse(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(time) || !new Date(time).toISOString().startsWith(value)) {
    fail("usage", "--since is a date such as 2026-12-01 (UTC).");
  }
  return value;
}

/** Area labels: lowercase names, comma lists accepted, sorted and unique. */
export function checkAreas(values: string[] | undefined): string[] {
  const areas = [...new Set((values ?? []).flatMap((v) => v.split(",")).map((v) => v.trim().toLowerCase()).filter(Boolean))];
  for (const area of areas) {
    if (!AREA.test(area)) fail("bad_area", `"${area}" is not an area name (lowercase letters, digits, dashes).`);
  }
  if (areas.length > LIMITS.areas) fail("too_many", `A project has at most ${LIMITS.areas} areas.`);
  return areas.sort();
}

export function checkLinks(values: string[] | undefined): string[] {
  const links = [...new Set((values ?? []).map((v) => v.trim()).filter(Boolean))];
  if (links.length > LIMITS.links) fail("too_many", `A project has at most ${LIMITS.links} links.`);
  for (const link of links) {
    if (link.length > LIMITS.link || CONTROL.test(link) || /\s/.test(link)) {
      fail("bad_link", `"${link.slice(0, 60)}" is not a link: use a URL or an id with no spaces, at most ${LIMITS.link} characters.`);
    }
  }
  return links;
}
