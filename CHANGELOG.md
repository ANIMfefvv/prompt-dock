# Changelog

本文件记录每个版本的变化。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

## [0.1.0] - 2026-12-26

**阶段：P0 脚手架**（不是功能版本，只把工程地基打牢）

### Added

- pnpm workspace：`apps/desktop`（Electron + Vue 3 + TypeScript + Vite）与 `packages/core`（核心库占位）
- 一个可运行、可打包的 Electron 主窗口：
  - `app:get-info` IPC 示例（preload 通过 contextBridge 暴露白名单 API）
  - 安全基线：`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`、`webSecurity: true`
  - 新窗口默认拒绝（仅 https 链接交给系统浏览器）、跨源导航拦截、单实例锁
  - 渲染层 `index.html` 带 CSP
- electron-builder（NSIS）打包配置：`pnpm dist:win` → `apps/desktop/release/PromptDock-0.1.0-win-x64.exe`
- 开源/GitHub 所需文件：
  - `LICENSE`（AGPL-3.0-only 全文）
  - `README.md`（中文）、`README.en.md`（英文）
  - `CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md`
  - `.github/ISSUE_TEMPLATE/`（Bug 报告、功能建议）与 `pull_request_template.md`
  - `.github/workflows/ci.yml`（push/PR：typecheck + build）
  - `.github/workflows/release.yml`（推送 `v*` tag：打 Windows 安装包并创建 GitHub Release）
- `.gitignore`、`.gitattributes`、`.editorconfig`、`.npmrc`（含 npmmirror 与 Electron 二进制镜像配置）

### Notes

- 内置模板、豆包驱动、MCP 服务等全部从 v0.2.0 起按版本逐个加入。