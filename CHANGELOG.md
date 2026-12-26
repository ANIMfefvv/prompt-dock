# Changelog

本文件记录每个版本的变化。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

> 从 v0.3.0 起，每个版本的正文由 `Highlights` / `Changes` / `Fixes` 三个英文小节组成，**每条一行中文 + 一行英文**；GitHub Release 正文由 `scripts/release-notes.mjs` 从本文件自动生成（再追加 `Commits` 与 `Full Changelog`）。改 Release 文案只改这里。

## [0.3.0] - 2026-12-27

**阶段：P2 双向 MCP**（本地 MCP 服务 30 个工具 + Apple 风界面重设计 + 安装向导与免安装 zip 双产物 + 双语官网 + 发布说明自动化）

### Highlights

- **双向 MCP 落地**：内置本地 MCP 服务（Streamable HTTP，`http://127.0.0.1:18765/mcp`），30 个工具 + 2 个资源 + 20 个内置 Prompt，豆包 / Cursor / Claude Code 等任意 MCP 客户端都能直接调用。
  Bidirectional MCP is here: a built-in local MCP server (Streamable HTTP at `http://127.0.0.1:18765/mcp`) exposing 30 tools, 2 resources and 20 built-in prompts to Doubao, Cursor, Claude Code or any MCP client.
- **全新界面**：按苹果软件产品的设计语言重做整套界面 —— 浅色为主、跟随系统深色，分段控件、iOS 风开关、分组卡片，重做工作台 / 历史 / 设置，并新增 MCP 面板。
  A brand-new interface, redesigned with Apple's design language: light-first with automatic dark mode, segmented controls, iOS-style switches and grouped cards across the workbench, history, settings and the new MCP panel.
- **两种下载形态**：`PromptDock-Setup-0.3.0-win-x64.exe`（安装向导：可选安装目录、创建桌面与开始菜单快捷方式）与 `PromptDock-0.3.0-win-x64.zip`（免安装绿色版，解压后直接运行 `PromptDock.exe`）。
  Two download formats: `PromptDock-Setup-0.3.0-win-x64.exe` (installer wizard with directory picker and desktop/Start-menu shortcuts) and `PromptDock-0.3.0-win-x64.zip` (portable — unzip and run `PromptDock.exe`).
- **发布说明自动化**：CHANGELOG 双语单一数据源，Release 正文自动生成 Highlights / Changes / Fixes + Commits + Full Changelog，标题统一为 `PromptDock: vX.Y.Z`。
  Automated release notes: the bilingual CHANGELOG is the single source; every Release body is generated with Highlights / Changes / Fixes plus a Commits list and Full Changelog link, titled `PromptDock: vX.Y.Z`.
- **双语官网**：新增 GitHub Pages 站点（中 / EN 一键切换）`https://animfefvv.github.io/prompt-dock/`，推送 `main` 自动部署。
  A bilingual landing site on GitHub Pages (`https://animfefvv.github.io/prompt-dock/`, one-click 中文 / EN switch), deployed automatically on every push to `main`.

### Changes

- MCP 服务只监听 `127.0.0.1`，每个请求校验 `Host` 头与 `Authorization: Bearer <64 位随机令牌>`（恒定时间比较）；令牌可在「设置 → MCP 服务」里显示 / 复制 / 重新生成，端口可改并一键重启。
  The MCP server binds to `127.0.0.1` only and checks both the `Host` header and `Authorization: Bearer <64-char random token>` (constant-time compare) on every request; show / copy / regenerate the token, change the port and restart from Settings → MCP.
- 30 个 MCP 工具：优化 8（`optimize_prompt` / `optimize_message` / `iterate_prompt` / `evaluate_prompt` / `rewrite_from_evaluation` / `compare_prompt` / `extract_variables` / `generate_variable_values`）、模板 4（`list_templates` / `get_template` / `save_template` / `delete_template`）、收藏 5、历史 2（`list_history` / `get_history`）、上下文 3（`list_contexts` / `create_context` / `switch_context`）、图像视频 4（`optimize_image_prompt` / `optimize_video_prompt` / `generate_image` / `generate_video`）、系统 4（`get_status` / `list_models` / `set_setting` / `export_data`）。
  Thirty MCP tools: 8 for optimization, 4 for templates, 5 for favorites, 2 for history, 3 for contexts, 4 for image/video prompts, and 4 system tools (`get_status` / `list_models` / `set_setting` / `export_data`).
- `generate_image` / `generate_video` 在 v0.3.0 为占位工具：调用会返回明确提示「v0.5.0 接入」，可先用 `optimize_image_prompt` / `optimize_video_prompt` 生成提示词。
  `generate_image` / `generate_video` are placeholders in v0.3.0 and return a clear “coming in v0.5.0” message; use `optimize_image_prompt` / `optimize_video_prompt` to craft prompts for now.
