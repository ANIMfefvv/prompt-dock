import type { ChatMessage, OptimizeMode } from './types'

/**
 * v0.3.0 新增的提示词构造器（全部原创）。
 * 输出约定：需要结构化结果的工具，明确要求模型只输出 JSON（不带代码块标记）；
 * 纯文本改写类工具则要求“只输出结果本身”。
 */

const JSON_ONLY = `输出要求：只输出一个合法的 JSON（不要 Markdown 代码块、不要任何解释文字）。如果无法确定某个字段，填 null 或空数组，不要编造。`

const USER_OPTIMIZER_TAIL = `你是一名资深提示词工程师，负责改写「用户提示词」：保留原意与全部关键信息，补全目标、受众、场景、约束与期望输出格式，去掉口语重复但不画蛇添足。`

const SYSTEM_OPTIMIZER_TAIL = `你是一名资深提示词工程师，负责改写「系统提示词」：明确角色、目标、工作流程、边界与禁止事项、输出格式，消除歧义，不凭空加入无关功能。`

function optimizerBase(mode: OptimizeMode): string {
  return mode === 'basic-system' ? SYSTEM_OPTIMIZER_TAIL : USER_OPTIMIZER_TAIL
}

export interface ConversationTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface ProOptimizeInput {
  /** 一段多轮对话（按时间顺序） */
  messages: ConversationTurn[]
  mode?: OptimizeMode
}

/** Pro 多轮：把一段多轮对话整体优化 */
export function buildProOptimizeMessages(input: ProOptimizeInput): ChatMessage[] {
  const mode = input.mode ?? 'basic-user'
  const system = `${optimizerBase(mode)}

现在给你的是「多轮对话」，你需要逐轮改写，让整段对话上下文连贯、目标一致、每一轮都更清晰具体：
1. 保持轮数、角色顺序不变（user / assistant 一一对应），不要合并或删除轮次。
2. assistant 轮也要改写成更专业、更直接、更符合用户目标的回复。
3. 保留所有专有名词、数字与约束；原文没有的信息用「如未提供请向用户确认」这类表达，不要编造。

${JSON_ONLY}
JSON 结构：[{"role":"user"|"assistant","content":"改写后的文本"}, ...]`
  const user = `【多轮对话（JSON）】\n${JSON.stringify(input.messages, null, 2)}`
  return [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ]
}

export interface EvaluateInput {
  prompt: string
  mode?: OptimizeMode
}

/** 评测一段提示词：输出 JSON（分数 / 维度 / 优点 / 问题 / 改进建议） */
export function buildEvaluateMessages(input: EvaluateInput): ChatMessage[] {
  const mode = input.mode ?? 'basic-user'
  const kind = mode === 'basic-system' ? '系统提示词' : '用户提示词'
  const system = `你是一名严格的提示词评审。请从以下维度评估一段${kind}：clarity（清晰度）、specificity（具体性）、context（背景与受众）、constraints（约束与边界）、output_format（输出格式要求）、robustness（异常与歧义处理）。每个维度 0–10 分。

${JSON_ONLY}
JSON 结构：{"score": 0-10 的总分, "dimensions": {"clarity": 0, "specificity": 0, "context": 0, "constraints": 0, "output_format": 0, "robustness": 0}, "strengths": ["..."], "weaknesses": ["..."], "suggestions": ["可直接执行的改进建议，按优先级排序"]}`
  return [
    { role: 'system', content: system },
    { role: 'user', content: `请评测下面这段${kind}：\n\n${input.prompt}` }
  ]
}

export interface RewriteFromEvaluationInput {
  prompt: string
  evaluation: string
  mode?: OptimizeMode
}

/** 按评测结果改写提示词，只输出新版本文本 */
export function buildRewriteFromEvaluationMessages(input: RewriteFromEvaluationInput): ChatMessage[] {
  const mode = input.mode ?? 'basic-user'
  const system = `${optimizerBase(mode)}

你会收到一段「原文」和它的「评测意见」。请逐条落实评测意见里的问题与建议，输出改写后的新版文本：
1. 保留原文中已经不错的部分与全部关键信息，不要无故重写。
2. 不要输出评测、解释或修改清单。
3. 只输出改写后的正文本身，不要用代码块或引号包裹。`
  return [
    { role: 'system', content: system },
    { role: 'user', content: `【原文】\n${input.prompt}\n\n【评测意见】\n${input.evaluation}\n\n请输出改写后的新版文本。` }
  ]
}

export interface CompareInput {
  a: string
  b: string
  criteria?: string[]
  mode?: OptimizeMode
}

/** 对比两版提示词：输出 JSON（赢家 / 评分 / 理由 / 融合建议） */
export function buildCompareMessages(input: CompareInput): ChatMessage[] {
  const crit =
    input.criteria && input.criteria.length > 0
      ? input.criteria.join('、')
      : 'clarity（清晰度）、specificity（具体性）、context（背景）、constraints（约束）、output_format（输出格式）'
  const system = `你是一名提示词评审，需要客观对比 A、B 两个版本的提示词。评价维度：${crit}。

要求：
1. 逐维度打分（0–10）并各写一句理由，必须引用两版中的具体措辞，不要泛泛而谈。
2. 给出总体赢家：A、B 或 tie（平手）；如果各有所长，也允许建议融合并给出融合思路（不超过 3 条）。
3. 不要因为某版更长就给高分；信息密度与可执行性优先。

${JSON_ONLY}
JSON 结构：{"winner": "A"|"B"|"tie", "scores": {"A": {"clarity": 0, "specificity": 0, "context": 0, "constraints": 0, "output_format": 0}, "B": {同结构}}, "reasons": ["..."], "merge_suggestions": ["..."]}`
  return [
    { role: 'system', content: system },
    { role: 'user', content: `【A 版】\n${input.a}\n\n【B 版】\n${input.b}` }
  ]
}

