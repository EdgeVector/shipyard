/**
 * The local web view: a read-only board, a page per project and the manual, served on
 * 127.0.0.1. Each request reads the yard again, so the page is always current.
 */
import { buildBoard, daysSince, type Board } from "./board.ts";
import { manualText } from "./manual.ts";
import { STATUS_LABEL, ShipyardError, checkAreas, checkSlug, isDropped, type HistoryEntry, type Project } from "./model.ts";
import { VERSION, readProject, readYard, type Db } from "./store.ts";

const esc = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

const STYLE = `
:root{color-scheme:light dark;--bg:#f7f6f3;--card:#fff;--line:#dddbd3;--text:#1f1e1c;--muted:#6b6a65;--accent:#1d5fa7}
@media (prefers-color-scheme:dark){:root{--bg:#161615;--card:#201f1e;--line:#35342f;--text:#ecebe6;--muted:#9a9891;--accent:#85b7eb}}
*{box-sizing:border-box}
body{margin:0;padding:24px;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,-apple-system,sans-serif}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
h1{font-size:20px;font-weight:600;margin:0}
.sub{color:var(--muted);margin:4px 0 20px}
.board{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;align-items:start}
@media (max-width:1000px){.board{grid-template-columns:repeat(2,minmax(0,1fr))}}
.col h2{font-size:13px;font-weight:600;margin:0 0 8px;color:var(--muted)}
.card{display:block;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:8px;color:var(--text)}
.card:hover{border-color:var(--accent);text-decoration:none}
.name{font-weight:600}
.meta{color:var(--muted);font-size:12px;margin-top:2px}
.tag{display:inline-block;border:1px solid var(--line);border-radius:10px;padding:0 7px;font-size:11px;margin:4px 4px 0 0;color:var(--muted)}
.empty{color:var(--muted);font-size:12px;border:1px dashed var(--line);border-radius:8px;padding:10px 12px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:16px 20px;max-width:860px}
dl{display:grid;grid-template-columns:140px 1fr;gap:6px 16px;margin:12px 0}
dt{color:var(--muted)}dd{margin:0}
table{border-collapse:collapse;width:100%;margin-top:8px}
td,th{text-align:left;padding:6px 10px 6px 0;border-top:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:500;border-top:0}
.dropped{color:#b3402a}
.manual{white-space:pre-wrap;font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;margin:0}
`;

