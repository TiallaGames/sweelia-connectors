# Sweelia

Find the logs, screenshots, build output and temp files that AI coding agents leave behind.

Ask Claude:

- `What is filling up my disk?`
- `We are done with this task. Which leftover files should I review?`
- `Which build artifacts here are safe to remove, and which should I keep?`

Claude lists the leftovers in your project and old agent files in the temp folder, with sizes, and explains what is worth keeping. The list is read-only. Nothing is removed unless you choose items and confirm.

## What is inside

One skill, `cleanup`. There are no hooks, scripts or servers. Claude uses its own file tools, so your normal permission settings apply. It works in local Claude Code sessions. The temp folder patterns are written for Windows, and the project checks work on macOS and Linux too.

## Data

The plugin collects and sends nothing. Claude sees the file names, sizes and dates it lists, as with any task in your project. See the [privacy page](https://github.com/TiallaGames/sweelia-connectors/blob/main/PRIVACY.md).

## Sweelia for Windows

This plugin is complete without it. TIALLA also makes [Sweelia](https://tialla.org/sweelia?utm_source=claude-directory), a separate Windows app with a review window for each session and a quarantine you can restore from. Manual review is free. Automatic cleanup is a paid feature.

## Support

[Open an issue](https://github.com/TiallaGames/sweelia-connectors/issues) or write to hello@tialla.org.
