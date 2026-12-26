<div align="center">

# PromptDock

**A prompt workbench that talks both ways with Doubao** — use your Doubao session as the model (no API key), and expose PromptDock's 30 tools to Doubao or any MCP client.

[![Release](https://img.shields.io/github/v/release/ANIMfefvv/prompt-dock?style=flat-square&label=release&color=0071e3)](https://github.com/ANIMfefvv/prompt-dock/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/ANIMfefvv/prompt-dock/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/ANIMfefvv/prompt-dock/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only-lightgrey?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-1d1d1f?style=flat-square)](#platform)
[![Electron](https://img.shields.io/badge/Electron-45-2b2e33?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)

[**Download v0.3.0**](https://github.com/ANIMfefvv/prompt-dock/releases/latest) · [Website (中文 / EN)](https://animfefvv.github.io/prompt-dock/) · [MCP in 3 steps](#mcp-in-3-steps) · [Roadmap](#roadmap) · [中文](./README.md)

<img src="./docs/screenshot-workbench.png" alt="PromptDock v0.3.0 workbench: history on the left, prompt input in the middle, Doubao's optimized result on the right" width="920" />

<sub>Real v0.3.0 UI · light-first, follows the system into dark mode · “write a primary-school essay about spring” returned in 9.6s</sub>

</div>

---

## What is this

PromptDock is a local desktop prompt workbench built around **two-way interoperability with Doubao**:

| Direction | Meaning | Status |
|---|---|---|
| Doubao → your model | Use your Doubao session as the model backend — no API key, no switching apps — to run optimize → iterate → history | ✅ v0.2.0 |
| You → Doubao's tools | A built-in local MCP server (30 tools) that Doubao / Cursor / Claude Code and any MCP client can call for optimize / templates / favorites / history / contexts / evaluation | ✅ v0.3.0 |

- Current version: **v0.3.0 · P2 Bidirectional MCP** (v0.1.0 scaffold → v0.2.0 core loop → v0.3.0 MCP + new UI)
- License: AGPL-3.0-only ｜ Platform: Windows 10/11 x64 ｜ All data stays local (`%APPDATA%\promptdock`)

## What's new in v0.3.0

- **Bidirectional MCP**: a local Streamable HTTP server at `http://127.0.0.1:18765/mcp` with **30 tools**, 2 resources (templates / favorites) and 20 built-in prompts. It binds to `127.0.0.1` only and checks `Authorization: Bearer <token>` on every request; toggle it, change the port, copy the client config, read the call log and roll back write operations from **Settings → MCP**.
- **A brand-new interface** in Apple's design language: borderless title bar, segmented controls, iOS-style switches and grouped cards; light-first with automatic dark mode; the workbench, history and settings were rebuilt and an MCP panel was added.
- **Two download formats**: `PromptDock-Setup-0.3.0-win-x64.exe` (installer wizard) and `PromptDock-0.3.0-win-x64.zip` (portable).
- **Automated release notes**: each Release body is generated from CHANGELOG (bilingual Highlights / Changes / Fixes + Commits + Full Changelog), titled `PromptDock: v0.3.0`.
- **Bilingual website**: [animfefvv.github.io/prompt-dock](https://animfefvv.github.io/prompt-dock/).

### Gallery

| Settings | MCP panel |
|---|---|
| <img src="./docs/screenshot-settings.png" alt="Settings: model backend, Doubao web driver, MCP service" width="440" /> | <img src="./docs/screenshot-mcp.png" alt="MCP panel: toggle, endpoint, port, token, client config" width="440" /> |
| Grouped-card settings; driver self-check lists the selector each control matched | Endpoint / port / token / one-click copyable client config |

<img src="./docs/screenshot-mcp-audit.png" alt="Lower part of the MCP panel: call log with one-click rollback" width="920" />

<sub>Call log: every MCP tool call is recorded; write operations (favorites / templates / contexts / settings) carry snapshots and can be rolled back</sub>

## Features

| | Feature | Notes |
|---|---|---|
| 🔌 | **Doubao connection** | Click the “豆包未连接” pill at the top right; the Doubao web page opens embedded at the bottom (`WebContentsView` + persistent `persist:doubao` partition). Log in once and stay logged in; guest mode also works (with limits) |
| ✍️ | **Optimize** | Paste a prompt → pick “用户提示词 / 系统提示词” → “开始优化” (or `Ctrl / ⌘ + Enter`) → streamed result → copy with one click |
| 🔁 | **Iterate** | Add a one-line revision request to a result → get the next version; history keeps the version chain via `parent_id` |
| 🗂 | **History** | Every optimize / iterate run is stored in local SQLite (`%APPDATA%\promptdock\promptdock.sqlite`); open or delete any row |
| 🧩 | **MCP service** | 30 tools (see below), plus MCP Resources and Prompts; token / port / toggle live in Settings |
| 🛡 | **Audit & rollback** | Snapshots of MCP writes go to `mcp_audit`; click “回滚” in the call log to undo |
| 🧱 | **Data layer** | Favorites (category / tags / version), templates (20 original built-ins, protected from edits/deletes), contexts (default project + switching) — exposed through MCP today, with UI arriving in v0.4.0 |
| ⚙️ | **Settings & self-check** | Login state, driver self-check (input / send / reply / stop / new chat / login button), external selector table `selectors.json` (edit and hot-reload), defaults, data folder |
| ⏹ | **Cancellable** | “取消生成” clicks Doubao's stop button; whatever was generated stays in history |

> [!WARNING]
> Current limits: verified on Windows only; the installer is unsigned (SmartScreen shows “Unknown publisher” — choose “More info → Run anyway”); `generate_image` / `generate_video` are v0.5.0 placeholders (they return a clear message); long logged-in sessions are untested; Doubao page redesigns may require updating the selector table.

Security baseline: `contextIsolation` / `sandbox` / no Node / window-open and cross-origin navigation blocked / CSP in the renderer; the embedded Doubao page gets no preload and no Electron privileges. The MCP server binds to `127.0.0.1` only, validates the `Host` header and a Bearer token (constant-time compare) and rejects non-local origins.

## MCP in 3 steps

1. Open **Settings → MCP**, confirm the status reads “运行中 · 127.0.0.1:18765”.
2. Click **复制配置（含令牌）** and paste the JSON into your MCP client's config (or fill the URL and `Authorization` header by hand):

```json
{
  "mcpServers": {
    "promptdock": {
      "type": "http",
      "url": "http://127.0.0.1:18765/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

3. Call tools from the client, for example:
   - `optimize_prompt` `{ "text": "write a short essay about spring for primary school" }` → returns the optimized prompt and a `historyId`
   - `optimize_prompt` `{ "template": "builtin:writing-polish", "variables": { "文体": "朋友圈", "目标读者": "客户", "语气": "轻松", "篇幅": "120", "原文": "……" } }`
   - `list_templates` / `get_template` / `search_favorites` / `list_history` / `get_status`

**All 30 tools**

| Group | Tools |
|---|---|
| Optimize (8) | `optimize_prompt` `optimize_message` `iterate_prompt` `evaluate_prompt` `rewrite_from_evaluation` `compare_prompt` `extract_variables` `generate_variable_values` |
| Templates (4) | `list_templates` `get_template` `save_template` `delete_template` |
| Favorites (5) | `search_favorites` `get_favorite` `add_favorite` `update_favorite` `delete_favorite` |
| History (2) | `list_history` `get_history` |
| Contexts (3) | `list_contexts` `create_context` `switch_context` |
| Image / video (4) | `optimize_image_prompt` `optimize_video_prompt` `generate_image` (placeholder) `generate_video` (placeholder) |
| System (4) | `get_status` `list_models` `set_setting` `export_data` |

## Download & install

Grab either asset of `v0.3.0` from [Releases](https://github.com/ANIMfefvv/prompt-dock/releases/latest):

| File | Format | How to use |
|---|---|---|
| `PromptDock-Setup-0.3.0-win-x64.exe` | Installer wizard (NSIS) | Double-click, pick an install folder, get desktop / Start-menu shortcuts; uninstall from “Apps & features” |
| `PromptDock-0.3.0-win-x64.zip` | Portable | Unzip anywhere and run `PromptDock.exe` (data still lives in `%APPDATA%\promptdock`) |

> If SmartScreen appears on first launch: “More info → Run anyway”.

### Quick start (3 steps)

1. Launch PromptDock and click the “豆包未连接” pill → the Doubao page opens at the bottom → log in once (or stay in guest mode).
2. Back in the workbench, paste your prompt → click “开始优化” (`Ctrl / ⌘ + Enter`) → watch the streamed result on the right.
3. Not happy? Type a revision in “继续迭代”. Want Doubao to call your prompt library? Go to **Settings → MCP → 复制配置（含令牌）**.

## Platform

- **Windows**: tested (Windows 10/11 x64; installer + portable zip).
- **macOS**: title bar already adapted for inset traffic lights; not built yet (planned for P6).

## Project layout

<details>
<summary>Expand: v0.3.0 layout</summary>

```
v0.3.0/
├─ LICENSE / README.md / README.en.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md
├─ .github/workflows/         ci.yml, release.yml (tag → artifacts + Release), pages.yml (website)
├─ scripts/release-notes.mjs  Release body generator (CHANGELOG → bilingual sections + Commits + Full Changelog)
├─ site/                      Bilingual landing site (GitHub Pages, 中文 / EN switch)
├─ docs/                      Real UI screenshots used by the READMEs
├─ apps/desktop/              Electron app (Electron 45 + Vue 3 + TypeScript + Vite)
│  ├─ electron-builder.yml    NSIS installer (PromptDock-Setup-*) + portable zip (PromptDock-*)
│  └─ src/
│     ├─ main/
│     │  ├─ index.ts           Main process: borderless window, IPC, MCP lifecycle, single instance, data dir
│     │  ├─ db.ts              SQLite: history / settings / favorites / templates / contexts / mcp_audit
│     │  ├─ optimize-service.ts  Optimize / iterate jobs + streaming events + persistence + await API for MCP
│     │  ├─ mcp/
│     │  │  ├─ server.ts       McpService: 127.0.0.1 + Bearer + Host check + audit / rollback
│     │  │  └─ tools.ts        30 tools + Resources + Prompts
│     │  ├─ doubao/            Doubao web driver (WebContentsView + DOM scripts + selector table)
│     │  └─ providers/doubao-web.ts
│     ├─ preload/index.ts      contextBridge allow-listed API (incl. mcp:*)
│     └─ renderer/src/         Vue 3: App / Workbench / HistoryList / SettingsView / McpPanel + style.css (Apple-style tokens)
└─ packages/core/              Core: types / provider interface / templates / variables / extended prompt builders
```

</details>

## Development

Requirements: Node ≥ 22.12, pnpm 12 (`corepack enable` picks it up)

```bash
pnpm install        # install dependencies (.npmrc already points to npmmirror and Electron mirrors)
pnpm dev            # start Electron in dev mode
pnpm typecheck      # type check (main + renderer)
pnpm build          # build to apps/desktop/out
pnpm dist:win       # build Windows installer + portable zip into apps/desktop/release
pnpm release:notes  # dry-run the Release body locally (--tag v0.3.0)
```

> [!TIP]
> Behind a network that breaks certificate chains, set the mirrors first: `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`, `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`, `CSC_IDENTITY_AUTO_DISCOVERY=false`. GitHub Actions uses the official sources and needs none of these.

## Roadmap

One stage per version, one self-contained folder per version.

| Version | Stage | Content |
|---|---|---|
| v0.1.0 | P0 Scaffold | Project skeleton, packaging, CI, OSS files |
| v0.2.0 | P1 Core loop | Embedded Doubao web driver + basic optimize / iterate / history |
| **v0.3.0** | **P2 Bidirectional MCP** | **Local MCP server (30 tools) + Apple-style UI + installer & portable zip + website + automated release notes (current)** |
| v0.4.0 | P3 Full workbench | UI for templates / favorites / contexts / Pro multi-turn / variables / evaluation |
| v0.5.0 | P4 More capabilities | Image / video (`generate_image` / `generate_video` go live) + pluggable providers (Doubao web / Ark / OpenAI-compatible / Ollama) |
| v1.0.0 | P5 Migration & launch | One-click import from PromptOptimizer + i18n + public launch |
| v1.1.0 | P6 Dual client | Doubao desktop client UI automation (self-healing + calibration) + macOS |

## Releasing

- Push a `v*` tag → `Release` workflow: typecheck & build → `electron-builder` produces the installer `.exe` and portable `.zip` → `scripts/release-notes.mjs` builds the body from CHANGELOG → GitHub Release is created (title `PromptDock: vX.Y.Z`).
- Push to `main` → `CI` runs `pnpm typecheck` + `pnpm build`; changes under `site/` auto-deploy the website via `Pages`.
- To edit Release copy, edit only the three sections (Highlights / Changes / Fixes) for that version in `CHANGELOG.md` — one Chinese line then one English line per item.

## Disclaimer

PromptDock is a personal open-source project and is not affiliated with ByteDance or Doubao. Automating your Doubao session relies on your own login; use it for personal learning only, follow Doubao's terms, and accept the account risk yourself.

## License

[AGPL-3.0-only](./LICENSE)