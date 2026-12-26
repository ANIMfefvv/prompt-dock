<div align="center">

# PromptDock · 提示坞

**与豆包双向互通的 Prompt 工作台**：把豆包登录态当模型用（免 API Key），也能把 PromptDock 的 30 个工具交给豆包或任意 MCP 客户端调用。

[![Release](https://img.shields.io/github/v/release/ANIMfefvv/prompt-dock?style=flat-square&label=release&color=0071e3)](https://github.com/ANIMfefvv/prompt-dock/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/ANIMfefvv/prompt-dock/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/ANIMfefvv/prompt-dock/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only-lightgrey?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-1d1d1f?style=flat-square)](#平台)
[![Electron](https://img.shields.io/badge/Electron-45-2b2e33?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)

[**下载 v0.3.0**](https://github.com/ANIMfefvv/prompt-dock/releases/latest) · [官网（中 / EN）](https://animfefvv.github.io/prompt-dock/) · [MCP 接入](#mcp-接入3-步) · [路线图](#路线图) · [English](./README.en.md)

<img src="./docs/screenshot-workbench.png" alt="PromptDock v0.3.0 工作台：左侧历史记录，中间输入提示词，右侧是豆包优化后的结果" width="920" />

<sub>v0.3.0 真实界面 · 浅色为主，跟随系统自动切换深色 · 「帮我写一个关于春天的小学作文」9.6 秒出结果</sub>

</div>

---

## 这是什么

PromptDock 是一个本地桌面端 Prompt 工作台，核心是**和豆包客户端双向互通**：

| 方向 | 含义 | 状态 |
|---|---|---|
| 豆包 → 你的模型 | 用豆包登录态当模型后端，不填 API Key、不换客户端，完成「优化 → 迭代 → 历史」 | ✅ v0.2.0 |
| 你 → 豆包的工具 | 内置本地 MCP 服务（30 个工具），豆包 / Cursor / Claude Code 等 MCP 客户端直接调用「优化 / 模板 / 收藏 / 历史 / 上下文 / 评测」 | ✅ v0.3.0 |

- 当前版本：**v0.3.0 · P2 双向 MCP**（v0.1.0 脚手架 → v0.2.0 核心闭环 → v0.3.0 MCP + 新界面）
- 许可证：AGPL-3.0-only ｜ 平台：Windows 10/11 x64 ｜ 数据只在本机（`%APPDATA%\promptdock`）

## v0.3.0 有什么

- **双向 MCP 落地**：本地 Streamable HTTP 服务 `http://127.0.0.1:18765/mcp`，**30 个工具** + 2 个资源（模板 / 收藏）+ 20 个内置 Prompt；只监听 `127.0.0.1`，每次请求校验 `Authorization: Bearer <令牌>`，可在「设置 → MCP 服务」里开关、改端口、复制配置、看调用日志、一键回滚写操作。
- **全新界面**：借鉴苹果软件产品的设计语言 —— 无边框标题栏、分段控件、iOS 风开关、分组卡片；浅色为主，跟随系统切深色；重做工作台 / 历史 / 设置，新增 MCP 面板。
- **两种下载形态**：`PromptDock-Setup-0.3.0-win-x64.exe`（安装向导）与 `PromptDock-0.3.0-win-x64.zip`（免安装绿色版）。
- **发布说明自动化**：Release 正文从 CHANGELOG 自动生成（Highlights / Changes / Fixes 双语 + Commits + Full Changelog），标题统一 `PromptDock: v0.3.0`。
- **双语官网**：[animfefvv.github.io/prompt-dock](https://animfefvv.github.io/prompt-dock/)。

### 界面一览

| 设置 | MCP 服务面板 |
|---|---|
| <img src="./docs/screenshot-settings.png" alt="设置页：模型后端、豆包网页驱动、MCP 服务" width="440" /> | <img src="./docs/screenshot-mcp.png" alt="MCP 服务面板：开关、接入地址、端口、访问令牌、客户端配置" width="440" /> |
| 分组卡片式设置，驱动自检逐项显示命中的选择器 | 接入地址 / 端口 / 令牌 / 一键复制的客户端配置 |

<img src="./docs/screenshot-mcp-audit.png" alt="MCP 服务面板下半部分：调用日志，写操作可回滚" width="920" />

<sub>调用日志：每次 MCP 工具调用都会记录；写操作（收藏 / 模板 / 上下文 / 设置）带快照，可一键回滚</sub>

## 能力一览

| | 能力 | 说明 |
|---|---|---|
| 🔌 | **豆包连接** | 点右上角「豆包未连接」胶囊，窗口底部内嵌豆包网页（`WebContentsView` + 持久化分区 `persist:doubao`）。登录一次长期免登录；游客态也能对话（次数可能受限） |
| ✍️ | **优化** | 贴提示词 → 选「用户提示词 / 系统提示词」→「开始优化」（或 `Ctrl / ⌘ + Enter`）→ 流式出结果 → 一键复制 |
| 🔁 | **迭代** | 对结果写一句修改意见 → 出下一版，历史按 `parent_id` 保留版本链 |
| 🗂 | **历史** | 每次优化 / 迭代自动落在本机 SQLite（`%APPDATA%\promptdock\promptdock.sqlite`），可点开、可删除 |
| 🧩 | **MCP 服务** | 30 个工具见下方「MCP 接入」；令牌 / 端口 / 开关在设置页管理；另有 MCP Resources 与 Prompts |
| 🛡 | **审计与回滚** | MCP 写操作的快照存入 `mcp_audit`，在调用日志里点「回滚」即可撤销 |
| 🧱 | **数据底座** | 收藏（分类 / 标签 / 版本）、模板（20 个原创内置模板，内置不可改删）、上下文（默认项目 + 切换）—— 目前只通过 MCP 读写，界面在 v0.4.0 铺开 |
| ⚙️ | **设置与自检** | 登录状态、驱动自检（输入框 / 发送键 / 回复区 / 停止键 / 新对话 / 登录键）、选择器表 `selectors.json`（可编辑热更新）、默认选项、数据目录 |
| ⏹ | **可取消** | 生成中点「取消生成」会点豆包页面的停止按钮，已生成的部分保留在历史里 |

> [!WARNING]
> 现阶段边界：只在 Windows 上验证过；安装包未签名（SmartScreen 会提示「未知发布者」，点「更多信息 → 仍要运行」即可）；`generate_image` / `generate_video` 两个 MCP 工具是 v0.5.0 的占位（返回明确提示）；没测登录后的超长会话稳定性；豆包网页改版后可能需要更新选择器表。

安全基线：`contextIsolation` / `sandbox` / 无 Node / 新窗与跨源导航拦截 / 渲染层 CSP；内嵌的豆包远程页面不挂 preload、没有任何 Electron 权限。MCP 服务只绑定 `127.0.0.1`，校验 `Host` 头与 Bearer 令牌（恒定时间比较），拒绝非本机来源。

## MCP 接入（3 步）

1. 打开 **设置 → MCP 服务**，确认状态为「运行中 · 127.0.0.1:18765」。
2. 点 **复制配置（含令牌）**，把这段 JSON 贴进 MCP 客户端的配置文件（或按客户端说明填 URL + `Authorization` 头）：

```json
{
  "mcpServers": {
    "promptdock": {
      "type": "http",
      "url": "http://127.0.0.1:18765/mcp",
      "headers": { "Authorization": "Bearer <访问令牌>" }
    }
  }
}
```

3. 在客户端里调用工具，例如：
   - `optimize_prompt` `{ "text": "帮我写一个关于春天的小学作文" }` → 返回优化结果与 `historyId`
   - `optimize_prompt` `{ "template": "builtin:writing-polish", "variables": { "文体": "朋友圈", "目标读者": "客户", "语气": "轻松", "篇幅": "120", "原文": "……" } }`
   - `list_templates` / `get_template` / `search_favorites` / `list_history` / `get_status`

**30 个工具**

| 分组 | 工具 |
|---|---|
| 优化（8） | `optimize_prompt` `optimize_message` `iterate_prompt` `evaluate_prompt` `rewrite_from_evaluation` `compare_prompt` `extract_variables` `generate_variable_values` |
| 模板（4） | `list_templates` `get_template` `save_template` `delete_template` |
| 收藏（5） | `search_favorites` `get_favorite` `add_favorite` `update_favorite` `delete_favorite` |
| 历史（2） | `list_history` `get_history` |
| 上下文（3） | `list_contexts` `create_context` `switch_context` |
| 图像 / 视频（4） | `optimize_image_prompt` `optimize_video_prompt` `generate_image`（占位）`generate_video`（占位） |
| 系统（4） | `get_status` `list_models` `set_setting` `export_data` |

## 下载与安装

到 [Releases](https://github.com/ANIMfefvv/prompt-dock/releases/latest) 下载 `v0.3.0` 的任意一种：

| 文件 | 形态 | 用法 |
|---|---|---|
| `PromptDock-Setup-0.3.0-win-x64.exe` | 安装向导（NSIS） | 双击安装，可选安装目录，自动创建桌面 / 开始菜单快捷方式，可在「应用和功能」里卸载 |
| `PromptDock-0.3.0-win-x64.zip` | 免安装绿色版 | 解压到任意目录，双击 `PromptDock.exe` 即可运行（数据同样在 `%APPDATA%\promptdock`） |

> 首次打开若遇到 SmartScreen 提示：点「更多信息 → 仍要运行」。

### 快速上手（3 步）

1. 启动 PromptDock，点右上角「豆包未连接」→ 窗口底部出现豆包网页 → 登录一次（或直接用游客态）。
2. 回到「工作台」→ 贴入你的提示词 → 点「开始优化」（`Ctrl / ⌘ + Enter`）→ 右侧看流式结果。
3. 不满意就在「继续迭代」写一句修改意见；想让豆包调用你的提示词库，就去 **设置 → MCP 服务 → 复制配置（含令牌）**。

## 平台

- **Windows**：已实测（Windows 10/11 x64，安装向导 + 免安装 zip）。
- **macOS**：标题栏已按 macOS 红绿灯内嵌适配，尚未构建，等 P6。

## 目录结构

<details>
<summary>展开：v0.3.0 目录结构</summary>

```
v0.3.0/
├─ LICENSE / README.md / README.en.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md
├─ .github/workflows/         ci.yml（类型检查 + 构建）、release.yml（tag → 安装包 + Release）、pages.yml（官网）
├─ scripts/release-notes.mjs  Release 正文生成器（CHANGELOG → 双语正文 + Commits + Full Changelog）
├─ site/                      双语官网（GitHub Pages，中 / EN 切换）
├─ docs/                      README 用真实界面截图
├─ apps/desktop/              Electron 应用（Electron 45 + Vue 3 + TypeScript + Vite）
│  ├─ electron-builder.yml    NSIS 安装向导（PromptDock-Setup-*）+ 便携 zip（PromptDock-*）
│  └─ src/
│     ├─ main/
│     │  ├─ index.ts           主进程：无边框窗口、IPC、MCP 生命周期、单实例、数据目录
│     │  ├─ db.ts              SQLite：history / settings / favorites / templates / contexts / mcp_audit
│     │  ├─ optimize-service.ts  优化 / 迭代任务 + 流式事件 + 落库 + MCP 等待接口
│     │  ├─ mcp/
│     │  │  ├─ server.ts       McpService：127.0.0.1 + Bearer + Host 校验 + 审计 / 回滚
│     │  │  └─ tools.ts        30 个工具 + Resources + Prompts
│     │  ├─ doubao/            豆包网页驱动（WebContentsView + 纯 DOM 脚本 + 选择器表）
│     │  └─ providers/doubao-web.ts
│     ├─ preload/index.ts      contextBridge 白名单 API（含 mcp:*）
│     └─ renderer/src/         Vue 3：App / Workbench / HistoryList / SettingsView / McpPanel + style.css（Apple 风 token）
└─ packages/core/              核心库：类型 / Provider 接口 / 模板 / 变量 / 扩展提示词构造
```

</details>

## 开发

环境：Node ≥ 22.12、pnpm 12（`corepack enable` 后自动匹配）

```bash
pnpm install        # 安装依赖（.npmrc 已配 npmmirror 与 Electron 镜像）
pnpm dev            # 启动 Electron（开发模式）
pnpm typecheck      # 类型检查（主进程 + 渲染层）
pnpm build          # 构建产物到 apps/desktop/out
pnpm dist:win       # 打 Windows 安装向导 + 便携 zip 到 apps/desktop/release
pnpm release:notes  # 本地预演 Release 正文（--tag v0.3.0）
```

> [!TIP]
> 国内网络打包若报 `unable to verify the first certificate`：先设置镜像再打包 ——
> `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`、`ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`、`CSC_IDENTITY_AUTO_DISCOVERY=false`。GitHub Actions 走官方源，不需要这些变量。

## 路线图

一阶段一版本，一版本一文件夹（每个版本文件夹都是完整自包含工程）。

| 版本 | 阶段 | 内容 |
|---|---|---|
| v0.1.0 | P0 脚手架 | 工程骨架、打包、CI、开源文件 |
| v0.2.0 | P1 核心闭环 | 豆包网页内嵌驱动 + 基础优化 / 迭代 / 历史 |
| **v0.3.0** | **P2 双向 MCP** | **本地 MCP 服务（30 工具）+ Apple 风界面 + 双产物 + 官网 + 发布说明自动化（当前）** |
| v0.4.0 | P3 全套工作台 | 模板 / 收藏 / 上下文 / Pro 多轮 / 变量 / 评测界面 |
| v0.5.0 | P4 多能力 | 图像 / 视频（`generate_image` / `generate_video` 落地）+ 可插拔 Provider（豆包网页 / 方舟 / OpenAI 兼容 / Ollama） |
| v1.0.0 | P5 迁移与发布 | 一键导入 PromptOptimizer 数据 + i18n + 公开发布 |
| v1.1.0 | P6 双端 | 豆包桌面客户端 UI 自动化（自愈 + 校准）+ macOS |

## 发布

- 推 `v*` tag → `Release` 工作流：类型检查与构建 → `electron-builder` 出安装向导 `.exe` 与便携 `.zip` → `scripts/release-notes.mjs` 从 CHANGELOG 生成正文 → 创建 GitHub Release（标题 `PromptDock: vX.Y.Z`）。
- 推 `main` → `CI` 跑 `pnpm typecheck` + `pnpm build`；`site/` 有变化时 `Pages` 自动部署官网。
- 想改 Release 文案：只改 `CHANGELOG.md` 里对应版本的三段（Highlights / Changes / Fixes），中英各一行。

## 免责声明

PromptDock 是个人开源项目，与字节跳动 / 豆包官方无关。豆包登录态自动化依赖你本人的登录会话，仅供个人学习与自用；请遵守豆包用户协议，账号风险自担。

## License

[AGPL-3.0-only](./LICENSE)