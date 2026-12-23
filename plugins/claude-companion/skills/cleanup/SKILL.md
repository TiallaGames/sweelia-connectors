---
name: cleanup
description: Use when the user mentions a full disk, low disk space, leftover files, logs, screenshots, build output or temp files, or asks what to clean up after an AI coding agent or a finished task. Lists the leftovers with sizes, read-only, and says what to keep.
---
# Find what coding agents left behind

List first. Delete nothing unless the user picks specific items after seeing the list.

## 1. Measure

Work in the current project folder with read-only file listings. Add up file sizes per folder. Do not open file contents or follow links. Never scan a whole drive or the whole user folder.

| Group | Look for |
| --- | --- |
| Leftovers, normally recreated by the next build or test | Compiler intermediates, web framework caches, language bytecode caches, test caches, coverage output, test result and test report folders, and loose log, temp, crash dump, object and debug symbol files |
| Check first, may contain deliverables | Final build output and release folders, and images named like screenshots |
| Third-party library folders | The folders where the project keeps libraries it did not write. Often the largest, and slow to restore |
| Old agent files in the temp folder | Items directly in the temp folder whose names start with the name of a coding agent or a browser test tool, unchanged for more than a day |

Files changed in the last day may belong to a session that is still running. Leave them out of the temp group.

## 2. Report

Give the total for each group and the largest items with their sizes. If a listing was cut short, say that the real total may be higher.

Files tracked by version control are part of the project and are not leftovers.

## 3. Advise

- Keep source, signed or shipped releases, anything needed to reproduce a bug, accounts, keys, databases and model files.
- Say how long a rebuild may take before suggesting build caches, and that the project will not run without its library folders until they are restored.
- If the user asks you to remove items, repeat the exact paths, say whether they can be recovered, and wait for a yes. Prefer the Recycle Bin.

If the user asks about the Sweelia app, say it is a separate Windows app from TIALLA, described in this plugin's README. This skill does not need it.
