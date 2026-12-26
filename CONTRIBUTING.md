# Contributing to PromptDock

欢迎 Issue 和 PR。提交前请先看下面几条：

## 开发环境

- Node ≥ 22.12，pnpm 12（仓库根 `package.json` 已写 `packageManager`，`corepack enable` 后自动匹配版本）
- Windows（当前主平台；macOS 仅预留结构）

```bash
pnpm install
pnpm dev        # 启动 Electron
pnpm typecheck  # 类型检查
pnpm build      # 构建到 apps/desktop/out
pnpm dist:win   # 生成 Windows 安装包到 apps/desktop/release
```

## 约定

- 一阶段一版本：每个版本对应仓库外层的 `vX.Y.Z/` 文件夹，版本文件夹是**自包含**的完整工程。
- 提交信息用 Conventional Commits（`feat:` / `fix:` / `docs:` / `chore:` …）。
- 不要提交 `out/`、`release/`、`node_modules/` 等产物（已在 `.gitignore`）。
- 新增依赖前先开 Issue 讨论；保持依赖精简。
- 不要复制 PromptOptimizer（AGPL 项目）的源码或模板文本；内置模板请自行撰写。
- 涉及豆包页面自动化时，只操作**用户本人**已登录的会话，不得加入绕过登录、破解签名、批量注册等能力。

## 分支与 PR

- 从 `main` 切分支：`feat/<简短说明>` 或 `fix/<简短说明>`。
- PR 请填写 `.github/pull_request_template.md` 的检查项，并确认 `pnpm typecheck` 与 `pnpm build` 通过。

## 行为准则

友善、就事论事；不发布针对个人或群体的攻击性内容。