- 模板与收藏同时作为 MCP Resources 暴露（`promptdock://templates`、`promptdock://favorites`），20 个内置模板同时注册为 MCP Prompts（`builtin_writing-polish` 等，变量自动成为参数）。
  Templates and favorites are also exposed as MCP resources (`promptdock://templates`, `promptdock://favorites`), and all 20 built-in templates are registered as MCP prompts with their variables as arguments.
- MCP 调用审计：每次工具调用写入 `mcp_audit` 并在 MCP 面板展示；写操作（收藏 / 模板 / 上下文 / 设置）带快照，可一键回滚。
  MCP call auditing: every tool call is logged to `mcp_audit` and shown in the MCP panel; write operations (favorites / templates / contexts / settings) carry snapshots and can be rolled back with one click.
- 数据层：新增 `favorites`（分类 / 标签 / 版本号）、`templates`（20 个原创内置模板启动时自动播种，内置模板不可改删）、`contexts`（默认项目 + 切换）、`history.context_id`、`settings` 删除支持；旧库启动时自动迁移。
  Data layer: new `favorites` (categories / tags / version), `templates` (20 original built-ins seeded at startup and protected from edits/deletes), `contexts` (default project + switching), `history.context_id`, and settings deletion; existing databases migrate automatically on startup.
- 核心库新增 `templates.ts`、`variables.ts`（`{{变量}}` 提取与填充，支持中文变量名）、`extended-prompts.ts`（多轮优化 / 评测 / 按评测改写 / 对比 / 抽变量 / 生成变量值 / 图像与视频提示词）。
  Core library additions: `templates.ts`, `variables.ts` (`{{variable}}` extraction and filling, Unicode-aware) and `extended-prompts.ts` (multi-turn optimization, evaluation, rewrite-from-evaluation, comparison, variable extraction, variable value generation, image/video prompt builders).
- 界面：无边框标题栏（Windows 用原生窗口控制按钮叠加，macOS 内嵌红绿灯），顶部居中分段导航；工作台改用分段模式切换 + iOS 风开关 + 主按钮 + 状态胶囊；历史列表改为紧凑条目 + 状态圆点；设置页改为分组卡片并新增 MCP 面板（开关 / 地址 / 端口 / 令牌 / 客户端配置 / 调用日志）。
  UI: a borderless title bar (native window controls overlay on Windows, inset traffic lights on macOS) with centered segmented navigation; the workbench gets segmented mode switch, iOS-style switches, pill buttons and status chips; history becomes compact rows with status dots; settings becomes grouped cards with the new MCP panel (toggle / endpoint / port / token / client config / call log).
- 打包：`electron-builder.yml` 增加 `zip` 目标，NSIS 产物改名 `PromptDock-Setup-${version}-win-${arch}.${ext}`；Release 工作流附上 `.exe` / `.zip` / `.blockmap`，正文用 `body_path`（不再 `generate_release_notes`），checkout 改为完整拉取历史。
  Packaging: `electron-builder.yml` gains a `zip` target and the NSIS artifact is renamed to `PromptDock-Setup-${version}-win-${arch}.${ext}`; the Release workflow attaches `.exe` / `.zip` / `.blockmap`, builds the body via `body_path` (no more `generate_release_notes`) and checks out full history.
- 新增 `scripts/release-notes.mjs`（`pnpm release:notes` 可本地预演）：从 CHANGELOG 抽三段，自动追加 `### Commits`（短哈希链接 + 作者）与 `**Full Changelog**` compare 链接，不生成贡献者段落。
  New `scripts/release-notes.mjs` (dry-run locally with `pnpm release:notes`): pulls the three sections from CHANGELOG and appends `### Commits` (linked short hashes + authors) and the `**Full Changelog**` compare link — no contributors section.
- 文档：README（中 / EN）按产品页风格重排，新增界面截图 `docs/screenshot-settings.png`、`docs/screenshot-mcp.png`、`docs/screenshot-mcp-audit.png`；新增 `site/` 双语官网与 `.github/workflows/pages.yml`。
  Docs: README (中文 / EN) reworked in product-page style, new UI screenshots under `docs/`, and a new bilingual `site/` with `.github/workflows/pages.yml`.

### Fixes

- 模板变量识别支持中文等 Unicode 变量名（`{{文体}}`、`{{目标读者}}` 不再被当成普通文本）。
  Template variable detection now supports Unicode names, so placeholders like `{{文体}}` are no longer treated as plain text.
- 1280 宽窗口下工作台左右两栏恢复等宽、三个选项开关单行排布不再错位。
  At a 1280px-wide window the two workbench panes stay equal-width and the three option switches fit on a single row.

## [0.2.0] - 2026-12-26

