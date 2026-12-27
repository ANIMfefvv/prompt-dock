/**
 * PromptDock v0.3.1 模型中心 · API 服务商预设目录。
 * 统一约定：选服务商 → 填 API Key（Base URL 有默认值可改）→ 拉取模型 / 手动添加模型名 → 在模型选择条里直接选。
 * 协议：OpenAI 兼容（绝大多数）、Anthropic 原生、Gemini 原生。
 */

export type ApiProtocol = 'openai' | 'anthropic' | 'gemini'
export type ProviderGroup = 'domestic' | 'overseas' | 'local'

export interface ProviderPreset {
  id: string
  name: string
  group: ProviderGroup
  protocol: ApiProtocol
  /** 默认接口地址（用户可在设置里改） */
  baseUrl: string
  /** 控制台 / 获取 Key 的入口（可空） */
  keyUrl?: string
  /** 一句话说明（展示在卡片里） */
  hint: string
  /** 预置建议模型：拉取列表失败或服务商不支持模型列表时用来直接选 */
  models: string[]
  /** 是否必须填 Key（本地 Ollama / 自建中转可以不填） */
  requiresKey: boolean
  /** OpenAI 兼容协议的鉴权头：默认 Authorization: Bearer；Azure 用 api-key */
  authHeader?: 'bearer' | 'api-key'
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  // ---------- 国内 ----------
  {
    id: 'ark',
    name: '火山方舟（豆包 API）',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    keyUrl: 'https://console.volcengine.com/ark',
    hint: '字节跳动火山引擎方舟：豆包 / DeepSeek 等。模型名可填模型 ID，或推理接入点 ID（ep-…）。',
    models: ['doubao-seed-1-6-250615', 'doubao-seed-1-6-flash-250715', 'deepseek-v3-1-250821'],
    requiresKey: true
  },
  {
    id: 'deepseek',
    name: 'DeepSeek 开放平台',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    hint: 'DeepSeek 官方 API：deepseek-chat（通用）、deepseek-reasoner（推理）。',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    requiresKey: true
  },
  {
    id: 'moonshot',
    name: 'Kimi 开放平台（月之暗面）',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    keyUrl: 'https://platform.moonshot.cn/console/api-keys',
    hint: 'Moonshot / Kimi 官方 API（OpenAI 兼容）。',
    models: ['kimi-k2-0905-preview', 'moonshot-v1-8k', 'moonshot-v1-32k'],
    requiresKey: true
  },
  {
    id: 'qwen',
    name: '通义千问（阿里云百炼）',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    keyUrl: 'https://bailian.console.aliyun.com/?tab=model#/api-key',
    hint: '阿里云百炼兼容模式：qwen-max / qwen-plus / qwen-turbo 等。',
    models: ['qwen-max', 'qwen-plus', 'qwen-turbo', 'qwen3-coder-plus'],
    requiresKey: true
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    keyUrl: 'https://bigmodel.cn/usercenter/apikeys',
    hint: '智谱开放平台：GLM 系列（OpenAI 兼容）。',
    models: ['glm-4.6', 'glm-4.5-air', 'glm-4-plus'],
    requiresKey: true
  },
  {
    id: 'minimax',
    name: 'MiniMax 开放平台',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://api.minimaxi.com/v1',
    keyUrl: 'https://platform.minimaxi.com/user-center/basic-information/interface-key',
    hint: 'MiniMax 文本模型（OpenAI 兼容）。',
    models: ['MiniMax-M2', 'MiniMax-Text-01'],
    requiresKey: true
  },
  {
    id: 'qianfan',
    name: '百度千帆（文心）',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://qianfan.baidubce.com/v2',
    keyUrl: 'https://console.bce.baidu.com/qianfan/ais/console/apiKey',
    hint: '百度智能云千帆 v2（OpenAI 兼容），用千帆 API Key（bce-v3/…）。',
    models: ['ernie-4.5-turbo-128k', 'ernie-4.0-turbo-8k'],
    requiresKey: true
  },
  {
    id: 'spark',
    name: '讯飞星火',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://spark-api-open.xf-yun.com/v1',
    keyUrl: 'https://console.xfyun.cn/services/cbm',
    hint: '讯飞星火 HTTP 接口（OpenAI 兼容），Key 形如 “APIKey:APISecret”。',
    models: ['generalv3.5', '4.0Ultra', 'lite'],
    requiresKey: true
  },
  {
    id: 'hunyuan',
    name: '腾讯混元',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://api.hunyuan.cloud.tencent.com/v1',
    keyUrl: 'https://console.cloud.tencent.com/hunyuan/api-key',
    hint: '腾讯混元 OpenAI 兼容接口。',
    models: ['hunyuan-turbos-latest', 'hunyuan-large'],
    requiresKey: true
  },
  {
    id: 'stepfun',
    name: '阶跃星辰',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://api.stepfun.com/v1',
    keyUrl: 'https://platform.stepfun.com/interface-key',
    hint: '阶跃星辰开放平台（OpenAI 兼容）：step 系列。',
    models: ['step-2-16k', 'step-1-8k'],
    requiresKey: true
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    hint: '一个 Key 调 DeepSeek / Qwen / GLM 等开源模型（OpenAI 兼容）。',
    models: ['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen3-235B-A22B-Instruct-2507'],
    requiresKey: true
  },
  {
    id: 'modelscope',
    name: '魔搭 ModelScope',
    group: 'domestic',
    protocol: 'openai',
    baseUrl: 'https://api-inference.modelscope.cn/v1',
    keyUrl: 'https://modelscope.cn/my/myaccesstoken',
    hint: '魔搭社区推理 API（OpenAI 兼容），用 ModelScope 访问令牌。',
    models: ['Qwen/Qwen3-235B-A22B-Instruct-2507', 'deepseek-ai/DeepSeek-V3'],
    requiresKey: true
  },

