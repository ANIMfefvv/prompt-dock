# PromptDock

> A prompt workbench that talks both ways with Doubao: use your Doubao session as the model (no API key needed), and expose PromptDock itself as a local MCP server that Doubao (or any MCP client) can call.

- Version: **v0.1.0 · P0 scaffold**
- License: AGPL-3.0-only
- Platform: Windows first (driver layer prepared for macOS)

> Repository: <https://github.com/ANIMfefvv/prompt-dock> (this folder is the initial `main` branch, tag `v0.1.0`)

## What is in v0.1.0

This is an **engineering scaffold** (not a feature release):

- pnpm workspace: `apps/desktop` (Electron + Vue 3 + TypeScript + Vite) and `packages/core` (placeholder)
- A minimal runnable & packable Electron window: `app:get-info` IPC sample; preload exposes a whitelisted API via `contextBridge`
- Security baseline: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; new windows denied (only https links go to the system browser); cross-origin navigation blocked; single-instance lock; CSP in the renderer HTML
- electron-builder (NSIS) packaging config
- GitHub-ready files: `LICENSE` (AGPL-3.0-only), README (Chinese/English), CHANGELOG, CONTRIBUTING, SECURITY, issue/PR templates, CI & Release workflows

## Development

Requirements: Node ≥ 22.12, pnpm 12 (`packageManager` is declared in the root `package.json`; run `corepack enable` to auto-match).

```bash
pnpm install      # .npmrc already points to npmmirror + Electron mirror
pnpm dev          # start Electron in dev mode
pnpm typecheck    # typecheck main + renderer
pnpm build        # build to apps/desktop/out
pnpm dist:win     # create the Windows NSIS installer in apps/desktop/release
```

## Roadmap (one phase = one version = one folder)

| Version | Phase | Scope |
|---|---|---|
| v0.1.0 | P0 scaffold | project skeleton, packaging, CI, OSS files (current) |
| v0.2.0 | P1 core loop | embedded Doubao web driver + basic optimize / iterate / history |
| v0.3.0 | P2 two-way MCP | local HTTP MCP server (127.0.0.1 + Bearer) + Doubao connector |
| v0.4.0 | P3 full workbench | templates / Pro multi-turn / variables / evaluation / favorites / contexts |
| v0.5.0 | P4 more capabilities | image / video + pluggable providers (Doubao web / Ark / OpenAI-compatible / Ollama) |
| v1.0.0 | P5 migration & release | one-click PromptOptimizer import + i18n + public release |
| v1.1.0 | P6 dual drivers | Doubao desktop client UI automation (self-heal + calibration) + macOS preparation |

## Disclaimer

PromptDock is an unofficial personal open-source project, not affiliated with ByteDance / Doubao. Automation of the Doubao web session (later versions) relies on your own logged-in session and is intended for personal learning and use only. Follow Doubao's terms of service; you bear the risk to your account.

## License

[AGPL-3.0-only](./LICENSE)