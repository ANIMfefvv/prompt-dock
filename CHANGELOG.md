# Changelog

本文件记录每个版本的变化。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

> 从 v0.3.0 起，每个版本的正文由 `Highlights` / `Changes` / `Fixes` 三个英文小节组成，**每条一行中文 + 一行英文**；GitHub Release 正文由 `scripts/release-notes.mjs` 从本文件自动生成（再追加 `Commits` 与 `Full Changelog`）。改 Release 文案只改这里。

## [0.3.2] - 2026-12-27

**阶段：P2.1 模型中心 · 豆包账号通道打磨**（用完自动删豆包侧会话 + 登录后真实生成实测）

### Highlights

- **用完自动删豆包会话**：豆包账号每次任务结束后，PromptDock 自动调用豆包「删除对话」的同一个接口（`batch_del_user_conv`）删掉这次新建的那条会话；豆包聊天列表不再越堆越多，PromptDock 自己的历史照常保留。可在 设置 → 豆包网页驱动 关闭。
  Auto-cleanup of Doubao conversations: after each Doubao-account task, PromptDock calls the same endpoint as Doubao's “Delete conversation” (`batch_del_user_conv`) to remove the conversation it just created — the Doubao chat list no longer piles up while PromptDock keeps its own history. Can be switched off in Settings → Doubao web driver.
- **登录后真实生成已实测**：扫码登录后刷新出 21 个豆包账号模型；实测「豆包 2.2 Turbo」（约 20.6 秒）与「DeepSeek V4.1 Flash + 推理强度 低」（约 42.2 秒）都真实流式出结果，豆包页面上的模型胶囊同步显示所选模型与推理强度。
  Real signed-in generation verified: after QR sign-in the model list refreshes to all 21 Doubao account models; real streaming runs with “Doubao 2.2 Turbo” (~20.6 s) and “DeepSeek V4.1 Flash + Low reasoning” (~42.2 s) both completed, with the model capsule on the page matching the choice.

### Changes

- 豆包网页驱动：新增设置项 `doubao.autoDeleteConversation`（默认开），设置页「豆包网页驱动」卡片新增开关和说明；只删「任务开始前不存在、发送后新出现」的会话，复用旧会话（关闭「每次新建对话」）时不删；删除失败不影响任务结果，并在下一次任务结束时自动补删。
  Doubao web driver: new setting `doubao.autoDeleteConversation` (on by default) with a switch and note in Settings → Doubao web driver; only conversations that did not exist before the task are deleted, a reused conversation is never deleted, and a failed delete never affects the task result — it is retried after the next task.
- 文档与官网更新到 v0.3.2：下载文件名切换为 `PromptDock-Setup-0.3.2-win-x64.exe` / `PromptDock-0.3.2-win-x64.zip`，边界说明按实测结果更新（豆包账号模型登录后真实生成已实测；API 服务商仍为 mock 实测、安装包未签名）。
  Docs and landing site updated to v0.3.2: download names switched to `PromptDock-Setup-0.3.2-win-x64.exe` / `PromptDock-0.3.2-win-x64.zip`, and the known-limits note now reflects the real tests (signed-in Doubao account generation verified; API providers still mock-tested only; installers still unsigned).

### Fixes

- 修复豆包账号通道在豆包侧留下痕迹的问题：以前每次任务都会在豆包聊天列表里多出一条「新对话」，现在任务结束即自动删除。
  Fixed the Doubao-account channel leaving traces behind: every task used to add a “新对话” entry to the Doubao chat list; it is now removed automatically when the task ends.

## [0.3.1] - 2026-12-27

**阶段：P2.1 模型中心**（模型条 + 模型中心：豆包账号内 21 个模型 + 24 家 API 服务商预设与自定义接口；首页功能入口 / 模板与收藏 / 示例 / 项目切换）

### Highlights

- **模型中心**：工作台输入框下方新增模型条，可直接选用豆包账号里的 21 个模型（自动 / 豆包 2.2 Turbo / DeepSeek V4.1 Flash / 豆包 2.1 Lite & Pro / Kimi K3.2 & K3.1 / Qwen 4 & 3.8 / GLM 5.4 & 5.3 / MiniMax M4 / MiMo V2.6 / Step 5 等，带倍率与状态标签）以及推理强度（自动 / 低 / 中 / 高），走你自己的豆包账号额度，不需要 API Key。
  New model center: a model bar under the prompt box lets you pick any of the 21 models in your Doubao account (Auto / Doubao 2.2 Turbo / DeepSeek V4.1 Flash / Doubao 2.1 Lite & Pro / Kimi K3.2 & K3.1 / Qwen 4 & 3.8 / GLM 5.4 & 5.3 / MiniMax M4 / MiMo V2.6 / Step 5, with multiplier and status labels) plus reasoning effort (Auto / Low / Medium / High), drawing on your own Doubao account quota — no API key required.
