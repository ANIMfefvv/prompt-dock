# PromptDock（提示坞）

> 与豆包双向互通的 Prompt 工作台：既能拿豆包登录态当模型（免 API Key），又能作为本地 MCP 服务被豆包调用。

- 当前版本：**v0.2.0 · P1 核心闭环**
- 许可证：AGPL-3.0-only
- 平台：Windows 优先（驱动层预留 macOS）

> 仓库地址：<https://github.com/ANIMfefvv/prompt-dock>（v0.1.0 是脚手架，本文件夹 v0.2.0 是第一个可用版本）

## v0.2.0 有什么（第一次真的能用）

用豆包登录态（免 API Key）完成「优化 → 迭代 → 历史」：

- **豆包连接**：点右上角状态芯片，窗口底部出现内嵌豆包网页（`WebContentsView` + 持久化分区 `persist:doubao`），扫码/手机号登录一次，下次打开免登录
- **工作台**：左边贴提示词 → 选「优化用户提示词 / 优化系统提示词」→ 点「开始优化」→ 右边实时流式出结果 → 一键复制
- **迭代**：对结果写一句修改意见（如“再短一点，加个例子”）→ 出下一版，历史里保留版本链路（`parent_id`）
- **历史**：每次优化 / 迭代自动落在本机 SQLite（`%APPDATA%\promptdock\promptdock.sqlite`），可点开查看、可删除
- **可选项**：每次新建对话 / 深度思考 / 联网搜索（后两个是“尽力切换”豆包页面开关）
- **可取消**：生成中点「取消生成」会点豆包页面的停止按钮
- **设置页**：登录状态、豆包驱动自检（输入框/发送键/回复区/停止键/新对话/登录键逐项检查并显示命中的选择器）、选择器表路径、默认选项、数据目录
- **选择器表外置**：`%APPDATA%\promptdock\selectors.json`，豆包网页改版改它即可，不用重装；默认值已按 2026-12-26 实测 doubao.com 页面结构校准
- **游客态也能用**：实测未登录时豆包网页游客也能对话（次数可能受限）；登录一次后登录态持久化在 `persist:doubao`，长期免登录

> 实测参考（本机 2026-12-26）：「用一句话介绍杭州」优化 13.2 秒出结果并流式回填；对它迭代「再短一点，控制在 12 个字以内」5.5 秒出结果，历史 `parent_id` 串链正常。

安全基线沿用 v0.1.0（contextIsolation / sandbox / 无 Node / 新窗与跨源导航拦截 / CSP）；内嵌的豆包远程页面不挂 preload、没有任何 Electron 权限，只由主进程注入纯 DOM 脚本读写。

## 目录结构

```
v0.2.0/
├─ LICENSE / README.md / README.en.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md
├─ .github/                    CI、Release 工作流，Issue / PR 模板
├─ package.json                pnpm workspace 根
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ apps/desktop/               Electron 应用
│  ├─ electron.vite.config.ts
│  ├─ electron-builder.yml
│  └─ src/
│     ├─ main/
│     │  ├─ index.ts           主进程入口：窗口、IPC、单实例
│     │  ├─ db.ts              SQLite（node:sqlite）history / settings
│     │  ├─ paths.ts           数据目录 %APPDATA%\promptdock
│     │  ├─ optimize-service.ts  优化/迭代任务 + 流式事件 + 落库
│     │  ├─ doubao/            豆包网页驱动
│     │  │  ├─ driver.ts       WebContentsView、探测、发送、抓回复、自检
│     │  │  ├─ page-script.ts  注入豆包页面的纯 DOM 脚本
│     │  │  └─ selectors.ts    选择器表默认值 + 用户文件合并
│     │  └─ providers/
│     │     └─ doubao-web.ts   doubao-web provider（LlmProvider 实现）
│     ├─ preload/index.ts      contextBridge 白名单 API
│     └─ renderer/             Vue 3 界面（App / Workbench / HistoryList / SettingsView）
└─ packages/core/              核心库：类型 + LlmProvider 接口 + 自写提示词构造 + 阶段表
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
| v0.1.0 | P0 脚手架 | 工程骨架、打包、CI、开源文件 |
| v0.2.0 | P1 核心闭环 | 豆包网页内嵌驱动 + 基础优化 / 迭代 / 历史（当前） |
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