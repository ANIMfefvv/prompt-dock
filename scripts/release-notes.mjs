#!/usr/bin/env node
/**
 * PromptDock 发布说明生成器（Release 工作流在推 v* tag 后调用，也可本地手动跑）
 *
 * 输入：CHANGELOG.md 里 `## [x.y.z]` 段落中的三个英文小节 —— Highlights / Changes / Fixes（每条：一行中文 + 一行英文）
 * 自动补：
 *   - `### Commits`：上一 tag → 本 tag 的每个 commit（短哈希链接到 GitHub + 作者）
 *   - `**Full Changelog**`：compare 链接
 * 不生成「贡献者 / Contributors」段落（按项目要求）。
 *
 * 用法：
 *   node scripts/release-notes.mjs                 # tag 取 GITHUB_REF_NAME 或当前 git 指向的 tag
 *   node scripts/release-notes.mjs --tag v0.3.1 --out release-notes.md
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const argOf = (name, fallback = '') => {
  const i = argv.indexOf(name)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback
}
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

function resolveTag() {
  const fromArg = argOf('--tag')
  if (fromArg) return fromArg
  if (process.env.GITHUB_REF_NAME) return process.env.GITHUB_REF_NAME
  try {
    return git(['describe', '--tags', '--exact-match'])
  } catch {
    console.error('无法确定 tag：请传 --tag vX.Y.Z，或设置 GITHUB_REF_NAME，或在打了 tag 的提交上运行。')
    process.exit(1)
  }
}

function resolveRepo() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY
  try {
    const url = git(['remote', 'get-url', 'origin'])
    const m = url.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/)
    if (m) return `${m[1]}/${m[2]}`
  } catch {
    /* ignore */
  }
  return ''
}

const tag = resolveTag()
const version = tag.replace(/^v/, '')
const repo = resolveRepo()
const outFile = resolve(root, argOf('--out', 'release-notes.md'))

// ---------- 1. 解析 CHANGELOG ----------
const changelogPath = join(root, 'CHANGELOG.md')
if (!existsSync(changelogPath)) {
  console.error('找不到 CHANGELOG.md')
  process.exit(1)
}
const lines = readFileSync(changelogPath, 'utf8').split(/\r?\n/)
const esc = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const start = lines.findIndex((l) => new RegExp(`^##\\s*\\[${esc}\\]`).test(l))
if (start < 0) {
  console.error(`CHANGELOG.md 里找不到 ## [${version}] 段落（tag 是 ${tag}）`)
  process.exit(1)
}
let end = lines.length
for (let i = start + 1; i < lines.length; i++) {
  if (/^##\s/.test(lines[i])) {
    end = i
    break
  }
}
const sectionLines = lines.slice(start + 1, end)

const sections = new Map()
let cur = null
for (const line of sectionLines) {
  const m = line.match(/^###\s+(.+?)\s*$/)
  if (m) {
    cur = m[1]
    sections.set(cur, [])
    continue
  }
  if (cur) sections.get(cur).push(line)
}

const blocks = []
for (const name of ['Highlights', 'Changes', 'Fixes']) {
  const arr = sections.get(name)
  if (!arr) continue
  const body = arr.join('\n').trim()
  if (body) blocks.push(`### ${name}\n\n${body}`)
}
if (blocks.length === 0) {
  console.warn(`[release-notes] 警告：CHANGELOG 的 [${version}] 段落里没有 Highlights / Changes / Fixes 内容`)
}

// ---------- 2. Commits（上一 tag → 本 tag） ----------
let prevTag = ''
try {
  prevTag = git(['describe', '--tags', '--abbrev=0', `${tag}^`])
} catch {
  prevTag = ''
}
const range = prevTag ? `${prevTag}..${tag}` : tag
const SEP = '\x1f'
const REC = '\x1e'
let commits = []
try {
  const raw = git(['log', range, `--pretty=format:%h${SEP}%H${SEP}%s${SEP}%an${SEP}%ae${REC}`])
  commits = raw
    .split(REC)
    .map((s) => s.replace(/^\n+/, '').trim())
    .filter(Boolean)
    .map((rec) => {
      const [short, full, subject, an, ae] = rec.split(SEP)
      return { short, full, subject, an, ae }
    })
} catch (e) {
  console.warn(`[release-notes] 读取 git 提交失败：${e instanceof Error ? e.message : String(e)}`)
}

function authorOf(c) {
  const m = (c.ae || '').match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/)
  const who = m ? m[1] : c.an
  if (repo && /^[A-Za-z0-9-]+$/.test(who)) return `[@${who}](https://github.com/${who})`
  return who
}

const commitLines = commits.map((c) => {
  const link = repo ? `([${c.short}](https://github.com/${repo}/commit/${c.full}))` : `(${c.short})`
  return `- ${c.subject} ${link} by ${authorOf(c)}`
})

// ---------- 3. 拼装 ----------
const parts = []
if (blocks.length) parts.push(blocks.join('\n\n'))
if (commitLines.length) parts.push(`### Commits\n\n${commitLines.join('\n')}`)
if (repo) {
  if (prevTag) parts.push(`**Full Changelog**: https://github.com/${repo}/compare/${prevTag}...${tag}`)
  else parts.push(`**Full Changelog**: https://github.com/${repo}/commits/${tag}`)
}
const body = parts.join('\n\n') + '\n'
writeFileSync(outFile, body, 'utf8')

console.log(`[release-notes] tag=${tag} prev=${prevTag || '(无)'} commits=${commits.length} → ${outFile}`)
console.log('----- preview -----')
console.log(body)