- **任意 API 服务商**：模型中心内置 24 家预设 —— 国内 12（火山方舟 / DeepSeek / 月之暗面 / 通义千问 / 智谱 / MiniMax / 百度千帆 / 讯飞星火 / 腾讯混元 / 阶跃星辰 / 硅基流动 / 魔搭）、海外 10（OpenAI / Anthropic / Gemini / xAI / Mistral / Groq / OpenRouter / Together / Azure OpenAI / GitHub Models）、本地 2（Ollama / 自定义 OpenAI 兼容接口）；填上 Key 即可「保存并拉取」模型列表、测试连通并选用。
  Any API provider: 24 built-in presets — 12 in China (Ark / DeepSeek / Moonshot / Qwen / Zhipu / MiniMax / Qianfan / Spark / Hunyuan / StepFun / SiliconFlow / ModelScope), 10 global (OpenAI / Anthropic / Gemini / xAI / Mistral / Groq / OpenRouter / Together / Azure OpenAI / GitHub Models) and 2 local (Ollama / custom OpenAI-compatible endpoint); paste a key to save-and-fetch models, test connectivity and pick a model.
- **首页不再空**：工作台顶部新增 8 个常用功能入口（优化提示词 / 系统提示词 / 迭代优化 / 评测打分 / 对比两版 / 提取变量 / 图像提示词 / 视频提示词），并有示例提示词、模板库（20 个内置）与「我的收藏」面板、模板变量填写弹窗；结果区支持一键「收藏」「存为模板」。
  A workbench that shows what it can do: 8 one-click entries on top (optimize / system prompt / iterate / evaluate / compare / extract variables / image prompt / video prompt), example chips, a template library (20 built-in) and a Favorites panel, a variable-fill dialog, and one-click Favorite / Save-as-template on results.
- **项目（上下文）切换**：侧边栏顶部可新建、切换项目，历史记录按项目隔离，旧历史自动归入默认项目。
  Projects: create and switch projects from the top of the sidebar; history is scoped per project and existing records are migrated into the default project.

### Changes

- 模型路由统一层：界面与 MCP 30 个工具共用同一套模型选择（`doubao:<模型>` 或 `api:<服务商>:<模型>`），`list_models` 可看到全部豆包账号模型与已接入的 API 模型。
  Unified model router: the UI and all 30 MCP tools share the same model selection (`doubao:<model>` or `api:<provider>:<model>`); `list_models` reports every Doubao account model plus connected API models.
- 豆包网页驱动：模型菜单的点击改用 CDP 输入事件（`Input.dispatchMouseEvent` / `dispatchKeyEvent`），读取列表与切换模型前自动展开豆包面板让页面可见；`~自动` 不触碰模型菜单，行为与 v0.3.0 一致。
  Doubao web driver: model-menu clicks now use CDP input events; the Doubao panel is opened before reading or switching models so the page is visible; `~Auto` never touches the model menu and behaves exactly like v0.3.0.
- 数据层：新增 API 服务商配置存储（Key 用 Electron `safeStorage` 系统加密，Windows 下为 DPAPI，界面只显示后 4 位）与「模型选择 / 推理强度」持久化；数据库迁移顺序修正，旧历史记录回填默认项目。
  Data layer: new per-provider API configuration storage (keys encrypted with Electron `safeStorage` — DPAPI on Windows — and only the last 4 characters shown) and persisted model selection + reasoning effort; fixed migration order and back-filled the default project on legacy history rows.
- 界面：模型中心、模型条、功能入口、模板与收藏面板、变量弹窗全部沿用同一套设计变量，浅色 / 深色自动适配。
  UI: the model center, model bar, quick entries, template/favorites panel and variable dialog all use the shared design tokens and adapt to light / dark automatically.
- 文档与官网更新到 v0.3.1：新增「模型中心」版块与新截图，下载文件名切换为 `PromptDock-Setup-0.3.1-win-x64.exe` / `PromptDock-0.3.1-win-x64.zip`。
  Docs and landing site updated to v0.3.1: a new “Model Center” section and screenshots, with download names switched to `PromptDock-Setup-0.3.1-win-x64.exe` / `PromptDock-0.3.1-win-x64.zip`.

### Fixes

- 修复 `optimize:task` 等 IPC 返回不可克隆对象导致的 `An object could not be cloned` 报错。
  Fixed `An object could not be cloned` errors from `optimize:task` / `optimize:run` IPC calls returning a non-cloneable job object.
- 修复旧历史记录在项目过滤下消失的问题。
  Fixed legacy history entries disappearing when filtering by project.
- 游客态（未登录）发消息或选具体豆包模型时，约 10 秒内给出明确的登录提示，不再干等到 180 秒超时。
  In guest mode (not signed in), sending a message or picking a specific Doubao model now fails fast with a clear “please sign in” hint instead of hanging until the 180-second timeout.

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