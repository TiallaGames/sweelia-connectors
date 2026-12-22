# Sweelia

Review the files your coding agents leave behind. Sweelia connects Claude Code and Codex to [Sweelia Desktop for Windows](https://tialla.org/sweelia). Give a build a temporary folder, see which outputs need attention, then decide what to keep in the desktop review window.

## Install on Windows x64

Use a local session with Node.js 20 or newer on PATH. Choose one plugin source per host. If Desktop already added its local plugin, disable that copy before enabling a marketplace copy. Keep other integrations enabled as needed.

**Claude Code** — enter this in an interactive session.

```text
/plugin install sweelia --marketplace TiallaGames/sweelia-connectors
```

**Codex** — run in your terminal.

```text
codex plugin marketplace add TiallaGames/sweelia-connectors
codex plugin add sweelia@tialla
```

**Claude Desktop and other MCPB clients** — download [sweelia.mcpb](https://github.com/TiallaGames/sweelia-connectors/releases/latest/download/sweelia.mcpb) and import the extension. This package provides three local tools. Lifecycle hooks require the coding plugin.

## First run

1. Ask “Is Sweelia Desktop installed?” The connector checks the current Windows user's standard installation directory. A version confirms detection only.
2. If absent, [get the full Windows app from TIALLA](https://tialla.org/sweelia). Check the published SHA-256 before running the self-signed installer. Skip connectors already installed from this repository. Open Desktop and sign in. The desktop app requires an online TIALLA account. Existing entitlements and cleanup rules apply.
3. Review the plugin and approve the hooks you want. Reload the plugin or start a new session. Check that only one Sweelia plugin is enabled per host.
4. Ask “Create a disposable folder for my test output.” Keep source files, credentials and deliverables elsewhere. Then ask “Open Sweelia review without deleting anything.” Check the selection and retention settings in Desktop before acting.

## Privacy and control

The connector runs locally. It reports installation status, requests disposable folders and opens review. It provides no direct delete or shell tool. The host sees tool results, including the scratch path. Hooks pass event type, session and agent identifiers, workspace, selected tool paths, background and goal state to the local app. They omit prompt bodies, command text, file contents and tool responses. Goal commands are reduced to start/stop state. Desktop may scan configured folders and apply previously authorized cleanup policies. Review these settings first.

The connector has no analytics or independent network service. Desktop handles TIALLA sign-in, licensing and updates separately. Removing the plugin stops its hooks, but does not uninstall Desktop or disable separately configured background tasks. Disable automatic cleanup in Desktop if desired.

## Troubleshooting

If the tools are missing, verify that the host can run Node and that you are using a local Windows session. If the desktop window does not open, launch Sweelia from Windows, check sign-in and retry. Remote shells and WSL cannot connect to this Windows install through this plugin.

[Report an issue](https://github.com/TiallaGames/sweelia-connectors/issues) with your host and version. Remove personal paths and account information. Never post tokens or conversations.

## Development

Edit `bridge.mjs` and `build.mjs`, then run `node build.mjs`. Validate the Claude directory package with `claude plugin validate plugins/claude --profile directory`. Pack the extension with `mcpb pack bundle sweelia.mcpb`. Desktop and its licensing service are distributed separately.

Copyright TIALLA. Permission is granted to install and run these connectors with Sweelia.