export interface ExtractVariablesInput {
  prompt: string
}

/** 提取提示词里可以变成变量的部分：输出 JSON */
export function buildExtractVariablesMessages(input: ExtractVariablesInput): ChatMessage[] {
  const system = `你是一名提示词工程师，需要找出这段提示词中「每次使用时可能需要替换」的部分，把它们变成变量。

规则：
1. 优先找具体的对象、数量、时间、地点、受众、语气、篇幅等会随使用场景变化的内容；固定不变的规则与角色设定不要变成变量。
2. 已写成 {{name}} 形式的一律收录，name 保持原样。
3. 新变量名用 snake_case 英文（如 topic、target_audience、word_limit）。
4. 每个变量给出 type（string / number / enum / boolean）、description、以及基于原文的 example（如果原文里有对应值）与 required。

${JSON_ONLY}
JSON 结构：{"variables": [{"name": "topic", "type": "string", "description": "...", "example": "...", "required": true}], "template": "把原提示词里要替换的位置改成 {{name}} 后的完整模板"}`
  return [
    { role: 'system', content: system },
    { role: 'user', content: input.prompt }
  ]
}

export interface GenerateVariableValuesInput {
  prompt: string
  variables: { name: string; description?: string; hint?: string }[] | string[]
  context?: string
}

/** 为变量生成一组合理的值：输出 JSON 对象 */
export function buildGenerateVariableValuesMessages(input: GenerateVariableValuesInput): ChatMessage[] {
  const vars = input.variables.map((v) => (typeof v === 'string' ? { name: v } : v))
  const system = `你是一名提示词工程师。请为给定提示词模板里的每个变量生成一组可直接使用、彼此协调的值。

要求：
1. 每个变量都必须有值；值的类型与变量语义匹配，长度适合直接填入。
2. 所有变量的值要围绕同一个具体场景，互相一致（例如受众是“小学生”时，例子与篇幅也要匹配）。
3. 不要改动模板本身。

${JSON_ONLY}
JSON 结构：{"values": {"变量名": "值", ...}, "scenario": "用一句话说明这组值设定的是什么场景"}`
  const ctx = input.context ? `\n\n【指定场景】\n${input.context}` : ''
  return [
    { role: 'system', content: system },
    { role: 'user', content: `【提示词模板】\n${input.prompt}\n\n【变量列表（JSON）】\n${JSON.stringify(vars)}${ctx}` }
  ]
}

export interface ImagePromptInput {
  text: string
  style?: string
  ratio?: string
  usage?: string
}

/** 图像提示词优化：把一句描述扩成可直接用于文生图模型的提示词 */
export function buildImagePromptMessages(input: ImagePromptInput): ChatMessage[] {
  const extra: string[] = []
  if (input.style) extra.push(`风格：${input.style}`)
  if (input.ratio) extra.push(`画面比例：${input.ratio}`)
  if (input.usage) extra.push(`用途：${input.usage}`)
  const system = `你是一名图像提示词工程师。把用户描述改写成一段可直接用于文生图模型的提示词。

要求：
1. 按「主体 → 动作/姿态 → 环境与背景 → 光线 → 构图与镜头 → 风格与质感」组织成一段自然语言（英文输出为主，关键专有名词可保留原文）。
2. 只描述画面能呈现的东西：不要出现文字、水印、边框等不可控元素，不要写参数或权重语法。
3. 最后另起一行输出：Short version: <不超过 30 个英文词的精简版>。
4. 不要输出其他解释。`
  const user = `【画面描述】\n${input.text}${extra.length ? `\n\n【补充信息】\n${extra.join('；')}` : ''}`
  return [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ]
}

export interface VideoPromptInput {
  text: string
  duration?: number | string
  style?: string
  platform?: string
}

/** 视频提示词优化：生成带镜头、运动、时长、风格描述的视频提示词 */
export function buildVideoPromptMessages(input: VideoPromptInput): ChatMessage[] {
  const extra: string[] = []
  if (input.duration) extra.push(`目标时长：${input.duration} 秒`)
  if (input.style) extra.push(`风格：${input.style}`)
  if (input.platform) extra.push(`投放平台：${input.platform}`)
  const system = `你是一名视频提示词工程师。把用户描述改写成一段可直接用于文生视频模型的提示词。

要求：
1. 按镜头顺序写（若时长允许，分 2–4 个镜头）：每个镜头写明画面主体与动作、景别（远景/中景/近景/特写）、镜头运动（推/拉/摇/移/跟/固定）、光线与氛围、场景环境。
2. 描述主体随时间的连续动作，避免抽象心理、字幕文字、水印、过快的场景切换。
3. 开头先用一句话写整体风格与画幅；最后另起一行输出：Short version: <不超过 35 个英文词的精简版>。
4. 不要输出其他解释。`
  const user = `【视频内容描述】\n${input.text}${extra.length ? `\n\n【补充信息】\n${extra.join('；')}` : ''}`
  return [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ]
}