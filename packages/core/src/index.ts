export const CORE_VERSION = '0.1.0'

export interface PhaseInfo {
  phase: string
  version: string
  title: string
}

export const PHASES: PhaseInfo[] = [
  { phase: 'P0', version: '0.1.0', title: '脚手架' },
  { phase: 'P1', version: '0.2.0', title: '豆包网页驱动 + 核心闭环' },
  { phase: 'P2', version: '0.3.0', title: '双向 MCP' },
  { phase: 'P3', version: '0.4.0', title: '全套工作台' },
  { phase: 'P4', version: '0.5.0', title: '图像 / 视频 + 多后端 Provider' },
  { phase: 'P5', version: '1.0.0', title: 'PromptOptimizer 迁移 + 公开发布' },
  { phase: 'P6', version: '1.1.0', title: '豆包桌面客户端驱动 + macOS 预留' }
]