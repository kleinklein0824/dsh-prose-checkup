#!/usr/bin/env node
/**
 * Legacy six-case smoke loop: offline contract/scorer self-check plus an
 * opt-in real-model check. The full 12-case evaluation lives in
 * eval/run-eval.mjs; this file and its fixtures are kept so older saved
 * reports and the short smoke loop stay reproducible.
 *
 * `--offline` is the default and is fully deterministic without network or
 * credentials. `--real` spends a model request per case only when explicitly
 * requested. `--replay` rescores a saved real report with the current local
 * scorer. Reports never store credentials.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildBrief, VERSION } from '../lib/core.js'
import { scoreResponse } from './scorer.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const CASES_PATH = path.join(here, 'smoke-cases.json')

export function loadCases(filename = CASES_PATH) {
  const parsed = JSON.parse(fs.readFileSync(filename, 'utf8'))
  if (!parsed || parsed.schema !== 1 || !Array.isArray(parsed.cases) || parsed.cases.length === 0) {
    throw new Error('eval/smoke-cases.json must contain schema: 1 and a non-empty cases array')
  }
  const ids = new Set()
  for (const item of parsed.cases) {
    if (!item || typeof item.id !== 'string' || !item.id) throw new Error('every eval case needs an id')
    if (ids.has(item.id)) throw new Error(`duplicate eval case id: ${item.id}`)
    ids.add(item.id)
  }
  return parsed.cases
}

/**
 * Check the generated prompt, not a model's prose. This makes the offline
 * pass/fail independent of any external service.
 */
export function promptChecks(caseDef, brief) {
  const prompt = brief?.prompt || ''
  const checks = []
  const add = (name, ok) => checks.push({ name, ok: Boolean(ok) })
  const end = prompt.match(/\n<([a-z][a-z0-9_]*)>\n([\s\S]*)\n<\/\1>$/)
  const tag = end?.[1]
  add('buildBrief ok', brief?.ok === true)
  add('names the bundled Skill', /zh-de-ai-writing Skill/.test(prompt))
  add('demands final body only', prompt.includes('只输出改写后的正文'))
  add('forbids trailing audit notes', prompt.includes('不要加标题、前言、说明、免责声明、事实核查、依据缺口、置信度、改写说明'))
  add('keeps the exact input', Boolean(end) && end[2] === caseDef.input && prompt.endsWith(`<${tag}>\n${caseDef.input}\n</${tag}>`))
  add(
    'isolates the source with a boundary instruction',
    Boolean(tag) && prompt.includes(`仅处理 <${tag}> 与 </${tag}> 标签内的待改文本`) && !caseDef.input.toLowerCase().includes(tag),
  )
  add('forbids invented facts', prompt.includes('不补造原文没有的数据、案例、例子、引语、细节、因果或立场'))
  return checks
}

function hasFailedChecks(score) {
  return Array.isArray(score?.checks) && score.checks.some((check) => !check.ok)
}

export function runOffline(cases = loadCases()) {
  const results = cases.map((caseDef) => {
    const level = caseDef.level || 'standard'
    const first = buildBrief(caseDef.input, level)
    const second = buildBrief(caseDef.input, level)
    const prompt = promptChecks(caseDef, first)
    const promptOk = prompt.every((check) => check.ok)
    const deterministic = JSON.stringify(first) === JSON.stringify(second)
    const sampleScore = scoreResponse(caseDef, first.ok ? caseDef.sampleOutput : '')
    const auditScore = scoreResponse(caseDef, `${caseDef.sampleOutput}\n\n依据缺口：原文没有给出这些数据。`)
    const firstRequired = caseDef.checks?.mustInclude?.[0]
    const missingScore = firstRequired
      ? scoreResponse(caseDef, caseDef.sampleOutput.replaceAll(firstRequired, ''))
      : { ok: false }
    // These mutations prove that the local scorer rejects a process note and
    // a dropped required fact instead of rubber-stamping the bundled sample.
    const guards = {
      rejectsAuditTail: auditScore.ok === false && hasFailedChecks(auditScore),
      rejectsMissingFact: missingScore.ok === false && hasFailedChecks(missingScore),
    }
    return {
      id: caseDef.id,
      title: caseDef.title,
      level,
      ok: promptOk && deterministic && sampleScore.ok && guards.rejectsAuditTail && guards.rejectsMissingFact,
      promptChecks: prompt,
      deterministic,
      sampleScore,
      guards,
    }
  })
  const summary = {
    cases: results.length,
    passed: results.filter((item) => item.ok).length,
    promptPassed: results.filter((item) => item.promptChecks.every((check) => check.ok)).length,
    samplesPassed: results.filter((item) => item.sampleScore.ok).length,
    guardsPassed: results.filter((item) => item.guards.rejectsAuditTail && item.guards.rejectsMissingFact).length,
  }
  return {
    schema: 1,
    mode: 'offline',
    pluginVersion: VERSION,
    generatedAt: new Date().toISOString(),
    ok: summary.passed === summary.cases,
    summary,
    results,
  }
}

