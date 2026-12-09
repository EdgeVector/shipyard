---
name: shipyard-maintain-project
description: "Create a Shipyard project, edit its metadata, or record a reasoned project status change with readback."
---

# Maintain project

1. Resolve the yard and slug with the board or `shipyard show "$slug" --yard "$yard" --json`. Preserve the project identity and existing area and link lists.
2. Use `shipyard add "$slug" --yard "$yard" --by "$actor" --name "$name" --north-star "$outcome" --json` for a new project. Use `shipyard edit "$slug"` with the intended metadata flags for an existing project. Area and link flags replace the whole corresponding list.
3. To record a status change, use `shipyard set "$slug" "$status" --yard "$yard" --by "$actor" --reason "$observed_reason" --json`. Valid statuses are `brainstorm`, `spike`, `building`, `alpha`, `beta`, and `public`. Use `drop` or `restore` with a reason for the separate dropped marker.
4. Read the same project again and check the new status or metadata. For a status move, confirm the dated history entry has the actor and reason. Shipyard records the project status. Publication and work execution happen through their own tools.
