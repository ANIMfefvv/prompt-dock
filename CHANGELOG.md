# Changelog

本文件记录每个版本的变化。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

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