---
name: shipyard-read-projects
description: "Find projects by yard, area, or status in Shipyard and read the history behind a project's current state."
---

# Read projects

Run `shipyard board --yard "$yard" --json` for the named register. Filter with `--area` when the user names an area. Run `shipyard show "$slug" --yard "$yard" --json` for one project with its history, or `shipyard history "$slug" --yard "$yard" --json` for the changes alone.

To answer what is public, use `shipyard list --yard "$yard" --status public --json`. Include dropped projects only when the user asks about them, using `--dropped`. Dropped is a marker and does not change the stored status.

Report the project's `yard/slug`, current status, and the observed reason and date of the relevant transition. Use the project's links to inspect the decision or evidence when needed.
