<div align="center">

# PromptDock · 提示坞

**与豆包双向互通的 Prompt 工作台**：直接用豆包账号里的 21 个模型（消耗你的个人账号额度，免 API Key），也能接入任意 API 服务商；还可以把 PromptDock 的 30 个工具交给豆包或任意 MCP 客户端调用。

[![Release](https://img.shields.io/github/v/release/ANIMfefvv/prompt-dock?style=flat-square&label=release&color=0071e3)](https://github.com/ANIMfefvv/prompt-dock/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/ANIMfefvv/prompt-dock/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/ANIMfefvv/prompt-dock/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only-lightgrey?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-1d1d1f?style=flat-square)](#平台)
[![Electron](https://img.shields.io/badge/Electron-45-2b2e33?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)

[**下载 v0.3.2**](https://github.com/ANIMfefvv/prompt-dock/releases/latest) · [官网（中 / EN）](https://animfefvv.github.io/prompt-dock/) · [MCP 接入](#mcp-接入3-步) · [路线图](#路线图) · [English](./README.en.md)

<img src="./docs/screenshot-workbench.png" alt="PromptDock v0.3.2 工作台：顶部 8 个常用功能入口，中间输入提示词与模型条，右侧结果，下方模板库与收藏" width="920" />

<sub>v0.3.2 真实界面 · 浅色为主，跟随系统自动切换深色 · 8 个常用功能入口 + 模板库 / 收藏 + 输入框底部的模型条</sub>

</div>

---

## 这是什么

PromptDock 是一个本地桌面端 Prompt 工作台，三个方向都能干：

| 方向 | 含义 | 状态 |
|---|---|---|
| 豆包账号 → 你的模型 | 模型条里直接选豆包账号内的 21 个模型 + 推理强度，消耗你自己的豆包个人账号额度，不填 API Key | ✅ v0.3.1 |
| 任意 API → 你的模型 | 内置 24 家服务商预设（国内 12 / 海外 10 / 本地 2）+ 自定义 OpenAI 兼容接口，填 Key 即可拉取模型并选用 | ✅ v0.3.1 |
| 你 → 豆包的工具 | 内置本地 MCP 服务（30 个工具），豆包 / Cursor / Claude Code 等 MCP 客户端直接调用「优化 / 模板 / 收藏 / 历史 / 上下文 / 评测」 | ✅ v0.3.0 |

- 当前版本：**v0.3.2 · P2.1 模型中心**（v0.1.0 脚手架 → v0.2.0 核心闭环 → v0.3.0 MCP + 新界面 → v0.3.1 模型中心 + 首页功能入口 → v0.3.2 用完自动删豆包会话）
- 许可证：AGPL-3.0-only ｜ 平台：Windows 10/11 x64 ｜ 数据只在本机（`%APPDATA%\promptdock`）

## v0.3.2 有什么

- **用完自动删豆包会话（v0.3.2 新增）**：每次豆包账号任务结束（成功 / 失败 / 取消都算），PromptDock 自动调用豆包「删除对话」的同一个接口，把这次在豆包侧新建的那条会话删掉 —— **豆包聊天列表不再越堆越多**；PromptDock 自己的历史记录照常保留。只删本次新建的会话，复用旧会话（关闭「每次新建对话」）时不删；删除失败不影响结果，下次任务结束时自动补删；可在 **设置 → 豆包网页驱动 → 用完自动删豆包会话** 关闭。
- **豆包账号模型真实生成已实测（v0.3.2）**：扫码登录后刷新出 21 个模型；「豆包 2.2 Turbo」约 20.6 秒、「DeepSeek V4.1 Flash + 推理强度 低」约 42.2 秒，均真实流式出结果，页面模型胶囊同步显示所选模型与推理强度。
- **模型中心**：工作台输入框下方新增**模型条**，弹层里直接选豆包账号内的 **21 个模型**（自动 / 豆包 2.2 Turbo / DeepSeek V4.1 Flash / 豆包 2.1 Lite & Pro / Kimi K3.2 & K3.1 / Qwen 4 & 3.8 / GLM 5.4 & 5.3 / MiniMax M4 / MiMo V2.6 / Step 5，带倍率与限时标签），还能调**推理强度**（自动 / 低 / 中 / 高）—— 走你自己的豆包账号额度，不需要 API Key。
- **24 家 API 服务商随便接**：模型中心里按「全部 / 国内 / 海外 / 本地·自定义」分组列出 —— 国内 12（火山方舟 / DeepSeek / 月之暗面 / 通义千问 / 智谱 / MiniMax / 百度千帆 / 讯飞星火 / 腾讯混元 / 阶跃星辰 / 硅基流动 / 魔搭）、海外 10（OpenAI / Anthropic / Gemini / xAI / Mistral / Groq / OpenRouter / Together / Azure OpenAI / GitHub Models）、本地 2（Ollama / 自定义 OpenAI 兼容接口）；填 Key → 「保存并拉取」→ 测试连通 → 在模型条里直接用。Key 用系统加密（Windows DPAPI）存在本机，界面只显示后 4 位。
- **首页不再空**：顶部新增 **8 个常用功能入口**（优化提示词 / 系统提示词 / 迭代优化 / 评测打分 / 对比两版 / 提取变量 / 图像提示词 / 视频提示词），加上示例提示词、**模板库（20 个内置）与「我的收藏」面板**、模板变量弹窗；结果区支持一键「收藏」「存为模板」。
- **项目（上下文）切换**：侧边栏顶部可新建 / 切换项目，历史记录按项目隔离；旧历史自动归入默认项目。
- **MCP 与界面打磨照旧**：30 个工具与 MCP 面板、审计回滚保持 v0.3.0 的能力，界面沿用同一套 Apple 风设计变量，浅色 / 深色自动适配。

### 界面一览

| 模型条（选模型 / 推理强度） | 设置 → 模型中心（豆包账号 + 24 家 API） |
|---|---|
| <img src="./docs/screenshot-model-bar.png" alt="模型条弹层：豆包账号 21 个模型（带倍率标签）" width="440" /> | <img src="./docs/screenshot-settings.png" alt="设置页模型中心：豆包账号卡片、推理强度、21 个模型胶囊与 API 模型入口" width="440" /> |
| 点「模型」条弹出：豆包账号 21 个模型（自动 / 豆包 / DeepSeek / Kimi / Qwen / GLM / MiniMax / MiMo / Step）+ 推理强度（自动 / 低 / 中 / 高）+ 你接入的 API 模型 | 豆包账号：登录状态、当前模型、推理强度、21 个模型胶囊；下方是 API 模型接入 |

<img src="./docs/screenshot-model-center.png" alt="模型中心 API 服务商列表：国内 12 / 海外 10 / 本地 2" width="920" />

<sub>API 模型：24 家服务商预制（国内 / 海外 / 本地·自定义），点开任一服务商填 Key → 保存并拉取 → 测试 → 在模型条里直接选</sub>

| MCP 服务面板 | MCP 调用日志 |
|---|---|
| <img src="./docs/screenshot-mcp.png" alt="MCP 服务面板：开关、接入地址、端口、访问令牌、客户端配置" width="440" /> | <img src="./docs/screenshot-mcp-audit.png" alt="MCP 调用日志：每次调用都记录，写操作可回滚" width="440" /> |
| 接入地址 / 端口 / 令牌 / 一键复制的客户端配置 | 调用日志：写操作带快照，可一键回滚 |

## 能力一览

| | 能力 | 说明 |
|---|---|---|
| 🔌 | **豆包连接** | 点右上角「豆包未连接」胶囊，窗口底部内嵌豆包网页（`WebContentsView` + 持久化分区 `persist:doubao`）。登录一次长期免登录 |
| 🎛 | **模型条** | 输入框底部的「模型」条：豆包账号模型（21 个 + 推理强度）/ 已接入的 API 模型，随时切换，工作台与 MCP 工具共用同一套选择 |
| 🧠 | **豆包账号模型** | 直接点选豆包工作模式里的模型，走你自己的豆包个人账号额度；默认「自动（小额免费）」不触碰模型菜单，行为同 v0.3.0 |
| 🧹 | **用完自动删豆包会话** | 豆包账号任务结束自动删掉这次在豆包侧新建的会话（豆包「删除对话」同一接口），豆包聊天列表不留一堆「新对话」；PromptDock 历史照常保留；可在设置里关闭 |
| 🔑 | **API 服务商** | 24 家预设 + 自定义 OpenAI 兼容接口（OpenAI 兼容 / Anthropic 原生 / Gemini 原生三类协议）；Key 系统加密保存，界面只显示后 4 位 |
| ✍️ | **优化** | 贴提示词 → 选「用户提示词 / 系统提示词」→「开始优化」（或 `Ctrl / ⌘ + Enter`）→ 流式出结果 → 一键复制 |
| 🔁 | **迭代** | 对结果写一句修改意见 → 出下一版，历史按 `parent_id` 保留版本链 |
| 🧪 | **评测 / 对比 / 提取变量 / 图像与视频提示词** | 顶部 8 个常用功能入口直达；评测结果一键「按这份评测改写一版」 |
| 🗂 | **历史与项目** | 每次任务落在本机 SQLite（`%APPDATA%\promptdock\promptdock.sqlite`）；历史按项目隔离，可点开、可删除 |
| 🧩 | **模板与收藏** | 20 个原创内置模板（内置不可改删）+ 我的收藏：工作台下方点一张卡片即填入；支持 `{{变量}}` 弹窗填写；结果区可「收藏」「存为模板」 |
| 🔗 | **MCP 服务** | 30 个工具见下方「MCP 接入」；令牌 / 端口 / 开关在设置页管理；另有 MCP Resources 与 Prompts |
| 🛡 | **审计与回滚** | MCP 写操作的快照存入 `mcp_audit`，在调用日志里点「回滚」即可撤销 |
| ⚙️ | **设置与自检** | 模型中心、当前模型后端、豆包网页驱动（驱动自检逐项显示命中的选择器）、选择器表 `selectors.json`（可编辑热更新）、MCP 服务、默认选项、数据目录 |
| ⏹ | **可取消** | 生成中点「取消生成」会点豆包页面的停止按钮，已生成的部分保留在历史里 |

> [!IMPORTANT]
> **豆包账号里的具体模型需要先登录**：在内嵌的豆包窗口登录一次（扫码 / 手机号）后，才能选 21 个模型里的具体项并生成回复；游客态选具体模型会被豆包重置，PromptDock 会在约 10 秒内提示你登录（而不是干等超时）。默认的「自动（小额免费）」在登录后与 v0.3.0 行为一致。

> [!WARNING]
> 现阶段边界：只在 Windows 上验证过；安装包未签名（SmartScreen 会提示「未知发布者」，点「更多信息 → 仍要运行」即可）；`generate_image` / `generate_video` 两个 MCP 工具是 v0.5.0 的占位（返回明确提示）；**API 服务商链路是用本地 mock 的 OpenAI 兼容服务验证的，没有用真实 Key 逐家实测**；豆包账号里选具体模型依赖内嵌网页的模型菜单结构（工作模式），「用完自动删豆包会话」依赖豆包网页的删除会话接口，豆包改版后可能需要更新选择器表 `selectors.json` / 该接口；没测登录后的超长会话稳定性。

安全基线：`contextIsolation` / `sandbox` / 无 Node / 新窗与跨源导航拦截 / 渲染层 CSP；内嵌的豆包远程页面不挂 preload、没有任何 Electron 权限。MCP 服务只绑定 `127.0.0.1`，校验 `Host` 头与 Bearer 令牌（恒定时间比较），拒绝非本机来源。API Key 用 Electron `safeStorage`（Windows 下为 DPAPI）加密存储。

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
   - `optimize_prompt` `{ "text": "帮我写一个关于春天的小学作文" }` → 返回优化结果与 `historyId`（用你在模型条里选中的模型）
   - `optimize_prompt` `{ "template": "builtin:writing-polish", "variables": { "文体": "朋友圈", "目标读者": "客户", "语气": "轻松", "篇幅": "120", "原文": "……" } }`
   - `list_models`（会列出豆包账号模型与已接入的 API 模型）/ `list_templates` / `search_favorites` / `list_history` / `get_status`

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

到 [Releases](https://github.com/ANIMfefvv/prompt-dock/releases/latest) 下载 `v0.3.2` 的任意一种：

| 文件 | 形态 | 用法 |
|---|---|---|
| `PromptDock-Setup-0.3.2-win-x64.exe` | 安装向导（NSIS） | 双击安装，可选安装目录，自动创建桌面 / 开始菜单快捷方式，可在「应用和功能」里卸载 |
| `PromptDock-0.3.2-win-x64.zip` | 免安装绿色版 | 解压到任意目录，双击 `PromptDock.exe` 即可运行（数据同样在 `%APPDATA%\promptdock`） |

> 首次打开若遇到 SmartScreen 提示：点「更多信息 → 仍要运行」。

### 快速上手（4 步）

1. 启动 PromptDock，点右上角「豆包未连接」→ 窗口底部出现豆包网页 → 用自己的豆包账号登录一次（扫码 / 手机号）。
2. 点输入框底部的「模型」条，选一个豆包账号模型（例如 豆包 2.2 Turbo / DeepSeek V4.1 Flash）与推理强度；或者去 **设置 → 模型中心 → API 模型** 填一家服务商的 Key 并「保存并拉取」。
3. 回到「工作台」：点顶部任意一个常用功能入口（或直接）贴入提示词 → 点「开始优化」（`Ctrl / ⌘ + Enter`）→ 右侧看流式结果；不满意就在「继续迭代」写一句修改意见。
4. 想让豆包调用你的提示词库，就去 **设置 → MCP 服务 → 复制配置（含令牌）**。

## 平台

- **Windows**：已实测（Windows 10/11 x64，安装向导 + 免安装 zip）。
- **macOS**：标题栏已按 macOS 红绿灯内嵌适配，尚未构建，等 P6。

## 目录结构

<details>
<summary>展开：v0.3.2 目录结构</summary>

```
v0.3.2/
├─ LICENSE / README.md / README.en.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md
├─ .github/workflows/         ci.yml（类型检查 + 构建）、release.yml（tag → 安装包 + Release）、pages.yml（官网）
├─ scripts/release-notes.mjs  Release 正文生成器（CHANGELOG → 双语正文 + Commits + Full Changelog）
├─ site/                      双语官网（GitHub Pages，中 / EN 切换）
├─ docs/                      README 用真实界面截图
├─ apps/desktop/              Electron 应用（Electron 45 + Vue 3 + TypeScript + Vite）
│  ├─ electron-builder.yml    NSIS 安装向导（PromptDock-Setup-*）+ 便携 zip（PromptDock-*）
│  └─ src/
│     ├─ main/
│     │  ├─ index.ts           主进程：无边框窗口、IPC（optimize / history / settings / models / providers / contexts / templates / favorites / mcp）、MCP 生命周期
│     │  ├─ db.ts              SQLite：history / settings / favorites / templates / contexts / mcp_audit
│     │  ├─ optimize-service.ts  任务（优化 / 迭代 / 评测 / 改写 / 对比 / 提取变量 / 图像视频提示词）+ 流式事件 + 落库
│     │  ├─ providers/
│     │  │  ├─ catalog.ts      24 家服务商预设（国内 12 / 海外 10 / 本地 2）
│     │  │  ├─ api-client.ts   OpenAI 兼容 / Anthropic 原生 / Gemini 原生 客户端（流式 + 拉模型 + 测试）
│     │  │  ├─ router.ts       模型路由统一层：doubao:<模型> 或 api:<服务商>:<模型>，Key 加密存取
│     │  │  └─ doubao-web.ts   豆包网页 Provider（默认自动 / 指定模型 / 推理强度）
│     │  ├─ doubao/            豆包网页驱动（WebContentsView + 纯 DOM 脚本 + CDP 输入 + 选择器表）
│     │  ├─ mcp/
│     │  │  ├─ server.ts       McpService：127.0.0.1 + Bearer + Host 校验 + 审计 / 回滚
│     │  │  └─ tools.ts        30 个工具 + Resources + Prompts
│     ├─ preload/index.ts      contextBridge 白名单 API（含 models:* / providers:* / contexts:* / templates:* / favorites:*）
│     └─ renderer/src/         Vue 3：App / Workbench / ModelCenter / HistoryList / SettingsView / McpPanel + style.css
└─ packages/core/              核心库：类型 / Provider 接口 / 模板 / 变量 / 扩展提示词构造 / 阶段路线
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
pnpm release:notes  # 本地预演 Release 正文（--tag v0.3.2）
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
| v0.3.0 | P2 双向 MCP | 本地 MCP 服务（30 工具）+ Apple 风界面 + 双产物 + 官网 + 发布说明自动化 |
| v0.3.1 | P2.1 模型中心 | 模型条 + 模型中心（豆包账号 21 个模型 + 24 家 API 服务商）+ 首页 8 个功能入口 + 模板与收藏面板 + 项目切换 |
| **v0.3.2** | **P2.1 模型中心 · 打磨** | **用完自动删豆包侧会话记录（不再堆「新对话」）+ 登录后真实生成实测（当前）** |
| v0.4.0 | P3 全套工作台 | 模板 / 收藏 / 上下文 / 多轮 / 变量 / 评测界面补齐（Pro 多轮、跨项目检索等） |
| v0.5.0 | P4 多能力 | 图像 / 视频（`generate_image` / `generate_video` 落地）+ 更多 Provider 能力 |
| v1.0.0 | P5 迁移与发布 | 一键导入 PromptOptimizer 数据 + i18n + 公开发布 |
| v1.1.0 | P6 双端 | 豆包桌面客户端 UI 自动化（自愈 + 校准）+ macOS |

## 发布

- 推 `v*` tag → `Release` 工作流：类型检查与构建 → `electron-builder` 出安装向导 `.exe` 与便携 `.zip` → `scripts/release-notes.mjs` 从 CHANGELOG 生成正文 → 创建 GitHub Release（标题 `PromptDock: vX.Y.Z`）。
- 推 `main` → `CI` 跑 `pnpm typecheck` + `pnpm build`；`site/` 有变化时 `Pages` 自动部署官网。
- 想改 Release 文案：只改 `CHANGELOG.md` 里对应版本的三段（Highlights / Changes / Fixes），中英各一行。

## 免责声明

PromptDock 是个人开源项目，与字节跳动 / 豆包官方无关。豆包登录态（含工作模式模型菜单、删除会话）自动化走的是豆包网页自身的能力，依赖你本人的登录会话与账号额度，仅供个人学习与自用；请遵守豆包用户协议，账号风险自担。

## License

[AGPL-3.0-only](./LICENSE)