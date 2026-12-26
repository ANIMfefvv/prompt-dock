# PromptDock（提示坞）

> 与豆包双向互通的 Prompt 工作台：既能拿豆包登录态当模型（免 API Key），又能作为本地 MCP 服务被豆包调用。

- 当前版本：**v0.1.0 · P0 脚手架**
- 许可证：AGPL-3.0-only
- 平台：Windows 优先（驱动层预留 macOS）

> 仓库地址：<https://github.com/ANIMfefvv/prompt-dock>（本文件夹即该仓库的 `main` 分支初始内容，tag `v0.1.0`）

## v0.1.0 有什么

这是一个**工程脚手架**（不是功能版本）：

- pnpm workspace：`apps/desktop`（Electron + Vue 3 + TypeScript + Vite）+ `packages/core`（核心库占位）
- 最小可运行、可打包的 Electron 窗口：`app:get-info` IPC 示例，preload 通过 `contextBridge` 暴露白名单 API
- 安全基线：`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；新窗口默认拒绝（仅 https 链接交给系统浏览器）；跨源导航拦截；单实例锁；渲染层带 CSP
- electron-builder（NSIS）打包配置
- GitHub 所需文件：`LICENSE`（AGPL-3.0-only）、README（中/英）、CHANGELOG、CONTRIBUTING、SECURITY、Issue/PR 模板、CI 与 Release 工作流

## 目录结构

```
v0.1.0/
├─ LICENSE / README.md / README.en.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md
├─ .github/                    CI、Release 工作流，Issue / PR 模板
├─ package.json                pnpm workspace 根
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ apps/desktop/               Electron 应用
│  ├─ electron.vite.config.ts
│  ├─ electron-builder.yml
│  └─ src/
│     ├─ main/index.ts         主进程（窗口、IPC、安全基线）
│     ├─ preload/index.ts      contextBridge 白名单 API
│     └─ renderer/             Vue 3 界面（index.html + src/）
└─ packages/core/              核心库（P1 起填充）
```

## 开发

环境：Node ≥ 22.12、pnpm 12（仓库根 `packageManager` 已声明，`corepack enable` 后自动匹配）

```bash
pnpm install      # 安装依赖（.npmrc 已配 npmmirror 与 Electron 镜像）
pnpm dev          # 启动 Electron（开发模式）
pnpm typecheck    # 类型检查（主进程 + 渲染层）
pnpm build        # 构建产物到 apps/desktop/out
pnpm dist:win     # 打 Windows NSIS 安装包到 apps/desktop/release
```

> 打包时如果报 `unable to verify the first certificate`（国内网络直连 GitHub 证书链被拦），先设置镜像再打包：
>
> ```powershell
> $env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
> $env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
> $env:CSC_IDENTITY_AUTO_DISCOVERY="false"
> pnpm dist:win
> ```
>
> GitHub Actions 上的 Release 工作流走官方源，不需要这些变量。

## 路线图（一阶段一版本，一版本一文件夹）

| 版本 | 阶段 | 内容 |
|---|---|---|
| v0.1.0 | P0 脚手架 | 工程骨架、打包、CI、开源文件（当前） |
| v0.2.0 | P1 核心闭环 | 豆包网页内嵌驱动 + 基础优化 / 迭代 / 历史 |
| v0.3.0 | P2 双向 MCP | 本地 HTTP MCP 服务（127.0.0.1 + Bearer）+ 豆包连接器联调 |
| v0.4.0 | P3 全套工作台 | 模板 / Pro 多轮 / 变量 / 评测 / 收藏 / 上下文 |
| v0.5.0 | P4 多能力 | 图像 / 视频 + 可插拔 Provider（豆包网页 / 方舟 / OpenAI 兼容 / Ollama） |
| v1.0.0 | P5 迁移与发布 | 一键导入 PromptOptimizer 数据 + i18n + 公开发布 |
| v1.1.0 | P6 双端 | 豆包桌面客户端 UI 自动化（自愈 + 校准）+ macOS 预留 |

## 发布

- 推送 `v*` tag 即触发 Release 工作流：自动跑类型检查与构建 → `electron-builder` 出 Windows 安装包 → 创建 GitHub Release 并附上产物。
- CI 在每次 push / PR 时跑 `pnpm typecheck` 与 `pnpm build`。

## 免责声明

PromptDock 是个人开源项目，与字节跳动 / 豆包官方无关。豆包登录态自动化（后续版本）依赖你本人的登录会话，仅供个人学习与自用；请遵守豆包用户协议，账号风险自担。

## License

[AGPL-3.0-only](./LICENSE)