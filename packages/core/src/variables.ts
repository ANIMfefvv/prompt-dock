/**
 * 模板变量：{{name}} 形式的占位符提取与填充（纯函数，无依赖）。
 */

// 变量名支持中文等任意 Unicode 字母/数字（例如 {{文体}}、{{目标读者}}、{{topic}}）
const VAR_RE = /\{\{\s*([\p{L}_][\p{L}\p{N}_\-.]*)\s*\}\}/gu

/** 按出现顺序提取去重后的变量名 */
export function extractVariables(text: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const m of String(text ?? '').matchAll(VAR_RE)) {
    const name = m[1] as string
    if (!seen.has(name)) {
      seen.add(name)
      out.push(name)
    }
  }
  return out
}

export interface FillResult {
  text: string
  /** 模板里有、但 values 没提供的变量名 */
  missing: string[]
}

/** 把 {{name}} 替换成 values[name]（字符串化）；未提供的保持原样并记入 missing */
export function fillTemplate(text: string, values?: Record<string, unknown> | null): FillResult {
  const missing: string[] = []
  const src = String(text ?? '')
  const vals = values ?? {}
  const out = src.replace(VAR_RE, (whole, rawName: string) => {
    const name = rawName
    if (Object.prototype.hasOwnProperty.call(vals, name) && vals[name] !== undefined && vals[name] !== null) {
      const v = vals[name]
      return typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : JSON.stringify(v)
    }
    if (!missing.includes(name)) missing.push(name)
    return whole
  })
  return { text: out, missing }
}