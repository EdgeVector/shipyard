# Shipyard compatibility contract

Shipyard remains experimental at `0.x`. Its CLI flags, JSON envelopes, and read-only web view are still settling prior to a reviewed `1.0` commitment. Promotion to `1.0.0` requires the review and data-preservation evidence described in the [common LastDB app versioning policy](https://github.com/EdgeVector/lastdb/blob/main/docs/app-versioning.md).

A `stable` registry channel is a distribution lane. It does not change the app's declared stability or compatibility promise.

## Supported public surface

- **CLI commands and options (`shipyard`)**:
  - Read commands: `board` (default), `list`, `show`, `history`, `manual`, `serve`.
  - Write commands: `add`, `edit`, `set`, `drop`, `restore`.
  - Global options: `--yard`, `--by`, `--json`, `-h`/`--help`, `--version`, documented in [MANUAL.md](MANUAL.md).
- **Machine-readable output and web endpoints**:
  - `--json` envelopes for `board`, `list`, `show`, `history`, and write commands, plus `/api/board` in `shipyard serve`.
- **Schemas and stored records**:
  - `shipyard/Project` (`HashRange`: hash = yard, range = project slug) and `shipyard/HistoryEntry` (`HashRange`: hash = `yard/slug`, range = entry id) schema identities, key layouts, and `read`/`write` manifest permissions.
  - Compatible upgrades preserve existing projects, statuses, dropped markers, and append-only history entries.

An incompatible public change increments the experimental minor version after compatibility review. Compatible fixes, documentation, and CI/release tooling increment the patch. Experimental status does not permit data loss.

## Version sources and release evidence

`lastdb-app.json` and `package.json` declare the app release version; `src/store.ts` reads `VERSION` directly from `lastdb-app.json` for `shipyard --version` and `--help`. `scripts/check-app-versioning.py` verifies source alignment in `scripts/ci.sh` (`ci-required.yml` job `check`), while `product-operations.yml` (`operations`) exercises the installed CLI on released LastDB `stable` and `nightly` `lastdb dev` nodes. Nightly gates merges. The stable lane is advisory until a compatible release ships.

## 0.4.0

This release requires LastDB app API 5. Nodes on earlier app APIs must use the previous compatible release.

## 0.5.0

This version requires LastDB App API 6 and pins SDK 7.9.0.
Keep the previous releases available to older nodes. Preserve existing
record keys, field types and data when qualifying an upgrade.

## 0.5.1

Edits preserve unrecognized record fields. Status and history still commit in
one revision-checked request on App API 6.
