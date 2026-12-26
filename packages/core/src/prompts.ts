import type { ChatMessage, IterateInput, OptimizeInput, OptimizeMode } from './types'

/**
 * 提示词构造（全部自写，不复制任何第三方模板文本）。
 * 统一约定：只要求模型输出“优化后的最终文本”，不要寒暄与解释，便于直接回填到工作台。
 */

const SYSTEM_PROMPT_OPTIMIZER = `你是一名资深提示词工程师。你的任务是改写用户提供的「系统提示词」（system prompt，用来设定 AI 助手的角色、能力边界与行为规范）。

改写要求：
1. 明确角色定位与目标：AI 是谁、服务谁、最终要交付什么。
2. 写清工作流程与约束：按步骤组织；哪些必须做、哪些不能做；信息不足时怎么处理（先追问还是给默认假设）。
3. 规定输出格式：结构、语气、篇幅、是否需要示例。
4. 语言精炼、条目化，消除歧义与互相矛盾的要求；不要凭空加入用户没提的无关功能。
5. 保留原意：用户给出的专有名词、流程、限制必须保留。

输出要求：只输出改写后的完整系统提示词正文本身，不要任何前言、解释、道歉，也不要用代码块或引号包裹。`

const SYSTEM_PROMPT_USER_OPTIMIZER = `你是一名资深提示词工程师。你的任务是改写用户提供的「用户提示词」（即将发送给 AI 的一段请求），使 AI 更容易给出高质量回答。

改写要求：
1. 保留原意与全部关键信息（对象、数量、限定条件、专有名词一个都不能丢）。
2. 补全缺失的关键上下文：目标、受众、场景、约束条件；对原文中明显含糊处，用“如果……则……”的方式给出合理处理方式，不要编造事实。
3. 明确期望的输出：要什么形式（列表 / 表格 / 步骤 / 文案等）、多长、什么语气、给谁看。
4. 去掉口语重复与无关寒暄，结构清晰（可分点），但不要过度膨胀：能三句话说清的不写三段。
5. 如果原文本身一句话已经很清楚，就在其基础上做最小必要补全，不要画蛇添足。

输出要求：只输出改写后的提示词正文本身（用户可以直接复制去发给 AI），不要任何前言、解释，也不要用代码块或引号包裹。`

const ITERATION_GUIDE = `你正在迭代上一版优化结果。请严格根据用户的修改意见产出新版本文本：
1. 逐条落实修改意见；未提及的部分尽量保持上一版的用词与结构稳定（不要无故重写）。
2. 如果修改意见与上一版存在冲突，以修改意见为准。
3. 只输出新版本文本本身，不要解释你改了什么，不要前言，不要代码块。`

function systemForMode(mode: OptimizeMode): string {
  return mode === 'basic-system' ? SYSTEM_PROMPT_OPTIMIZER : SYSTEM_PROMPT_USER_OPTIMIZER
}

/** 基础优化：把被优化的原文包成一条用户消息 */
export function buildOptimizeMessages(input: OptimizeInput): ChatMessage[] {
  return [
    { role: 'system', content: systemForMode(input.mode) },
    { role: 'user', content: input.text }
  ]
}

/** 迭代：上一版结果 + 修改意见 → 新版本 */
export function buildIterateMessages(input: IterateInput): ChatMessage[] {
  const user = `【上一版结果】\n${input.previous}\n\n【修改意见】\n${input.feedback}\n\n请输出修改后的新版本文本。`
  return [
    { role: 'system', content: `${systemForMode(input.mode)}\n\n${ITERATION_GUIDE}` },
    { role: 'user', content: user }
  ]
}

/**
 * 把多条消息压平成「单段提示词」，用于只有单一输入框的驱动（如豆包网页版）。
 * 约定：system → 以【系统设定】小节放在最前；多条 user/assistant 带说话人标记。
 */
export function flattenMessages(messages: ChatMessage[]): string {
  if (messages.length === 1 && messages[0]?.role === 'user') return messages[0].content
  const parts: string[] = []
  for (const m of messages) {
    if (m.role === 'system') parts.push(`【系统设定】\n${m.content}`)
    else if (m.role === 'user') parts.push(`【用户】\n${m.content}`)
    else parts.push(`【助手】\n${m.content}`)
  }
  const body = parts.join('\n\n')
  if (messages.length > 1) {
    return `${body}\n\n【执行要求】\n请按上方【系统设定】中的规则完成【用户】的请求，直接给出最终结果本身，不要复述规则或解释过程。`
  }
  return body
}