<p align="center"><img src="https://raw.githubusercontent.com/TiallaGames/sweelia-connectors/main/assets/sweelia.gif" width="720" alt="Sweelia, a tiny desktop maid, cries over a pile of files left by AI agents, then sweeps them away"></p>

<h1 align="center">Sweelia</h1>
<p align="center"><b>AI writes the code. She cleans up.</b><br>
Your agents leave gigabytes of logs, build output and temp files on your Windows PC.<br>Ask what's there, clean it up, undo it if you change your mind.</p>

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

> What did my agents leave behind?

```text
Project: C:\work\shop-app
Build and test leftovers, normally recreated by the next build: 1.4 GB in 5 items
     1.1 GB  target
   212.0 MB  test-results
Check before removing, may contain deliverables: 96.4 MB in 2 items
Old agent files in the Windows temp folder, untouched for a day: 3.2 GB in 41 items
```

> Clean it up.

Your agent asks first, then sets the leftovers aside. Run a build. All good? *“Free the space.”* Not good? *“Undo.”*

> My disk is full and it isn't this project.

```text
Developer caches and agent data on this PC: 78.1 GB
   50.2 GB  Codex data  (keep: chat history and settings)
    3.0 GB  NuGet packages  (dotnet nuget locals global-packages --clear)
    1.7 GB  Playwright browsers  (npx playwright uninstall --all, ...)
```

No app, no account, nothing to configure.

## What it will not touch

- Anything committed to Git, whatever it is called
- Final builds, screenshots, 3D models, installed packages and Unity's `Library`. You see their size and decide yourself
- Other repositories and agent worktrees inside your project
- Anything changed in the last 30 minutes

Cleaning renames files into `.sweelia-held` on the same drive, so undo is exact and never overwrites newer files. Space is freed only when you say so.

## Want it done for you?

The plugin cleans one project when you ask. **Sweelia Desktop** keeps watch over all of them, and she is adorable.

| | This plugin | Desktop, free | Desktop Pro |
| --- | --- | --- | --- |
| Find leftovers in a project | ✓ | ✓ | ✓ |
| Clean when you ask | build leftovers, old agent temp files | the listed files you pick | ✓ |
| Undo | the whole cleanup | single files, for seven days | ✓ |
| See what each agent session left | | ✓ | ✓ |
| System junk, space map, large files, duplicates | | ✓ | ✓ |
| A 3D maid on your desktop | | LATIA | all seven maids |
| Automatic cleanup and rules across projects | | | ✓ |

Tell your agent **“Install Sweelia Desktop”**. It asks you first, then downloads the app from tialla.org, checks its release signature and sets it up. You can also [download it yourself](https://tialla.org/sweelia?utm_source=github). Manual review is free and needs no account. A 14-day Pro trial starts in the app with a TIALLA account and no card. [See plans](https://tialla.org/sweelia?utm_source=github#pricing).

<img src="https://raw.githubusercontent.com/TiallaGames/sweelia-connectors/main/assets/review.jpg" width="720" alt="Sweelia lists the files of each agent session with sizes and choices to keep, postpone or quarantine">

## Tools

| Tool | What it does |
| --- | --- |
| `sweelia_preview` | Lists leftovers with sizes. Read-only. |
| `sweelia_clean` | Sets build leftovers and old agent temp files aside after you say yes. |
| `sweelia_undo` | Puts them back. |
| `sweelia_empty` | Deletes what was set aside, after you say yes. |
| `sweelia_caches` | Sizes up npm, pip, Playwright, NuGet and other caches. Read-only. |
| `sweelia_install` | Installs Sweelia Desktop after you say yes. |
| `sweelia_review` | Opens the review window. You decide there. |
| `sweelia_scratch` | Creates a folder for disposable test output. |
| `sweelia_status` | Shows whether the app is installed. |

If your client cannot show a question itself, the tool gives your agent a one-time code to use after you agree.

## Good to know

**The installer is self-signed.** Windows does not know the publisher. The plugin checks TIALLA's release signature and SHA-256 before it starts the installer. If you download it by hand, compare the SHA-256 on the website.

**Hooks.** The coding plugins tell the app when a session starts, uses a tool or ends. Codex asks you to trust the hooks first. Until the app is installed they only do one thing: after a session, if more than 200 MB of leftovers has piled up, you may see one line about it. That happens at most three times. Set `SWEELIA_NO_TIPS=1` to turn it off.

**Privacy.** The scan reads names, sizes and dates, never contents, and stays on your PC. Your agent sees the result. Only installing the app contacts tialla.org, which learns which plugin asked. See [PRIVACY.md](https://github.com/TiallaGames/sweelia-connectors/blob/main/PRIVACY.md).

**Already use Sweelia Desktop?** It connects agents by itself, so you do not need this plugin as well. Keep one per agent.

**Not working?** WSL and remote shells cannot reach the Windows app. If the tools are missing, check that `node --version` works, then start a new session. [Report an issue](https://github.com/TiallaGames/sweelia-connectors/issues) without personal paths, or write to hello@tialla.org.

## Development

Edit `bridge.mjs`, `build.mjs` or this file, then run `node build.mjs` and `node test.mjs`. `node test.mjs --install` also installs the public build into a throwaway profile.

The connectors are open source under the [MIT License](https://github.com/TiallaGames/sweelia-connectors/blob/main/LICENSE). Sweelia Desktop is a separate, closed-source product. The Sweelia name, icon, character and images are not covered by the MIT License.
