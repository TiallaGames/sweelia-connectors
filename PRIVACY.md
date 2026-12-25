# Privacy

This page covers the Sweelia connectors in this repository. Sweelia Desktop and TIALLA accounts are covered by the [TIALLA terms and privacy policy](https://tialla.org/platform?panel=legal).

**Claude directory edition.** The plugin in `plugins/claude-directory` contains only instructions. It has no hooks, scripts or servers, and it sends nothing to TIALLA. Claude reads file names, sizes and dates with its own tools. The sections below apply to the full connectors.

**On your PC.** `sweelia_preview` reads file names, sizes and dates in your project and looks for old agent files in the Windows temp folder. It does not open files. It asks Git which files are committed. `sweelia_caches` measures known cache and agent data folders in your user profile the same way. `sweelia_clean` moves files into a `.sweelia-held` folder in the project or temp folder, with a list of their original places. `sweelia_undo` and `sweelia_empty` remove that folder. The result goes to the AI agent you asked, so that agent's provider may process it under its own terms.

**Hooks.** With Sweelia Desktop installed, hooks pass the event type, session and agent identifiers, project folder, selected tool paths, and background and goal state to the app on your PC. They leave out prompts, commands, file contents and tool responses. Without the app, the hook after a session only measures leftovers. It keeps a small counter in `.sweelia-connector.json` in your user folder so the tip shows at most three times.

**Network.** The connector contacts tialla.org only when you install Sweelia Desktop. It requests the release details and the installer, and adds the name of the plugin that asked (`claude`, `codex` or `mcpb`). Like any web server, tialla.org sees your IP address. No file names, paths, prompts or identifiers are sent.

**Questions or deletion requests:** hello@tialla.org
