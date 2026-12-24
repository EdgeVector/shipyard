/**
 * The board: the projects of a yard grouped by status, and the text form of
 * the board, a project and its history. The web view renders the same Board.
 */
import { STATUSES, STATUS_LABEL, isDropped, type HistoryEntry, type LogEntry, type MissingField, type Project, type Status } from "./model.ts";

export type Column = { status: Status; label: string; projects: Project[] };

export type Board = {
  yard: string;
  date: string;
  /** The area labels the board is limited to. Empty means every area. */
  areas: string[];
  columns: Column[];
  /** Dropped projects are off the board. They are listed only when asked for. */
  dropped: Project[];
  dropped_count: number;
};

export function buildBoard(yard: string, projects: Project[], opts: { areas: string[]; date: string }): Board {
  const wanted = new Set(opts.areas);
  const inScope = projects.filter((p) => wanted.size === 0 || p.areas.some((area) => wanted.has(area)));
  const live = inScope.filter((p) => !isDropped(p));
  const dropped = inScope.filter(isDropped);
  return {
    yard,
    date: opts.date,
    areas: [...wanted].sort(),
    columns: STATUSES.map((status) => ({
      status,
      label: STATUS_LABEL[status],
      projects: live.filter((p) => p.status === status).sort((a, b) => a.slug.localeCompare(b.slug)),
    })),
    dropped: dropped.sort((a, b) => a.slug.localeCompare(b.slug)),
    dropped_count: dropped.length,
  };
}

const day = (time: string): string => time.slice(0, 10);

/** Whole days from a time to a date, never negative. */
export function daysSince(time: string, date: string): number {
  const from = Date.parse(`${day(time)}T00:00:00Z`);
  const to = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.round((to - from) / 86_400_000));
}

/** True when the record has not changed for `days` whole days, or carries no readable time. */
export function isStale(project: Project, days: number, date: string): boolean {
  return Number.isNaN(Date.parse(project.updated_at)) || daysSince(project.updated_at, date) >= days;
}

/** True when any of the asked fields is empty. */
export function isMissing(project: Project, fields: MissingField[]): boolean {
  return fields.some((field) => (field === "links" ? project.links.length === 0 : project.north_star === ""));
}

function pad(rows: string[][]): string[] {
  const widths: number[] = [];
  for (const row of rows) row.forEach((cell, i) => (widths[i] = Math.max(widths[i] ?? 0, cell.length)));
  return rows.map((row) => row.map((cell, i) => (i === row.length - 1 ? cell : cell.padEnd(widths[i] ?? 0))).join("  ").trimEnd());
}

function projectRow(project: Project, date: string): string[] {
  return [
    project.slug,
    project.name,
    project.areas.join(", ") || "-",
    project.owner || "-",
    `since ${day(project.status_since)} (${daysSince(project.status_since, date)}d)`,
  ];
}

export function boardText(board: Board, showDropped: boolean): string {
  const live = board.columns.reduce((sum, column) => sum + column.projects.length, 0);
  const scope = board.areas.length ? ` · areas ${board.areas.join(", ")}` : "";
  const out = [`Shipyard · ${board.yard} · ${board.date}${scope} · ${live} on the board, ${board.dropped_count} dropped`];
  const rows = pad(board.columns.flatMap((column) => column.projects.map((p) => projectRow(p, board.date))));
  let next = 0;
  for (const column of board.columns) {
    out.push("", `${column.label} (${column.projects.length})`);
    for (const _ of column.projects) out.push(`  ${rows[next++]}`);
  }
  if (showDropped && board.dropped.length) {
    out.push("", `Dropped (${board.dropped.length})`);
    for (const row of pad(board.dropped.map((p) => [p.slug, p.name, `was ${STATUS_LABEL[p.status]}`, `dropped ${day(p.dropped_at)}: ${p.dropped_reason}`]))) {
      out.push(`  ${row}`);
    }
  }
  return out.join("\n");
}

function entryLine(entry: HistoryEntry): string[] {
  const move =
    entry.kind === "status" && entry.previous_status
      ? `${STATUS_LABEL[entry.previous_status]} -> ${STATUS_LABEL[entry.status]}`
      : entry.kind === "created"
        ? `created as ${STATUS_LABEL[entry.status]}`
        : `${entry.kind} (${STATUS_LABEL[entry.status]})`;
  return [entry.at.slice(0, 16).replace("T", " "), move, `by ${entry.by}`, entry.reason];
}

export function historyText(history: HistoryEntry[]): string {
  if (!history.length) return "  no history";
  return pad(history.map(entryLine)).map((line) => `  ${line}`).join("\n");
}

export function logText(entries: LogEntry[]): string {
  return pad(
    entries.map((entry) => {
      const [at = "", ...rest] = entryLine(entry);
      return [at, entry.slug, ...rest];
    }),
  ).join("\n");
}

export function projectText(project: Project, history: HistoryEntry[], date: string): string {
  const head = [
    project.slug,
    `${STATUS_LABEL[project.status]} since ${day(project.status_since)} (${daysSince(project.status_since, date)}d)`,
    `owner ${project.owner || "-"}`,
    `areas ${project.areas.join(", ") || "-"}`,
  ];
  const out = [head.join(" · "), `  ${project.name}`];
  if (isDropped(project)) out.push(`  DROPPED ${day(project.dropped_at)}: ${project.dropped_reason}`);
  if (project.north_star) out.push(`  North Star: ${project.north_star}`);
  if (project.public_text) out.push(`  Public text: ${project.public_text}`);
  for (const link of project.links) out.push(`  Link: ${link}`);
  out.push("History", historyText(history));
  return out.join("\n");
}
