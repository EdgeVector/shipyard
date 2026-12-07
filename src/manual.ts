/**
 * The manual: MANUAL.md at the root of the checkout. One text for the
 * `shipyard manual` command and the `/manual` page, so the two cannot differ.
 */
import { readFileSync } from "node:fs";

export function manualText(): string {
  return readFileSync(new URL("../MANUAL.md", import.meta.url), "utf8");
}
