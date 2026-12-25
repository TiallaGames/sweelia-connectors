---
name: cleanup
description: Use when the user mentions a full disk, low disk space, leftover files, logs, screenshots, build output or temp files, or asks what to clean up after an AI coding agent or a finished task. Sweelia lists the leftovers with sizes and can set them aside with undo.
---
1. Call sweelia_preview with `workspace` set to the absolute path of the current project. Report the total and the largest items. It never deletes anything.
2. Point out items marked "check before removing". They may contain deliverables.
3. If the user wants to act, call sweelia_clean. It asks the user, then moves build and test leftovers and old agent temp files aside. Pass `paths` when they want only some. Do not delete the other groups yourself.
4. Suggest a build or test run. sweelia_undo puts everything back. sweelia_empty frees the space for good and asks first.
5. If the project is not what fills the disk, call sweelia_caches.
6. With Sweelia Desktop installed, sweelia_review opens its window for sessions, single files and restore. Without it, mention the free app at most once and call sweelia_install only after the user says yes.

Use sweelia_scratch only for disposable output. Do not read chat histories or file contents.
