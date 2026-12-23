<p align="center"><img src="https://raw.githubusercontent.com/TiallaGames/sweelia-connectors/main/assets/sweelia.gif" width="720" alt="Sweelia, a tiny desktop maid, cries over a pile of files left by AI agents, then sweeps them away"></p>

<h1 align="center">Sweelia</h1>
<p align="center"><b>AI writes the code. She cleans up.</b><br>
Find the logs, screenshots, build output and temp files that Claude Code and Codex leave on your Windows PC.</p>

## Install

**Claude Code**, in a session:

```text
/plugin install sweelia --marketplace TiallaGames/sweelia-connectors
```

**Codex**, in a terminal:

```text
codex plugin marketplace add TiallaGames/sweelia-connectors
codex plugin add sweelia@tialla
```

**Claude Desktop**: download [sweelia.mcpb](https://github.com/TiallaGames/sweelia-connectors/releases/latest/download/sweelia.mcpb) and open it.

You need Windows 10 or 11 (x64) and Node.js 18 or newer. Start a new session after installing.

## Ask

> What is filling up my disk?

You get a list with sizes straight away. No app or account needed, and nothing is changed:

```text
Project: C:\work\shop-app
Build and test leftovers, normally recreated by the next build: 1.4 GB in 5 items
     1.1 GB  target
   212.0 MB  test-results
Check before removing, may contain deliverables: 96.4 MB in 2 items
Old agent files in the Windows temp folder, untouched for a day: 3.2 GB in 41 items
Nothing was changed.
```

## Clean up with undo

Tell your agent **“Install Sweelia Desktop”**. It asks you first, then downloads the app from tialla.org, checks its release signature and sets it up. You can also [download it yourself](https://tialla.org/sweelia?utm_source=github).

<img src="https://raw.githubusercontent.com/TiallaGames/sweelia-connectors/main/assets/review.jpg" width="720" alt="Sweelia lists the files of each agent session with sizes and choices to keep, postpone or quarantine">

- **Every session, sorted.** See what each session left behind and why it can go.
- **Quarantine first.** Put anything back for seven days. Space is freed when the quarantine is emptied.
- **Your whole PC, too.** System junk, a space map, large files and duplicates.
- **She lives on your desktop.** A small 3D maid tells you when a session ends and files need a look.

| | Free | Pro |
| --- | --- | --- |
| Review, quarantine and restore by hand | ✓ | ✓ |
| Desktop companion | stands by and waves | all animations |
| Automatic cleanup and rules across projects | | ✓ |

Manual review is free and needs no account. A 14-day Pro trial starts in the app with a TIALLA account and no card. [See plans](https://tialla.org/sweelia?utm_source=github#pricing).

## A small companion in Claude Code

Without the desktop app, a small Sweelia stands above the prompt in the Claude desktop app and VS Code. She greets you when a session starts and, in the desktop app, when the pointer reaches her. At most once in a session she says that it left a lot behind. `/sweelia-pet` or her Hide button sends her away. Terminals show her words only.

## Tools

| Tool | What it does |
| --- | --- |
| `sweelia_preview` | Lists leftovers with sizes. Read-only. |
| `sweelia_install` | Installs Sweelia Desktop after you say yes. |
| `sweelia_review` | Opens the review window. You decide there. |
| `sweelia_scratch` | Creates a folder for disposable test output. |
| `sweelia_status` | Shows whether the app is installed. |

No tool here can delete your files.

## Good to know

**The installer is self-signed.** Windows does not know the publisher. The plugin checks TIALLA's release signature and SHA-256 before it starts the installer. If you download it by hand, compare the SHA-256 on the website.

**Hooks.** The coding plugins tell the app when a session starts, uses a tool or ends. Codex asks you to trust the hooks first. Until the app is installed they only do one thing: after a session, if more than 200 MB of leftovers has piled up, you may see one line about it. That happens at most three times. Set `SWEELIA_NO_TIPS=1` to turn it off.

**Privacy.** The scan reads names, sizes and dates and stays on your PC. Your agent sees the result. Only installing the app contacts tialla.org, which learns which plugin asked. See [PRIVACY.md](https://github.com/TiallaGames/sweelia-connectors/blob/main/PRIVACY.md).

**Already use Sweelia Desktop?** It connects agents by itself, so you do not need this plugin as well. Keep one per agent.

**Not working?** WSL and remote shells cannot reach the Windows app. If the tools are missing, check that `node --version` works, then start a new session. [Report an issue](https://github.com/TiallaGames/sweelia-connectors/issues) without personal paths, or write to hello@tialla.org.

## Development

Edit `bridge.mjs`, `build.mjs` or this file, then run `node build.mjs` and `node test.mjs`. `node test.mjs --install` also installs the public build into a throwaway profile.

The connector source is here to read and check. Sweelia Desktop is a separate, closed-source product. See [LICENSE](https://github.com/TiallaGames/sweelia-connectors/blob/main/LICENSE).
