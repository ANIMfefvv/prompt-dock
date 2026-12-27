<div align="center">

# PromptDock

**A prompt workbench that talks both ways with Doubao** — use any of the 21 models in your Doubao account (on your own quota, no API key) or plug in any API provider, and expose PromptDock's 30 tools to Doubao or any MCP client.

[![Release](https://img.shields.io/github/v/release/ANIMfefvv/prompt-dock?style=flat-square&label=release&color=0071e3)](https://github.com/ANIMfefvv/prompt-dock/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/ANIMfefvv/prompt-dock/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/ANIMfefvv/prompt-dock/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only-lightgrey?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-1d1d1f?style=flat-square)](#platform)
[![Electron](https://img.shields.io/badge/Electron-45-2b2e33?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)

[**Download v0.3.2**](https://github.com/ANIMfefvv/prompt-dock/releases/latest) · [Website (中文 / EN)](https://animfefvv.github.io/prompt-dock/) · [MCP in 3 steps](#mcp-in-3-steps) · [Roadmap](#roadmap) · [中文](./README.md)

<img src="./docs/screenshot-workbench.png" alt="PromptDock v0.3.2 workbench: 8 quick entries on top, prompt input and model bar in the middle, result on the right, template library below" width="920" />

<sub>Real v0.3.2 UI · light-first, follows the system into dark mode · 8 quick entries + template library / favorites + the model bar under the prompt box</sub>

</div>

---

## What is this

PromptDock is a local desktop prompt workbench that works in three directions:

| Direction | Meaning | Status |
|---|---|---|
| Doubao account → your model | Pick any of the 21 models inside your Doubao account plus reasoning effort right from the model bar — on your own Doubao personal quota, no API key | ✅ v0.3.1 |
| Any API → your model | 24 built-in provider presets (12 China / 10 global / 2 local) plus a custom OpenAI-compatible endpoint: paste a key, fetch models, pick one | ✅ v0.3.1 |
| You → Doubao's tools | A built-in local MCP server (30 tools) that Doubao / Cursor / Claude Code and any MCP client can call for optimize / templates / favorites / history / contexts / evaluation | ✅ v0.3.0 |

- Current version: **v0.3.2 · P2.1 Model Center** (v0.1.0 scaffold → v0.2.0 core loop → v0.3.0 MCP + new UI → v0.3.1 model center + home quick entries → v0.3.2 auto-cleanup of Doubao conversations)
- License: AGPL-3.0-only ｜ Platform: Windows 10/11 x64 ｜ All data stays local (`%APPDATA%\promptdock`)

## What's new in v0.3.2

- **Auto-cleanup of Doubao conversations (new in v0.3.2)**: when a Doubao-account task ends (done, failed or cancelled), PromptDock calls the same endpoint as Doubao's “Delete conversation” to remove the conversation it just created on the Doubao side — **your Doubao chat list no longer piles up** — while PromptDock's own history stays. Only conversations created by the task are deleted; a reused conversation (with “每次新建对话” off) is never deleted; a failed delete never affects the result and is retried after the next task. Switch it off in **Settings → Doubao web driver → 用完自动删豆包会话**.
- **Real signed-in generation verified (v0.3.2)**: after QR sign-in the model list refreshes to 21 models; “Doubao 2.2 Turbo” (~20.6 s) and “DeepSeek V4.1 Flash + Low reasoning” (~42.2 s) both streamed real results, with the model capsule on the page matching the selection.
- **Model Center**: a new **model bar** under the prompt box opens a picker with the **21 models in your Doubao account** (Auto / Doubao 2.2 Turbo / DeepSeek V4.1 Flash / Doubao 2.1 Lite & Pro / Kimi K3.2 & K3.1 / Qwen 4 & 3.8 / GLM 5.4 & 5.3 / MiniMax M4 / MiMo V2.6 / Step 5, with multiplier and promo labels) and **reasoning effort** (Auto / Low / Medium / High) — all on your own Doubao account quota, no API key.
- **24 API providers, your pick**: grouped as All / China / Global / Local & custom — 12 in China (Ark, DeepSeek, Moonshot, Qwen, Zhipu, MiniMax, Qianfan, Spark, Hunyuan, StepFun, SiliconFlow, ModelScope), 10 global (OpenAI, Anthropic, Gemini, xAI, Mistral, Groq, OpenRouter, Together, Azure OpenAI, GitHub Models) and 2 local (Ollama, custom OpenAI-compatible endpoint). Paste a key → Save & fetch → test → use it from the model bar. Keys are encrypted by the OS (Windows DPAPI) and stay local; only the last 4 characters are shown.
- **A home screen that shows what it does**: **8 quick entries** on top (optimize prompt / system prompt / iterate / evaluate / compare two versions / extract variables / image prompt / video prompt), example prompts, a **template library (20 built-in) and Favorites panel**, a variable-fill dialog, and one-click Favorite / Save-as-template on results.
- **Projects (contexts)**: create and switch projects from the top of the sidebar; history is scoped per project and legacy records are migrated into the default project.
- **MCP and polish carried over**: the 30 tools and MCP panel keep everything from v0.3.0, and the new screens reuse the same Apple-style design tokens so light / dark adapt automatically.

### Gallery

| Model bar (models / reasoning effort) | Settings → Model Center (Doubao account + 24 API providers) |
|---|---|
| <img src="./docs/screenshot-model-bar.png" alt="Model bar picker: 21 Doubao account models with multiplier labels" width="440" /> | <img src="./docs/screenshot-settings.png" alt="Model Center in Settings: Doubao account card, reasoning effort, 21 model chips and API models" width="440" /> |
| Click the model bar: 21 Doubao account models + reasoning effort + your API models | Doubao account: login state, current model, reasoning effort, 21 model chips; API models below |

<img src="./docs/screenshot-model-center.png" alt="Model Center API providers: 12 China / 10 global / 2 local" width="920" />

<sub>API models: 24 provider presets (China / Global / Local & custom); open one, paste a key → save & fetch → test → pick it in the model bar</sub>

| MCP panel | MCP call log |
|---|---|
| <img src="./docs/screenshot-mcp.png" alt="MCP panel: toggle, endpoint, port, token, client config" width="440" /> | <img src="./docs/screenshot-mcp-audit.png" alt="MCP call log with one-click rollback" width="440" /> |
| Endpoint / port / token / one-click copyable client config | Call log: write operations carry snapshots and can be rolled back |

## Features

| | Feature | Notes |
|---|---|---|
| 🔌 | **Doubao connection** | Click the “豆包未连接” pill at the top right; the Doubao web page opens embedded at the bottom (`WebContentsView` + persistent `persist:doubao` partition). Log in once and stay logged in |
| 🎛 | **Model bar** | The “模型” bar under the prompt box switches between Doubao account models (21 + reasoning effort) and connected API models; the workbench and MCP tools share the same selection |
| 🧠 | **Doubao account models** | Pick a model straight from Doubao's Work-mode model menu — billed to your own Doubao personal quota; the default “自动（小额免费）” never touches the menu and behaves exactly like v0.3.0 |
| 🧹 | **Auto-cleanup of Doubao conversations** | When a Doubao-account task ends, the conversation it created on the Doubao side is deleted through Doubao's own “Delete conversation” endpoint, so the Doubao chat list stays clean; PromptDock's history is kept; can be switched off in Settings |
| 🔑 | **API providers** | 24 presets + a custom OpenAI-compatible endpoint (OpenAI-compatible / native Anthropic / native Gemini protocols); keys are OS-encrypted and only the last 4 characters are shown |
| ✍️ | **Optimize** | Paste a prompt → pick “用户提示词 / 系统提示词” → “开始优化” (or `Ctrl / ⌘ + Enter`) → streamed result → copy with one click |
| 🔁 | **Iterate** | Add a one-line revision request → get the next version; history keeps the version chain via `parent_id` |
| 🧪 | **Evaluate / compare / extract variables / image & video prompts** | One click from the 8 quick entries on top; evaluation results offer “rewrite a version from this evaluation” |
| 🗂 | **History & projects** | Every task lands in local SQLite (`%APPDATA%\promptdock\promptdock.sqlite`); history is scoped per project and can be opened or deleted |
| 🧩 | **Templates & favorites** | 20 original built-in templates (protected) + Favorites: click a card below the workbench to fill the input; fill `{{variables}}` in a dialog; Favorite / Save as template from results |
| 🔗 | **MCP service** | 30 tools (see below) plus MCP Resources and Prompts; token / port / toggle live in Settings |
| 🛡 | **Audit & rollback** | Snapshots of MCP writes go to `mcp_audit`; click “回滚” in the call log to undo |
| ⚙️ | **Settings & self-check** | Model Center, current model backend, Doubao web driver (self-check lists the selector each control matched), external selector table `selectors.json` (edit and hot-reload), MCP service, defaults, data folder |
| ⏹ | **Cancellable** | “取消生成” clicks Doubao's stop button; whatever was generated stays in history |

> [!IMPORTANT]
> **Picking a specific Doubao account model requires signing in first**: log in once inside the embedded Doubao window (QR code / phone). In guest mode, choosing a specific model gets reset by Doubao, and PromptDock now tells you to sign in within ~10 seconds instead of hanging. The default “自动（小额免费）” behaves the same as v0.3.0 once logged in.

> [!WARNING]
> Current limits: verified on Windows only; the installer is unsigned (SmartScreen shows “Unknown publisher” — choose “More info → Run anyway”); `generate_image` / `generate_video` are v0.5.0 placeholders (they return a clear message); **the API provider pipeline was verified against a local mock OpenAI-compatible server, not against real keys for each provider**; picking specific Doubao account models relies on the embedded page's Work-mode model menu structure, and the auto-cleanup relies on Doubao's delete-conversation endpoint, which Doubao redesigns may break (update `selectors.json` / that endpoint accordingly); long logged-in sessions are untested.

Security baseline: `contextIsolation` / `sandbox` / no Node in renderer / blocked new windows and cross-origin navigation / renderer CSP; the embedded Doubao page has no preload and no Electron privileges. The MCP server binds to `127.0.0.1` only and checks the `Host` header and a Bearer token (constant-time compare), rejecting non-local origins. API keys are encrypted with Electron `safeStorage` (DPAPI on Windows).

## MCP in 3 steps

1. Open **Settings → MCP** and make sure the status reads “运行中 · 127.0.0.1:18765”.
2. Click **复制配置（含令牌）** (copy config with token) and paste the JSON into your MCP client's config (or fill in the URL + `Authorization` header by hand):

```json
{
  "mcpServers": {
    "promptdock": {
      "type": "http",
      "url": "http://127.0.0.1:18765/mcp",
      "headers": { "Authorization": "Bearer <access token>" }
    }
  }
}
```

3. Call tools from your client, for example:
   - `optimize_prompt` `{ "text": "帮我写一个关于春天的小学作文" }` → returns the optimized prompt and a `historyId` (using the model selected in the model bar)
   - `optimize_prompt` `{ "template": "builtin:writing-polish", "variables": { "文体": "朋友圈", "目标读者": "客户", "语气": "轻松", "篇幅": "120", "原文": "……" } }`
   - `list_models` (lists Doubao account models plus connected API models) / `list_templates` / `search_favorites` / `list_history` / `get_status`

**30 tools**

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

Grab either file for `v0.3.2` from [Releases](https://github.com/ANIMfefvv/prompt-dock/releases/latest):

| File | Format | How to use |
|---|---|---|
| `PromptDock-Setup-0.3.2-win-x64.exe` | Installer wizard (NSIS) | Double-click to install; choose the folder; desktop / Start-menu shortcuts are created; uninstall from Apps & features |
| `PromptDock-0.3.2-win-x64.zip` | Portable zip | Unzip anywhere and run `PromptDock.exe` (data still lives in `%APPDATA%\promptdock`) |

> If SmartScreen shows up on first launch, choose “More info → Run anyway”.

### Quick start (4 steps)

1. Launch PromptDock, click “豆包未连接” at the top right → the Doubao web page appears at the bottom → sign in once with your Doubao account (QR code / phone).
2. Click the “模型” bar under the prompt box and pick a Doubao account model (e.g. 豆包 2.2 Turbo / DeepSeek V4.1 Flash) and reasoning effort — or go to **Settings → Model Center → API 模型**, paste a provider key and hit “保存并拉取”.
3. Back on the workbench: click any quick entry on top (or just paste a prompt) → “开始优化” (`Ctrl / ⌘ + Enter`) → watch the result stream in; write a one-line revision to keep iterating.
4. To let Doubao call your prompt library, go to **Settings → MCP → 复制配置（含令牌）**.

## Platform

- **Windows**: tested (Windows 10/11 x64, installer + portable zip).
- **macOS**: title bar already adapted for inset traffic lights; not built yet (P6).

## Project layout

<details>
<summary>Expand: v0.3.2 layout</summary>

```
v0.3.2/
├─ LICENSE / README.md / README.en.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md
├─ .github/workflows/         ci.yml (typecheck + build), release.yml (tag → installer + Release), pages.yml (website)
├─ scripts/release-notes.mjs  Release body generator (CHANGELOG → bilingual body + Commits + Full Changelog)
├─ site/                      Bilingual landing site (GitHub Pages, 中文 / EN switch)
├─ docs/                      Real UI screenshots used by the READMEs
├─ apps/desktop/              Electron app (Electron 45 + Vue 3 + TypeScript + Vite)
│  ├─ electron-builder.yml    NSIS installer (PromptDock-Setup-*) + portable zip (PromptDock-*)
│  └─ src/
│     ├─ main/
│     │  ├─ index.ts           Main process: frameless window, IPC (optimize / history / settings / models / providers / contexts / templates / favorites / mcp), MCP lifecycle
│     │  ├─ db.ts              SQLite: history / settings / favorites / templates / contexts / mcp_audit
│     │  ├─ optimize-service.ts  Tasks (optimize / iterate / evaluate / rewrite / compare / extract variables / image & video prompts) + stream events + persistence
│     │  ├─ providers/
│     │  │  ├─ catalog.ts      24 provider presets (12 China / 10 global / 2 local)
│     │  │  ├─ api-client.ts   OpenAI-compatible / native Anthropic / native Gemini clients (stream, fetch models, test)
│     │  │  ├─ router.ts       Unified model router: doubao:<model> or api:<provider>:<model>, encrypted key storage
│     │  │  └─ doubao-web.ts   Doubao web provider (default Auto / specific model / reasoning effort)
│     │  ├─ doubao/            Doubao web driver (WebContentsView + pure DOM scripts + CDP input + selector table)
│     │  ├─ mcp/
│     │  │  ├─ server.ts       McpService: 127.0.0.1 + Bearer + Host checks + audit / rollback
│     │  │  └─ tools.ts        30 tools + Resources + Prompts
│     ├─ preload/index.ts      contextBridge whitelist API (including models:* / providers:* / contexts:* / templates:* / favorites:*)
│     └─ renderer/src/         Vue 3: App / Workbench / ModelCenter / HistoryList / SettingsView / McpPanel + style.css
└─ packages/core/              Core library: types / provider interfaces / templates / variables / extended prompt builders / phase roadmap
```

</details>

## Development

Requirements: Node ≥ 22.12, pnpm 12 (`corepack enable` picks the right version)

```bash
pnpm install        # install deps (.npmrc already points at npmmirror and the Electron mirror)
pnpm dev            # start Electron in dev mode
pnpm typecheck      # typecheck main + renderer
pnpm build          # build into apps/desktop/out
pnpm dist:win       # build the Windows installer + portable zip into apps/desktop/release
pnpm release:notes  # dry-run the Release body (--tag v0.3.2)
```

> [!TIP]
> Behind a proxy, if packaging fails with `unable to verify the first certificate`, set the mirrors first:
> `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`, `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`, `CSC_IDENTITY_AUTO_DISCOVERY=false`. GitHub Actions uses the official sources and needs none of these.

## Roadmap

One stage per version, one folder per version (every version folder is a complete self-contained project).

| Version | Stage | Content |
|---|---|---|
| v0.1.0 | P0 Scaffold | Project skeleton, packaging, CI, open-source files |
| v0.2.0 | P1 Core loop | Embedded Doubao web driver + basic optimize / iterate / history |
| v0.3.0 | P2 Bidirectional MCP | Local MCP server (30 tools) + Apple-style UI + installer & portable zip + website + automated release notes |
| v0.3.1 | P2.1 Model Center | Model bar + Model Center (21 Doubao account models + 24 API providers) + 8 home quick entries + template & favorites panels + project switching |
| **v0.3.2** | **P2.1 Model Center · polish** | **Auto-cleanup of Doubao-side conversations (no more piling “新对话” entries) + real signed-in generation verified (current)** |
| v0.4.0 | P3 Full workbench | Templates / favorites / contexts / multi-turn / variables / evaluation UI |
| v0.5.0 | P4 More capabilities | Image / video (`generate_image` / `generate_video` go live) + more provider capabilities |
| v1.0.0 | P5 Migration & launch | One-click import from PromptOptimizer + i18n + public launch |
| v1.1.0 | P6 Dual client | Doubao desktop client UI automation (self-healing + calibration) + macOS |

## Releases

- Pushing a `v*` tag triggers `Release`: typecheck & build → `electron-builder` produces the installer `.exe` and portable `.zip` → `scripts/release-notes.mjs` generates the body from CHANGELOG → a GitHub Release titled `PromptDock: vX.Y.Z` is created.
- Pushing `main` runs `CI` (`pnpm typecheck` + `pnpm build`); changes under `site/` auto-deploy the website through `Pages`.
- To change release copy, edit only the three sections (Highlights / Changes / Fixes) of that version in `CHANGELOG.md`, one Chinese line + one English line each.

## Disclaimer

PromptDock is a personal open-source project and is not affiliated with ByteDance or Doubao. Automating your Doubao session (including the Work-mode model menu and deleting conversations) relies on Doubao's own web capabilities, your own login and your own account quota; use it for personal learning only and follow Doubao's terms — you bear the account risk yourself.

## License

[AGPL-3.0-only](./LICENSE)