export function resolveLiveConfig(env = process.env) {
  const apiKey = env.PROSE_EVAL_API_KEY || env.DEEPSEEK_API_KEY || ''
  if (!apiKey) {
    return {
      ok: false,
      error: '缺少 DEEPSEEK_API_KEY（或 PROSE_EVAL_API_KEY）。真实模型评测只在显式传入 --real 时运行并产生费用；CI 只跑离线模式。',
    }
  }
  return {
    ok: true,
    apiKey,
    model: env.PROSE_EVAL_MODEL || 'deepseek-chat',
    baseUrl: env.PROSE_EVAL_BASE_URL || 'https://api.deepseek.com',
    timeoutMs: Number(env.PROSE_EVAL_TIMEOUT_MS || 120000),
  }
}

function chatCompletionsUrl(baseUrl) {
  const trimmed = String(baseUrl || 'https://api.deepseek.com').replace(/\/+$/u, '')
  return /\/chat\/completions$/u.test(trimmed) ? trimmed : `${trimmed}/chat/completions`
}

function messageText(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .filter((part) => part && typeof part === 'object' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('')
  }
  return ''
}

export async function requestRewrite(config, prompt, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(chatCompletionsUrl(config.baseUrl), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      'content-type': 'application/json',
      'user-agent': `dsh-prose-checkup-eval/${VERSION}`,
    },
    body: JSON.stringify({
      model: config.model || 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
      stream: false,
    }),
    signal: AbortSignal.timeout(Number(config.timeoutMs) || 120000),
  })
  const raw = await response.text()
  if (!response.ok) {
    throw new Error(`model endpoint returned HTTP ${response.status}: ${raw.slice(0, 300)}`)
  }
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    throw new Error('model endpoint returned non-JSON content')
  }
  const content = payload?.choices?.[0]?.message?.content
  const text = messageText(content)
  if (!text.trim()) throw new Error('model response has no textual message content')
  return text
}

/**
 * Run the same prompt assembly the plugin uses, but only on explicit demand.
 * No retries are made: every request can cost money and is reported per case.
 */
export async function runReal({
  cases = loadCases(),
  apiKey,
  model = 'deepseek-chat',
  baseUrl = 'https://api.deepseek.com',
  timeoutMs = 120000,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!apiKey) throw new Error('runReal requires an API key supplied by the caller')
  const config = { apiKey, model, baseUrl, timeoutMs }
  const results = []
  for (const caseDef of cases) {
    const level = caseDef.level || 'standard'
    const brief = buildBrief(caseDef.input, level)
    const prompt = promptChecks(caseDef, brief)
    if (!brief.ok) {
      results.push({ id: caseDef.id, title: caseDef.title, ok: false, error: 'buildBrief failed', promptChecks: prompt })
      continue
    }
    try {
      const output = await requestRewrite(config, brief.prompt, fetchImpl)
      const score = scoreResponse(caseDef, output)
      results.push({
        id: caseDef.id,
        title: caseDef.title,
        level,
        ok: prompt.every((check) => check.ok) && score.ok,
        output,
        score,
        promptChecks: prompt,
      })
    } catch (error) {
      results.push({
        id: caseDef.id,
        title: caseDef.title,
        level,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        promptChecks: prompt,
      })
    }
  }
  const summary = {
    cases: results.length,
    passed: results.filter((item) => item.ok).length,
    failed: results.filter((item) => !item.ok && !item.error).length,
    errors: results.filter((item) => item.error).length,
  }
  return {
    schema: 1,
    mode: 'real',
    pluginVersion: VERSION,
    model,
    generatedAt: new Date().toISOString(),
    ok: summary.passed === summary.cases,
    summary,
    results,
  }
}

/**
 * Rescore saved raw model outputs without any network access. Useful after
 * changing a guardrail, and the only intended way to reuse a paid run.
 */
