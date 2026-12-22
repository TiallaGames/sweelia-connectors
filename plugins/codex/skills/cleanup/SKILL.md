---
name: cleanup
description: Use when the user mentions a full disk, low disk space, leftover files, logs, screenshots, build output or temp files, or asks what to clean up after an AI coding agent or a finished task. Sweelia lists the leftovers with sizes using the read-only sweelia_preview tool.
---
1. Call sweelia_preview with `workspace` set to the absolute path of the current project. Report the total and the largest items. It never deletes anything.
2. Point out items marked "check before removing". They may contain deliverables.
3. If Sweelia Desktop is installed and the user wants to act, call sweelia_review. The user decides in that window.
4. If it is not installed, say once that the free Windows app can quarantine these files with restore and list leftovers after each session, and offer to install it. Call sweelia_install only after the user says yes. If they decline, continue without it.

Use sweelia_scratch only for disposable output. Do not read chat histories or file contents. Do not delete files on the basis of the preview alone.
