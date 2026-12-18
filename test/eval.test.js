import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { buildBrief } from '../lib/core.js'
import {
  loadCases,
  promptChecks,
  replayReport,
  requestRewrite,
  resolveLiveConfig,
  runOffline,
  runReal,
} from '../eval/run.mjs'
import { compactLength, scoreResponse } from '../eval/scorer.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cases = loadCases()

const jsonResponse = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { 'content-type': 'application/json' },
})

test('eval fixtures are six unique synthetic cases whose own samples pass the hard checks', () => {
  assert.equal(cases.length, 6)
  assert.equal(new Set(cases.map((item) => item.id)).size, cases.length)
  for (const item of cases) {
    assert.equal(typeof item.input, 'string')
    assert.ok(item.input.length > 0)
    assert.equal(typeof item.sampleOutput, 'string')
    assert.equal(scoreResponse(item, item.sampleOutput).ok, true, `${item.id} sampleOutput should pass`)
  }
})

test('offline evaluation passes its prompt, sample and negative-guard checks without network', () => {
  const report = runOffline(cases)
  assert.equal(report.mode, 'offline')
  assert.equal(report.ok, true)
  assert.deepEqual(report.summary, {
    cases: 6,
    passed: 6,
    promptPassed: 6,
    samplesPassed: 6,
    guardsPassed: 6,
  })
  for (const result of report.results) {
    assert.equal(result.ok, true, result.id)
    assert.equal(result.deterministic, true, result.id)
    assert.equal(result.guards.rejectsAuditTail, true, result.id)
    assert.equal(result.guards.rejectsMissingFact, true, result.id)
  }
})

test('prompt checks reject a brief that loses the pure-body instruction', () => {
  const item = cases[0]
  const brief = buildBrief(item.input, item.level)
  assert.equal(promptChecks(item, brief).every((check) => check.ok), true)
  const changed = { ...brief, prompt: brief.prompt.replace('1. 只输出改写后的正文。', '1. 请改写。') }
  const failed = promptChecks(item, changed).filter((check) => !check.ok).map((check) => check.name)
  assert.deepEqual(failed, ['demands final body only'])
})

test('the scorer is a hard-constraint checklist, not a style score', () => {
  assert.equal(compactLength(' 你 好\n！ '), 3)
  const item = cases[0]
  assert.equal(scoreResponse(item, item.sampleOutput).ok, true)
  const empty = scoreResponse(item, '  \n ')
  assert.equal(empty.ok, false)
  assert.equal(empty.checks.find((check) => check.name === 'nonempty').ok, false)

  const withAuditTail = scoreResponse(item, `${item.sampleOutput}\n\n依据缺口：原文没有给出这些数据。`)
  assert.equal(withAuditTail.ok, false)
  assert.equal(withAuditTail.checks.find((check) => check.name === 'no-依据缺口').ok, false)

  const missingFact = scoreResponse(item, item.sampleOutput.replace(item.checks.mustInclude[0], ''))
  assert.equal(missingFact.ok, false)
  assert.equal(missingFact.checks.find((check) => check.name === `keeps:${item.checks.mustInclude[0]}`).ok, false)
})

test('live configuration fails closed without a key and reads explicit overrides', () => {
  const missing = resolveLiveConfig({})
  assert.equal(missing.ok, false)
  assert.match(missing.error, /DEEPSEEK_API_KEY/)
  const config = resolveLiveConfig({
    PROSE_EVAL_API_KEY: 'test-only-key',
    PROSE_EVAL_MODEL: 'demo-model',
    PROSE_EVAL_BASE_URL: 'http://127.0.0.1:9/v1/',
    PROSE_EVAL_TIMEOUT_MS: '1234',
  })
  assert.equal(config.ok, true)
  assert.equal(config.apiKey, 'test-only-key')
  assert.equal(config.model, 'demo-model')
  assert.equal(config.baseUrl, 'http://127.0.0.1:9/v1/')
  assert.equal(config.timeoutMs, 1234)
})