  // ---------- 海外 ----------
  {
    id: 'openai',
    name: 'OpenAI',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    hint: 'OpenAI 官方 API（GPT 系列）。',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'o4-mini'],
    requiresKey: true
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    group: 'overseas',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    hint: 'Anthropic 原生 Messages 协议（x-api-key 鉴权）。',
    models: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-3-7-sonnet-latest'],
    requiresKey: true
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    group: 'overseas',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    keyUrl: 'https://aistudio.google.com/apikey',
    hint: 'Gemini 原生 generateContent / streamGenerateContent 协议。',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
    requiresKey: true
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    keyUrl: 'https://console.x.ai',
    hint: 'xAI Grok 系列（OpenAI 兼容）。',
    models: ['grok-4', 'grok-3', 'grok-3-mini'],
    requiresKey: true
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    hint: 'Mistral 官方 API（OpenAI 兼容）。',
    models: ['mistral-large-latest', 'mistral-small-latest'],
    requiresKey: true
  },
  {
    id: 'groq',
    name: 'Groq',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    hint: 'Groq Cloud：超快的开源模型推理（OpenAI 兼容）。',
    models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b'],
    requiresKey: true
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    hint: '一个 Key 聚合大量模型（OpenAI 兼容）。',
    models: ['openai/gpt-4o', 'anthropic/claude-sonnet-4.5', 'google/gemini-2.5-pro'],
    requiresKey: true
  },
  {
    id: 'together',
    name: 'Together AI',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://api.together.xyz/v1',
    keyUrl: 'https://api.together.ai/settings/api-keys',
    hint: 'Together 推理云（OpenAI 兼容）。',
    models: ['meta-llama/Llama-3.3-70B-Instruct-Turbo', 'deepseek-ai/DeepSeek-V3'],
    requiresKey: true
  },
  {
    id: 'azure',
    name: 'Azure OpenAI',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://YOUR-RESOURCE.openai.azure.com/openai/v1',
    keyUrl: 'https://portal.azure.com',
    hint: '把地址里的 YOUR-RESOURCE 换成你的资源名（…openai.azure.com/openai/v1）；模型名填你的部署名（deployment）。鉴权头用 api-key。',
    models: ['gpt-4o'],
    requiresKey: true,
    authHeader: 'api-key'
  },
  {
    id: 'github',
    name: 'GitHub Models',
    group: 'overseas',
    protocol: 'openai',
    baseUrl: 'https://models.github.ai/inference',
    keyUrl: 'https://github.com/settings/tokens',
    hint: '用 GitHub 个人访问令牌（PAT，需 models:read 权限）直接调 OpenAI / Meta 等模型。',
    models: ['openai/gpt-4.1', 'openai/gpt-4o-mini'],
    requiresKey: true
  },

  // ---------- 本地 / 自定义 ----------
  {
    id: 'ollama',
    name: 'Ollama（本机）',
    group: 'local',
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:11434/v1',
    hint: '本机 Ollama 的 OpenAI 兼容接口，通常不需要 Key（可留空）。',
    models: ['qwen3:8b', 'llama3.2:3b'],
    requiresKey: false
  },
  {
    id: 'custom',
    name: '自定义（OpenAI 兼容）',
    group: 'local',
    protocol: 'openai',
    baseUrl: '',
    hint: '任意 OpenAI 兼容接口：vLLM、LM Studio、One API、中转站、自建网关…（需填 Base URL，Key 可留空）。',
    models: [],
    requiresKey: false
  }
]

export const GROUP_LABEL: Record<ProviderGroup, string> = {
  domestic: '国内服务商',
  overseas: '海外服务商',
  local: '本地 / 自定义'
}

export function getPreset(id: string): ProviderPreset | undefined {
  return PROVIDER_PRESETS.find((p) => p.id === id)
}