# Security Policy

## Supported versions / 受支持版本

| 版本 | 是否接收安全修复 |
|---|---|
| 最新 release（当前 v0.1.0） | ✅ |
| 更早版本 | ❌ |

## Reporting a vulnerability / 报告漏洞

- 请**不要**在公开 Issue 里写漏洞细节。
- 请使用 GitHub 仓库的 **Security → Report a vulnerability**（Private vulnerability reporting）提交。
- 一般 48 小时内回执，7 天内给出处理计划。

## Scope / 范围

在范围内：
- Electron 主进程 / preload / IPC 的越权、任意文件读写、命令注入
- MCP Server（127.0.0.1 + Bearer 令牌）的认证绕过或未授权访问
- 豆包页面自动化中的敏感信息泄露（Cookie / 登录态 / 聊天内容）
- 依赖包带来的已知高危漏洞

不在范围内：
- 豆包网页改版导致自动化失效（属功能问题，请开普通 Issue）
- 需要攻击者已经控制本机管理员权限的攻击场景
- 用户自己把 MCP 端口/令牌暴露到公网导致的后果

## 设计说明（给报告者参考）

- 渲染层：`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；preload 只暴露白名单 API。
- 豆包网页是远程内容：不允许给它任何 Electron 权限，只做纯 DOM 自动化。
- MCP Server 只绑定 `127.0.0.1`，要求 Bearer 令牌，校验 Host 头。
- 所有 MCP 写入调用有审计日志，写前有快照，可回滚。