test('requestRewrite sends one explicit chat request and accepts text or text-part content', async () => {
  const seen = []
  let reply = 0
  const fetchStub = async (url, init) => {
    seen.push({ url, init })
    reply += 1
    if (reply === 1) return jsonResponse({ choices: [{ message: { content: '第一条改写。' } }] })
    return jsonResponse({
      choices: [{ message: { content: [{ type: 'text', text: '第一段' }, { type: 'image_url' }, { type: 'text', text: '第二段' }] } }],
    })
  }
  const config = {
    apiKey: 'test-only-key',
    model: 'demo-model',
    baseUrl: 'http://127.0.0.1:9/v1/',
    timeoutMs: 5000,
  }
  assert.equal(await requestRewrite(config, '请改写这段。', fetchStub), '第一条改写。')
  const first = seen[0]
  assert.equal(first.url, 'http://127.0.0.1:9/v1/chat/completions')
  assert.equal(first.init.method, 'POST')
  assert.equal(first.init.headers.authorization, 'Bearer test-only-key')
  assert.equal(first.init.headers['content-type'], 'application/json')
  assert.match(first.init.headers['user-agent'], /^dsh-prose-checkup-eval\//u)
  assert.deepEqual(JSON.parse(first.init.body), {
    model: 'demo-model',
    messages: [{ role: 'user', content: '请改写这段。' }],
    temperature: 0,
    stream: false,
  })
  assert.ok(first.init.signal instanceof AbortSignal)
  assert.equal(await requestRewrite({ ...config, baseUrl: 'http://127.0.0.1:9/v1/chat/completions' }, '再来一次。', fetchStub), '第一段第二段')
  assert.equal(seen[1].url, 'http://127.0.0.1:9/v1/chat/completions')
})

test('requestRewrite reports an HTTP failure without retrying or exposing the bearer token', async () => {
  let calls = 0
  await assert.rejects(
    () => requestRewrite(
      { apiKey: 'test-only-key', model: 'demo-model', baseUrl: 'http://127.0.0.1:9', timeoutMs: 50 },
      'prompt',
      async () => {
        calls += 1
        return new Response('upstream unavailable', { status: 503 })
      },
    ),
    (error) => {
      assert.match(error.message, /HTTP 503: upstream unavailable/u)
      assert.equal(error.message.includes('test-only-key'), false)
      return true
    },
  )
  assert.equal(calls, 1)
})

test('runReal makes exactly one request per case, keeps results, and never stores the API key', async () => {
  let calls = 0
  const secret = 'secret-for-this-test-only'
  const report = await runReal({
    cases,
    apiKey: secret,
    model: 'stub-model',
    baseUrl: 'http://127.0.0.1:9/v1',
    fetchImpl: async () => {
      const item = cases[calls]
      calls += 1
      return jsonResponse({ choices: [{ message: { content: item.sampleOutput } }] })
    },
  })
  assert.equal(calls, cases.length)
  assert.equal(report.mode, 'real')
  assert.equal(report.ok, true)
  assert.equal(report.model, 'stub-model')
  assert.equal(report.summary.cases, cases.length)
  assert.equal(report.summary.passed, cases.length)
  assert.equal(report.summary.errors, 0)
  assert.equal(report.results.every((item) => item.promptChecks.every((check) => check.ok)), true)
  assert.equal(report.results.every((item) => item.score.ok), true)
  assert.equal(JSON.stringify(report).includes(secret), false)
})

test('runReal records a failed request once, does not hide it, and does not retry', async () => {
  await assert.rejects(() => runReal({ cases: [], apiKey: '' }), /runReal requires an API key/u)
  let attempts = 0
  const report = await runReal({
    cases: [cases[0]],
    apiKey: 'test-only-key',
    fetchImpl: async () => {
      attempts += 1
      return jsonResponse({ error: { message: 'busy' } }, 503)
    },
  })
  assert.equal(attempts, 1)
  assert.equal(report.ok, false)
  assert.equal(report.summary.cases, 1)
  assert.equal(report.summary.passed, 0)
  assert.equal(report.summary.errors, 1)
  assert.equal(report.summary.failed, 0)
  assert.match(report.results[0].error, /HTTP 503/u)
  assert.equal(report.results[0].output, undefined)
})

test('replayReport rescores saved outputs with the current fixtures and needs no network', () => {
  const saved = {
    mode: 'real',
    model: 'fixture-model',
    results: cases.map((item, index) => ({
      id: item.id,
      output: index === 0 ? `${item.sampleOutput}\n\n依据缺口：原文没有给出这些数据。` : item.sampleOutput,
    })),
  }
  const report = replayReport(saved, cases)
  assert.equal(report.mode, 'replay')
  assert.equal(report.sourceMode, 'real')
  assert.equal(report.sourceModel, 'fixture-model')
  assert.equal(report.ok, false)
  assert.deepEqual(report.summary, { cases: 6, passed: 5, failed: 1, errors: 0 })
  assert.equal(report.results[0].score.checks.find((check) => check.name === 'no-依据缺口').ok, false)
})

test('the CLI refuses an implicit or explicit real run without credentials', () => {
  const env = { ...process.env }
  delete env.DEEPSEEK_API_KEY
  delete env.PROSE_EVAL_API_KEY
  const result = spawnSync(process.execPath, ['eval/run.mjs', '--real'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /缺少 DEEPSEEK_API_KEY/u)
  assert.doesNotMatch(result.stdout, /评测模式：real/u)
})
