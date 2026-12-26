<div align="center">

# PromptDock

**A prompt workbench that talks both ways with Doubao** — use your Doubao session as the model (no API key), and expose PromptDock as a local MCP server that Doubao can call.

[![Release](https://img.shields.io/github/v/release/ANIMfefvv/prompt-dock?style=flat-square&label=release&color=6f5bf0)](https://github.com/ANIMfefvv/prompt-dock/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/ANIMfefvv/prompt-dock/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/ANIMfefvv/prompt-dock/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only-blue?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20(planned)-lightgrey?style=flat-square)](#platform)
[![Electron](https://img.shields.io/badge/Electron-45-47848F?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)

[**Download for Windows**](https://github.com/ANIMfefvv/prompt-dock/releases/latest) · [Quick start](#quick-start) · [Roadmap](#roadmap) · [中文](./README.md)

<img src="./docs/screenshot-workbench.png" alt="PromptDock workbench: history and prompt input on the left, the streamed Doubao optimization result on the right" width="920" />

<sub>The real v0.2.0 UI: sending “帮我写一个关于春天的小学作文” to Doubao, streamed back in 9.6 s</sub>

</div>

---

## What is this

PromptDock is a local desktop prompt workbench built around **two-way integration with Doubao**:

| Direction | Meaning | Status |
|---|---|---|
| Doubao → your model | Use your Doubao session as the model backend — no API key, no switching clients | ✅ v0.2.0 |
| You → Doubao's tool | PromptDock serves a local MCP endpoint that Doubao calls via a connector (optimize / templates / favorites / history) | 🚧 v0.3.0 |

- Version: **v0.2.0 · P1 core loop** (v0.1.0 was the scaffold)
- License: AGPL-3.0-only
- Platform: Windows first (driver layer prepared for macOS)
- Repository: <https://github.com/ANIMfefvv/prompt-dock>

## What is in v0.2.0

The first release that actually does something: optimize → iterate → history, driven by your Doubao session with no API key.

| | Feature | Details |
|---|---|---|
| 🔌 | **Doubao connection** | Click the “豆包：未连接” chip on the top right; a Doubao web view docks at the bottom (`WebContentsView`, persistent partition `persist:doubao`). Log in once (QR / phone) and you stay logged in; guest mode also works (with limits) |
| ✍️ | **Optimize** | Paste a prompt on the left → choose “优化用户提示词 / 优化系统提示词” → “开始优化” → the result streams into the right pane → one-click copy |
| 🔁 | **Iterate** | Give one-line feedback on a result (e.g. “再短一点，加个例子”) → next version; versions are linked by `parent_id` in history |
| 🗂 | **History** | Every optimization / iteration is stored in local SQLite (`%APPDATA%\promptdock\promptdock.sqlite`); view or delete anytime |
| ⚙️ | **Settings** | Login state, driver self-check (reports which selector matched for input box / send button / reply area / stop button / new chat / login button), selectors file path, defaults, data directory |
| 🧩 | **External selector map** | `%APPDATA%\promptdock\selectors.json` — if Doubao changes its page, edit this file instead of reinstalling; defaults calibrated against doubao.com on 2026-12-26 |
| ⏹ | **Cancel** | “取消生成” clicks Doubao's own stop button; partial output is kept in history |
| 🎛 | **Options** | New chat per run / deep think / web search (the latter two tap Doubao's page toggles best-effort and fall back to the page default when not found) |

> [!NOTE]
> Measured on real doubao.com: “用一句话介绍杭州” returned in 13.2 s with streaming; iterating “再短一点，控制在 12 个字以内” took 5.5 s with `parent_id` intact; “帮我写一个关于春天的小学作文” took 9.6 s (the screenshot above).

> [!WARNING]
> Current limits: only verified on Windows; the installer is unsigned (SmartScreen: “More info → Run anyway”); long logged-in sessions are untested; selector updates may be needed when Doubao changes its web UI.

Security baseline (same as v0.1.0): `contextIsolation` / `sandbox` / no Node / new-window and cross-origin navigation blocked / renderer CSP. The embedded Doubao remote page has no preload and zero Electron privileges — the main process only injects a plain-DOM script to read and write it.

## Quick start

1. Download `PromptDock-0.2.0-win-x64.exe` from [Releases](https://github.com/ANIMfefvv/prompt-dock/releases/latest) and install (Windows 10/11 x64, ~116 MB).
2. Click “豆包：未连接” on the top right → the Doubao web page docks at the bottom → log in once (or continue as guest).
3. Go back to the workbench → paste your prompt on the left → click “开始优化” → read the result on the right; if unsatisfied, add a line of feedback under “继续迭代”.

## Platform

- **Windows**: verified (Windows 10/11 x64, NSIS installer).
- **macOS**: extension point reserved in the driver layer, not built yet (planned for P6).

## Development

Requirements: Node ≥ 22.12, pnpm 12 (`packageManager` is declared in the root `package.json`; run `corepack enable` to auto-match).

```bash
pnpm install      # .npmrc already points to npmmirror + Electron mirror
pnpm dev          # start Electron in dev mode
pnpm typecheck    # typecheck main + renderer
pnpm build        # build to apps/desktop/out
pnpm dist:win     # create the Windows NSIS installer in apps/desktop/release
```

> [!TIP]
> If packaging fails with `unable to verify the first certificate` (direct GitHub access blocked on some networks), set mirrors first:
>
> ```powershell
> $env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
> $env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
> $env:CSC_IDENTITY_AUTO_DISCOVERY="false"
> pnpm dist:win
> ```
>
> The GitHub Actions Release workflow uses official mirrors and needs no variables.

## Roadmap

One phase = one version = one folder (each version folder is a complete, self-contained project).

| Version | Phase | Scope |
|---|---|---|
| v0.1.0 | P0 scaffold | project skeleton, packaging, CI, OSS files |
| **v0.2.0** | **P1 core loop** | **embedded Doubao web driver + basic optimize / iterate / history (current)** |
| v0.3.0 | P2 two-way MCP | local HTTP MCP server (127.0.0.1 + Bearer) + Doubao connector |
| v0.4.0 | P3 full workbench | templates / Pro multi-turn / variables / evaluation / favorites / contexts |
| v0.5.0 | P4 more capabilities | image / video + pluggable providers (Doubao web / Ark / OpenAI-compatible / Ollama) |
| v1.0.0 | P5 migration & release | one-click PromptOptimizer import + i18n + public release |
| v1.1.0 | P6 dual drivers | Doubao desktop client UI automation (self-heal + calibration) + macOS |

## Release

- Pushing a `v*` tag triggers the Release workflow: typecheck & build → `electron-builder` Windows installer → GitHub Release with assets attached.
- CI runs `pnpm typecheck` and `pnpm build` on every push / PR.

## Disclaimer

PromptDock is an unofficial personal open-source project, not affiliated with ByteDance / Doubao. Automation of the Doubao web session relies on your own logged-in session and is intended for personal learning and use only. Follow Doubao's terms of service; you bear the risk to your account.

## License

[AGPL-3.0-only](./LICENSE)