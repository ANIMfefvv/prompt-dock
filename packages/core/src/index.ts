export * from './types'
export * from './prompts'
export * from './templates'
export * from './variables'
export * from './extended-prompts'

export const CORE_VERSION = '0.3.2'

/** 版本 → 阶段路线（渲染层与外层 README 共用同一份事实） */
export interface PhaseInfo {
  version: string
  phase: string
  title: string
}

export const PHASES: PhaseInfo[] = [
  { version: 'v0.1.0', phase: 'P0', title: '脚手架（工程骨架 / 打包 / CI / 开源文件）' },
  { version: 'v0.2.0', phase: 'P1', title: '豆包网页驱动 + 核心闭环（优化 / 迭代 / 历史）' },
  { version: 'v0.3.0', phase: 'P2', title: '双向 MCP（本地 HTTP MCP 服务 ↔ 豆包连接器）' },
  { version: 'v0.3.1', phase: 'P2.1', title: '模型中心（豆包账号模型 + 多服务商 API）+ 首页功能入口 / 模板 / 收藏 / 项目切换' },
  { version: 'v0.3.2', phase: 'P2.1', title: '豆包账号通道打磨：用完自动删豆包侧会话记录 + 登录后真实生成实测' },
  { version: 'v0.4.0', phase: 'P3', title: '全套工作台（模板 / Pro / 变量 / 评测 / 收藏 / 上下文）' },
  { version: 'v0.5.0', phase: 'P4', title: '图像 / 视频 + 可插拔 Provider（Ark / OpenAI 兼容 / Ollama）' },
  { version: 'v1.0.0', phase: 'P5', title: 'PromptOptimizer 迁移 + i18n + 公开发布' },
  { version: 'v1.1.0', phase: 'P6', title: '豆包桌面客户端 UI 自动化 + macOS 预留' }
]