function page(title: string, body: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

function card(project: Project, date: string): string {
  const tags = project.areas.map((area) => `<span class="tag">${esc(area)}</span>`).join("");
  return `<a class="card" href="/p/${esc(project.slug)}"><div class="name">${esc(project.name)}</div><div class="meta">${esc(project.owner || "no owner")} · ${daysSince(project.status_since, date)}d in status</div>${tags}</a>`;
}

function boardPage(board: Board, showDropped: boolean): Response {
  const live = board.columns.reduce((sum, column) => sum + column.projects.length, 0);
  const columns = board.columns
    .map((column) => {
      const cards = column.projects.map((p) => card(p, board.date)).join("") || `<div class="empty">none</div>`;
      return `<section class="col"><h2>${esc(column.label)} (${column.projects.length})</h2>${cards}</section>`;
    })
    .join("");
  const scope = board.areas.length ? ` · areas ${esc(board.areas.join(", "))} · <a href="/">all areas</a>` : "";
  const droppedLink = board.dropped_count
    ? showDropped
      ? ` · <a href="/">hide dropped</a>`
      : ` · <a href="/?dropped=1">${board.dropped_count} dropped</a>`
    : "";
  const dropped =
    showDropped && board.dropped.length
      ? `<h2 class="sub">Dropped</h2><div class="panel"><table><tr><th>Project</th><th>Was</th><th>Dropped</th><th>Reason</th></tr>${board.dropped
          .map(
            (p) =>
              `<tr><td><a href="/p/${esc(p.slug)}">${esc(p.name)}</a></td><td>${esc(STATUS_LABEL[p.status])}</td><td>${esc(p.dropped_at.slice(0, 10))}</td><td>${esc(p.dropped_reason)}</td></tr>`,
          )
          .join("")}</table></div>`
      : "";
  return page(
    `Shipyard · ${board.yard}`,
    `<h1>Shipyard · ${esc(board.yard)}</h1><p class="sub">${esc(board.date)} · ${live} on the board${scope}${droppedLink} · <a href="/manual">manual</a></p><div class="board">${columns}</div>${dropped}`,
  );
}

function projectPage(project: Project, history: HistoryEntry[], date: string): Response {
  const rows = history
    .map((entry) => {
      const what =
        entry.kind === "status" && entry.previous_status
          ? `${STATUS_LABEL[entry.previous_status]} → ${STATUS_LABEL[entry.status]}`
          : entry.kind === "created"
            ? `Created as ${STATUS_LABEL[entry.status]}`
            : `${entry.kind === "dropped" ? "Dropped" : "Restored"} (${STATUS_LABEL[entry.status]})`;
      return `<tr><td>${esc(entry.at.slice(0, 16).replace("T", " "))}</td><td>${esc(what)}</td><td>${esc(entry.by)}</td><td>${esc(entry.reason)}</td></tr>`;
    })
    .join("");
  const links = project.links
    .map((link) => (/^https?:\/\//.test(link) ? `<a href="${esc(link)}" rel="noreferrer">${esc(link)}</a>` : esc(link)))
    .join("<br>");
  const dropped = isDropped(project)
    ? `<p class="dropped">Dropped ${esc(project.dropped_at.slice(0, 10))}: ${esc(project.dropped_reason)}</p>`
    : "";
  return page(
    `${project.name} · Shipyard`,
    `<p class="sub"><a href="/">← ${esc(project.yard)} board</a></p><div class="panel"><h1>${esc(project.name)}</h1><p class="sub">${esc(project.slug)}</p>${dropped}<dl>` +
      `<dt>Status</dt><dd>${esc(STATUS_LABEL[project.status])}, ${daysSince(project.status_since, date)} days (since ${esc(project.status_since.slice(0, 10))})</dd>` +
      `<dt>Owner</dt><dd>${esc(project.owner || "-")}</dd>` +
      `<dt>Areas</dt><dd>${esc(project.areas.join(", ") || "-")}</dd>` +
      `<dt>North Star</dt><dd>${esc(project.north_star || "-")}</dd>` +
      `<dt>Public text</dt><dd>${esc(project.public_text || "-")}</dd>` +
      `<dt>Links</dt><dd>${links || "-"}</dd></dl>` +
      `<h2 class="sub">History</h2><table><tr><th>When (UTC)</th><th>What</th><th>Who</th><th>Why</th></tr>${rows}</table></div>`,
  );
}

function notFound(message: string): Response {
  return new Response(`${message}\n`, { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

function isOwnHost(host: string | null, port: number | undefined): boolean {
  return ["127.0.0.1", "localhost"].some((name) => {
    const value = host?.toLowerCase();
    // A browser leaves out the default HTTP port.
    return value === `${name}:${port}` || (port === 80 && value === name);
  });
}

export function serve(db: Db, yard: string, port: number): { url: string; stop: () => void } {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    async fetch(request, server) {
      // A page on another name that resolves to 127.0.0.1 (DNS rebinding) sends
      // its own name here. Answer only the two names of this server.
      if (!isOwnHost(request.headers.get("host"), server.port)) return new Response("wrong host\n", { status: 403 });
      if (request.method !== "GET" && request.method !== "HEAD") return new Response("read only\n", { status: 405 });
      const url = new URL(request.url);
      const date = new Date().toISOString().slice(0, 10);
      try {
        if (url.pathname === "/") {
          const areas = checkAreas(url.searchParams.getAll("area"));
          return boardPage(buildBoard(yard, await readYard(db, yard), { areas, date }), url.searchParams.get("dropped") === "1");
        }
        if (url.pathname === "/api/board") {
          const areas = checkAreas(url.searchParams.getAll("area"));
          return Response.json(buildBoard(yard, await readYard(db, yard), { areas, date }), { headers: { "cache-control": "no-store" } });
        }
        if (url.pathname.startsWith("/p/")) {
          const slug = checkSlug(decodeURIComponent(url.pathname.slice(3)));
          const { stored, history } = await readProject(db, yard, slug);
          if (!stored) return notFound(`No project "${slug}" in yard "${yard}".`);
          return projectPage(stored.project, history, date);
        }
        if (url.pathname === "/manual") {
          return page(
            "Manual · Shipyard",
            `<p class="sub"><a href="/">← ${esc(yard)} board</a> · <a href="/manual.md">plain text</a></p><div class="panel"><pre class="manual">${esc(manualText())}</pre></div>`,
          );
        }
        if (url.pathname === "/manual.md") {
          return new Response(manualText(), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store" } });
        }
        if (url.pathname === "/health") return Response.json({ ok: true, app: "shipyard", version: VERSION });
        return notFound("Not found.");
      } catch (error) {
        const status = error instanceof ShipyardError && error.code.startsWith("bad_") ? 400 : 502;
        return new Response(`${error instanceof Error ? error.message : String(error)}\n`, {
          status,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
    },
  });
  return { url: `http://127.0.0.1:${server.port}/`, stop: () => server.stop(true) };
}