export function replayReport(report, cases = loadCases()) {
  if (!report || !Array.isArray(report.results)) throw new Error('replay expects a report produced by eval/run.mjs')
  const byId = new Map(cases.map((item) => [item.id, item]))
  const results = report.results.map((saved) => {
    const caseDef = byId.get(saved.id)
    if (!caseDef) return { id: saved.id, ok: false, error: 'case no longer exists in eval/cases.json' }
    if (typeof saved.output !== 'string') {
      return { id: saved.id, title: caseDef.title, ok: false, error: saved.error || 'saved report has no raw output' }
    }
    const score = scoreResponse(caseDef, saved.output)
    return { id: saved.id, title: caseDef.title, level: caseDef.level || 'standard', ok: score.ok, output: saved.output, score }
  })
  const summary = {
    cases: results.length,
    passed: results.filter((item) => item.ok).length,
    failed: results.filter((item) => !item.ok && !item.error).length,
    errors: results.filter((item) => item.error).length,
  }
  return {
    schema: 1,
    mode: 'replay',
    pluginVersion: VERSION,
    sourceMode: report.mode || 'unknown',
    sourceModel: report.model || null,
    generatedAt: new Date().toISOString(),
    ok: summary.passed === summary.cases,
    summary,
    results,
  }
}

function parseArgs(argv) {
  const options = { mode: 'offline', out: null, replay: null, help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--offline') options.mode = 'offline'
    else if (arg === '--real') options.mode = 'real'
    else if (arg === '--replay') {
      options.mode = 'replay'
      options.replay = argv[i + 1]
      i += 1
      if (!options.replay) throw new Error('--replay requires a report path')
    } else if (arg === '--out') {
      options.out = argv[i + 1]
      i += 1
      if (!options.out) throw new Error('--out requires a path')
    } else if (arg === '--help' || arg === '-h') options.help = true
    else throw new Error(`unknown option: ${arg}`)
  }
  return options
}

function printHelp() {
  console.log([
    'dsh-prose-checkup evaluation loop',
    '',
    '  node eval/run.mjs [--offline] [--out report.json]',
    '      旧版 6 条 smoke：离线检查改写单契约、评测器正反守卫和合成样例；不联网、不需要 key。',
    '  node eval/run.mjs --real [--out eval/results/real.json]',
    '      显式按需调用真实模型（每个 case 一次请求，可能产生费用）。',
    '      需要 DEEPSEEK_API_KEY 或 PROSE_EVAL_API_KEY；可选 PROSE_EVAL_MODEL、PROSE_EVAL_BASE_URL。',
    '  node eval/run.mjs --replay eval/results/real.json [--out replayed.json]',
    '      离线重评已保存的原始模型输出，不再次请求、不产生费用。',
    '  完整 12 条真实模型评测请使用 node eval/run-eval.mjs（见 npm run eval:dry）。',
    '',
    'CI 只运行离线契约检查。真实模型模式不是文风分数，也不判作者。',
  ].join('\n'))
}

function printReport(report) {
  console.log(`评测模式：${report.mode} · 插件 ${report.pluginVersion}`)
  for (const item of report.results) {
    console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.id}${item.error ? ` — ${item.error}` : ''}`)
  }
  const { passed, cases, errors = 0 } = report.summary
  console.log(`结果：${passed}/${cases} 通过${errors ? `，${errors} 个请求失败` : ''}`)
  if (report.mode === 'offline') {
    console.log('离线只验证提示契约、评测器守卫和合成样例，不代表真实模型质量。')
  }
}

async function main(argv) {
  const options = parseArgs(argv)
  if (options.help) {
    printHelp()
    return 0
  }
  let report
  if (options.mode === 'real') {
    const config = resolveLiveConfig(process.env)
    if (!config.ok) {
      console.error(config.error)
      return 2
    }
    console.error(`真实模型评测：${config.model}，共 ${loadCases().length} 个请求；不会自动重试。`)
    report = await runReal({ ...config, cases: loadCases() })
  } else if (options.mode === 'replay') {
    const saved = JSON.parse(fs.readFileSync(path.resolve(options.replay), 'utf8'))
    report = replayReport(saved)
  } else {
    report = runOffline()
  }
  printReport(report)
  if (options.out) {
    const destination = path.resolve(options.out)
    fs.mkdirSync(path.dirname(destination), { recursive: true })
    fs.writeFileSync(destination, `${JSON.stringify(report, null, 2)}\n`)
    console.log(`报告已写到 ${destination}`)
  }
  return report.ok ? 0 : 1
}

const invoked = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : ''
const isMain = invoked === import.meta.url || invoked.toLowerCase() === import.meta.url.toLowerCase()
if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code
    },
    (error) => {
      console.error(error instanceof Error ? error.message : String(error))
      process.exitCode = 1
    },
  )
}