**阶段：P1 核心闭环**（用豆包登录态，零 API Key 完成「优化 → 迭代 → 历史」）

### Added

- `packages/core`：统一 `LlmProvider` 接口、`Chunk` 流式分片、`OPTIMIZE_MODES`，以及自写的提示词构造（用户提示词优化 / 系统提示词优化 / 迭代）与多消息压平
- **豆包网页驱动**（`apps/desktop/src/main/doubao/`）：
  - `WebContentsView` 内嵌 `https://www.doubao.com/chat/`，独立持久化分区 `persist:doubao`（登录一次长期复用）
  - 远程页面安全边界：无 preload、sandbox、contextIsolation、无 Node；仅通过 `executeJavaScript` 做纯 DOM 读取/填值
  - 动作序列：等输入框 → 新建对话（按钮找不到时退化为重新打开 `/chat/`）→ 可选切「深度思考 / 联网搜索」→ 填入 → 发送 → 轮询抓取回复（排除自己发的气泡，基线对比防止复用会话时拿错回复）
  - 流式：每 400ms 读取回复文本增量推给上层；可取消（点停止按钮）；默认超时 180s；串行队列（同一时间只跑 1 个请求）
  - `selfCheck()`：逐项检查 输入框 / 发送按钮 / 回复区 / 停止按钮 / 新对话按钮 / 登录按钮 能否被找到，并回报命中的选择器
  - **选择器表外置**：`%APPDATA%\promptdock\selectors.json`（首次自动写出默认值；每个控件多个候选 CSS / 可见文案，改版时改 JSON 即可，无需重装）
  - 登录态判定：页面输入框出现 / 存在登录 cookie / 页面出现登录按钮
- `doubao-web` provider（默认且唯一后端）：包装驱动为 `LlmProvider`，增量 diff 输出 `delta`，结束时带最终全文
- `OptimizeService`：优化 / 迭代任务管理 —— 建历史行 → 流式事件（`created / status / delta / done / error / cancelled`）→ 落库（耗时、最终文本、错误原因）
- 数据层（`node:sqlite`，WAL）：`%APPDATA%\promptdock\promptdock.sqlite`，表 `history`（支持迭代链 `parent_id`）、`settings`；启动时把上次异常退出遗留的 `running` 记录标为中断
- IPC（只接受主窗口渲染层调用）：`doubao:*`、`optimize:*`、`history:*`、`settings:*`
- 渲染层工作台：左侧历史列表（新建 / 选择 / 删除）、中间「输入提示词 + 两种优化模式 + 深度思考/联网/新建对话开关 + 开始优化/取消」、右侧流式结果（复制 / 迭代输入框 / 状态与耗时）
- 顶部「豆包连接」状态芯片 + 底部内嵌豆包网页面板（打开即登录，登录后收起）；设置页：后端说明、登录状态、选择器表位置与自检、默认选项、数据目录

### Verified（2026-12-26 本机实测，真实 doubao.com）

- 选择器表已按实测页面校准（`SELECTORS_VERSION = 2`，旧版 selectors.json 会自动备份为 `selectors.v1.bak.json` 并重写新版）
- 真实走通：优化「用一句话介绍杭州」→ 13.2s 出结果（3 个流式分片）；基于结果迭代「再短一点，控制在 12 个字以内」→ 5.5s 出结果，历史 `parent_id` 正确串链
- UI 点击全链路走通（填输入框 → 点开始优化 → 右侧流式 → done 标记 → 左侧历史新增）
- 打开 / 收起底部豆包连接面板：`WebContentsView` 按占位元素位置显示、登录态芯片更新
- 取消生成：生成中点取消 → 调用页面上的打断按钮 → 历史状态变为 `cancelled`

### Notes

- **游客态也能用**：实测 doubao.com 未登录时游客也能对话（次数可能受限）；登录后把登录态持久化在 `persist:doubao` 分区，长期免登录。
- 生成判定：`[data-testid="chat_input_local_break_button"]`（豆包生成中显示的“打断/停止”按钮）出现视为生成中；回复取自最后一个 `[data-testid="receive_message"]`，并剔除其中的推荐追问气泡。
- 发送按钮 `[data-testid="chat_input_send_button"]` 只在输入框有字时渲染，所以静态自检里“发送按钮”显示 ✗ 属正常，实际发送前脚本会重新查找。
- 深度思考 / 联网搜索为“尽力切换”：当前实测页面未找到这两个独立开关（内置在输入区菜单里），默认按豆包当前状态执行；找不到不影响主流程。
- 迭代默认仍为“每次新建对话”：把上一版结果 + 修改意见一起发给豆包生成新版，避免在旧对话里受上下文干扰。
- 本版尚未带图形化校准向导（改选择器仍靠编辑 `selectors.json`），计划在 v1.1.0。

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