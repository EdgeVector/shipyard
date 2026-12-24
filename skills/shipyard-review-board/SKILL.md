---
name: shipyard-review-board
description: "Review a Shipyard board: walk the stale and incomplete projects and propose the set and edit calls that would make it current."
---

# Review the board

This is upkeep. Propose changes; run a write only after the person who asked approves it, unless their request already tells you to make the changes.

1. Name the yard (`main` unless the user names another). Read the three lists with `--json`:
   - `shipyard list --yard "$yard" --stale-days 14 --json`: not changed for 14 days or more. Use the user's number if they give one.
   - `shipyard list --yard "$yard" --missing north-star --missing links --json`: an empty North Star or no links.
   - `shipyard log --yard "$yard" --since "$date" --json`: what did change, so you do not ask about it again.
2. Walk each listed project once. `shipyard show "$slug" --yard "$yard" --json` gives its history. Check the facts where the project says they are: its links, the repository, the brain records. Age alone does not show that a status is wrong.
3. For each project, propose one of:
   - `shipyard set "$slug" "$status" --yard "$yard" --reason "$observed_reason"` when the evidence shows another status;
   - `shipyard edit "$slug" --yard "$yard" --name ... --north-star ... --link ...` for an empty, wrong or renamed field. `--link` and `--area` replace the whole list, so include what should stay;
   - `shipyard drop "$slug" --yard "$yard" --reason "$observed_reason"` when the work has stopped;
   - no change.
4. Report the proposals with the evidence for each, and list the projects you could not judge. Do not invent a North Star or a status: ask.
5. After approved writes, pass `--by <your name>` on each, and read the project again to confirm it.
