**The connectors are now open source under the MIT License.** Sweelia Desktop, the Sweelia name and the character art are separate and not included.

New in 1.2:

**Now it cleans, too.** Ask your agent to clean up and it sets build leftovers aside. Changed your mind? Ask it to undo. No desktop app or account needed.

- New `sweelia_clean`, `sweelia_undo` and `sweelia_empty`: move build and test leftovers and old agent temp files aside after you say yes, put them back exactly, or free the space.
- New `sweelia_caches`: see how much npm, pip, uv, Playwright, NuGet, Gradle, Claude Code and Codex keep on your PC, with the command that clears each cache.
- Committed files, other repositories and agent worktrees inside a project are no longer listed as leftovers.
- `.obj` and `.pdb` files outside build folders are now marked "check before removing", because they can be 3D models or release symbols. Unity's `Library` is one item instead of thousands.
- A huge package folder no longer uses up the scan time for everything else.

Extension: download `sweelia.mcpb` below. Claude Code and Codex: see the [README](https://github.com/TiallaGames/sweelia-connectors#install).
