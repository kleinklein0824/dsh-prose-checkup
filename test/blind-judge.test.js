import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import {
  JUDGE_DIMENSIONS,
  JUDGE_SYSTEM_PROMPT,
  buildJudgeMessages,
  candidateFromResult,
  judgeReport,
  main,
  parseJudgeResponse,
  prepareJudgeItems,
  redactSecret,
  resolveJudgeConfig,
  runDryCheck,
} from '../eval/blind-judge.mjs'
import { loadEvalCases } from '../eval/run-eval.mjs'

const root = path.resolve(import.meta.dirname, '..')

const validJudgment = (scores = [8, 7, 9]) => JSON.stringify({
  dimensions: {
    skeletonRhythm: { score: scores[0], issues: '拆掉了报幕式开头，三段结构已合并。' },
    syntaxContext: { score: scores[1], issues: '动词更直接；第二句略短。' },
    fidelity: { score: scores[2], issues: '数字与条件边界均保留。' },
  },
  summary: '优先补足第二句的主语。',
})

test('blind judge exposes three fixed dimensions and blinds ids, scores, and reference outputs', async () => {
  assert.deepEqual(JUDGE_DIMENSIONS.map((item) => item.key), ['skeletonRhythm', 'syntaxContext', 'fidelity'])
  assert.deepEqual(JUDGE_DIMENSIONS.map((item) => item.label), ['骨架与节奏去模板度', '句法自然度与语体贴合度', '保真与零编造度'])
  assert.match(JUDGE_SYSTEM_PROMPT, /1–10/)
  assert.match(JUDGE_SYSTEM_PROMPT, /不推测作者身份/)
  assert.match(JUDGE_SYSTEM_PROMPT, /不猜测是否由 AI 生成/)
  assert.match(JUDGE_SYSTEM_PROMPT, /不要给总分或“通过\/不通过”/)
  assert.doesNotMatch(JUDGE_SYSTEM_PROMPT, /AI 概率分数|判断是否由 AI 生成/)

  const cases = await loadEvalCases()
  const rewrite = cases.find((item) => item.id === 'product-ai-buzz')
  const review = cases.find((item) => item.id === 'review-checklist')
  const report = {
    results: [
      { id: rewrite.id, mode: 'rewrite', response: rewrite.sampleOutput, error: null },
      { id: review.id, mode: 'review', response: review.sampleOutput, error: null },
      { id: 'broken-case', mode: 'rewrite', response: '', error: 'HTTP 500' },
    ],
  }
  const prepared = prepareJudgeItems(report, cases)
  assert.equal(prepared.items.length, 2)
  assert.deepEqual(prepared.skipped.map((item) => item.caseId), ['broken-case'])
  assert.deepEqual(prepared.items.map((item) => item.anonymousId), ['candidate-001', 'candidate-002'])
  assert.equal(prepared.items[0].caseId, rewrite.id)
  assert.equal(prepared.items[1].mode, 'review')
  // The review candidate is only the final fenced passage, not the review notes.
  assert.ok(!prepared.items[1].candidate.includes('原句：'))
  assert.ok(prepared.items[1].candidate.includes('这款笔记应用'))

  for (const item of prepared.items) {
    const messages = buildJudgeMessages(item)
    assert.equal(messages.length, 2)
    assert.equal(messages[0].role, 'system')
    assert.equal(messages[1].role, 'user')
    const user = messages[1].content
    assert.ok(user.includes('<source_text>'))
    assert.ok(user.includes('<candidate_text>'))
    if (item.context) assert.ok(user.includes('<context>'))
    else assert.ok(!user.includes('<context>'))
    assert.ok(!user.includes(item.caseId))
    assert.ok(!user.includes(rewrite.title))
    assert.ok(!user.includes('mustInclude'))
    assert.ok(!user.includes('sampleOutput'))
    assert.ok(!user.includes('evaluation'))
  }
  const noContext = buildJudgeMessages({ source: '原文。', candidate: '候选。' })
  assert.doesNotMatch(noContext[1].content, /<context>/)
})

test('judge response parser accepts raw, fenced, and numeric-string scores while rejecting invalid shapes', () => {
  for (const text of [
    validJudgment(),
    `评分如下：\n\`\`\`json\n${validJudgment()}\n\`\`\``,
    `前言 ${JSON.stringify({
      dimensions: {
        skeletonRhythm: { score: '6', issues: ['仍保留清单感', '段落略平'] },
        syntaxContext: { score: 8, issues: '衔接自然。' },
        fidelity: { score: 10, issues: '没有新增事实。' },
      },
      summary: '继续调整节奏。',
    })} 尾巴`,
  ]) {
    const parsed = parseJudgeResponse(text)
    for (const dimension of JUDGE_DIMENSIONS) {
      assert.ok(Number.isInteger(parsed.dimensions[dimension.key].score))
      assert.ok(parsed.dimensions[dimension.key].score >= 1 && parsed.dimensions[dimension.key].score <= 10)
      assert.ok(parsed.dimensions[dimension.key].issues.length > 0)
    }
  }
  const fencedArray = parseJudgeResponse('```json\n' + JSON.stringify({
    dimensions: {
      skeletonRhythm: { score: 6, issues: ['仍保留清单感', '段落略平'] },
      syntaxContext: { score: 8, issues: '衔接自然。' },
      fidelity: { score: 10, issues: '没有新增事实。' },
    },
  }) + '\n```')
  assert.match(fencedArray.dimensions.skeletonRhythm.issues, /仍保留清单感；段落略平/)
  for (const bad of [
    '',
    '不是 JSON',
    '{"dimensions":{"skeletonRhythm":{"score":11,"issues":"超范围"}}}',
    '{"dimensions":{"skeletonRhythm":{"score":5,"issues":"x"},"syntaxContext":{"score":5,"issues":"x"}}}',
    '{"dimensions":{"skeletonRhythm":{"score":5,"issues":""},"syntaxContext":{"score":5,"issues":"x"},"fidelity":{"score":5,"issues":"x"}}}',
    '{"dimensions":{"skeletonRhythm":{"score":5.5,"issues":"x"},"syntaxContext":{"score":5,"issues":"x"},"fidelity":{"score":5,"issues":"x"}}}',
    '[]',
  ]) {
    assert.throws(() => parseJudgeResponse(bad), /盲评/)
  }
})

test('blind judge resolves model overrides and only calls the model when EVAL_API_KEY is set', async () => {
  const defaults = resolveJudgeConfig({})
  assert.equal(defaults.hasApiKey, false)
  assert.equal(defaults.model, 'deepseek-chat')
  const custom = resolveJudgeConfig({ EVAL_API_KEY: 'sk-secret-judge', EVAL_MODEL: 'base-model', EVAL_JUDGE_MODEL: 'judge-model' })
  assert.equal(custom.apiKey, 'sk-secret-judge')
  assert.equal(custom.model, 'judge-model')
  assert.equal(custom.modelSource, 'EVAL_JUDGE_MODEL')
  const fallback = resolveJudgeConfig({ EVAL_API_KEY: 'sk-secret-judge', EVAL_MODEL: 'base-model' })
  assert.equal(fallback.model, 'base-model')
  assert.equal(fallback.modelSource, 'EVAL_MODEL')

  const cases = await loadEvalCases()
  const rewrite = cases.find((item) => item.id === 'product-ai-buzz')
  const report = { results: [{ id: rewrite.id, mode: 'rewrite', response: rewrite.sampleOutput, error: null }] }
  let calls = 0
  await assert.rejects(
    () => judgeReport(report, { cases, env: {}, fetchImpl: async () => { calls += 1; throw new Error('must not be called') } }),
    (error) => error.code === 'JUDGE_MISSING_KEY' && /EVAL_API_KEY/.test(error.message),
  )
  assert.equal(calls, 0)
})

test('judgeReport sends anonymized prompts, aggregates three dimensions, and redacts keys from errors', async () => {
  const cases = await loadEvalCases()
  const rewrite = cases.find((item) => item.id === 'product-ai-buzz')
  const review = cases.find((item) => item.id === 'review-checklist')
  const report = {
    results: [
      { id: rewrite.id, mode: 'rewrite', response: rewrite.sampleOutput, error: null },
      { id: review.id, mode: 'review', response: review.sampleOutput, error: null },
      { id: 'failed-case', mode: 'rewrite', response: '', error: 'HTTP 500' },
    ],
  }
  const bodies = []
  const secret = 'sk-judge-super-secret-98765'
  const fetchImpl = async (url, init) => {
    bodies.push({ url, body: JSON.parse(init.body) })
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: validJudgment([8, 7, 9]) } }] }) }
  }
  const judged = await judgeReport(report, { cases, env: { EVAL_API_KEY: secret, EVAL_JUDGE_MODEL: 'judge-model' }, fetchImpl })
  assert.equal(bodies.length, 2)
  for (const call of bodies) {
    assert.equal(call.url, 'https://api.deepseek.com/chat/completions')
    assert.equal(call.body.model, 'judge-model')
    assert.equal(call.body.temperature, 0)
    assert.equal(call.body.stream, false)
    assert.equal(call.body.messages.length, 2)
    const prompt = call.body.messages[1].content
    assert.ok(prompt.includes('<source_text>') && prompt.includes('<candidate_text>'))
    assert.ok(!prompt.includes(rewrite.id) && !prompt.includes(review.id))
  }
  assert.equal(judged.kind, 'blind-judge')
  assert.equal(judged.summary.judged, 2)
  assert.equal(judged.summary.passed, 2)
  assert.equal(judged.summary.failed, 0)
  assert.equal(judged.summary.skipped, 1)
  assert.deepEqual(judged.summary.average, { skeletonRhythm: 8, syntaxContext: 7, fidelity: 9 })
  assert.deepEqual(judged.dimensions.map((item) => item.max), [10, 10, 10])
  assert.match(judged.note, /不是面向用户的 AI 分数/)
  assert.ok(!JSON.stringify(judged).includes(secret))

  // A failing judge call is recorded with a redacted error, not a stack or key.
  const leaky = async () => {
    throw new Error(`socket closed while sending ${secret} and Bearer ${secret}`)
  }
  const failed = await judgeReport(report, { cases, env: { EVAL_API_KEY: secret }, fetchImpl: leaky })
  assert.equal(failed.summary.failed, 2)
  for (const result of failed.results) {
    assert.equal(result.ok, false)
    assert.match(result.error, /已隐藏|\*\*\*/)
    assert.ok(!result.error.includes(secret))
  }
  assert.ok(!JSON.stringify(failed).includes(secret))
})

test('redactSecret masks explicit keys and token patterns', () => {
  const text = redactSecret('调用失败 sk-abcdef123456，key=my-super-secret-key，Authorization: Bearer abc.def-123', 'my-super-secret-key')
  assert.ok(!text.includes('my-super-secret-key'))
  assert.ok(!text.includes('sk-abcdef123456'))
  assert.ok(!text.includes('abc.def-123'))
  assert.match(text, /已隐藏|\*\*\*/)
})

test('blind-judge CLI dry-run works offline, validates result files, and never touches the key', async () => {
  const out = []
  const err = []
  const code = await main(['--dry'], { EVAL_API_KEY: 'sk-should-not-be-used' }, {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    fetchImpl: async () => { throw new Error('network must not be called in dry mode') },
  })
  assert.equal(code, 0)
  assert.equal(err.length, 0)
  const dryText = out.join('\n')
  assert.match(dryText, /盲评离线自检/)
  assert.match(dryText, /网络请求 0/)
  assert.match(dryText, /样例解析 2\/2/)
  assert.match(dryText, /非法响应拒绝 4\/4/)
  assert.ok(!dryText.includes('sk-should-not-be-used'))
  assert.equal(runDryCheck().ok, true)

  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-prose-judge-'))
  try {
    const cases = await loadEvalCases()
    const rewrite = cases.find((item) => item.id === 'product-ai-buzz')
    const resultPath = path.join(dir, 'result.json')
    await writeFile(resultPath, JSON.stringify({ kind: 'eval-real', results: [
      { id: rewrite.id, mode: 'rewrite', response: rewrite.sampleOutput, error: null },
      { id: 'missing-response', mode: 'rewrite', response: '', error: null },
    ] }), 'utf8')
    const fileOut = []
    const fileCode = await main(['--dry', resultPath], { EVAL_API_KEY: 'sk-must-not-be-read' }, { out: (line) => fileOut.push(line), err: () => {} })
    assert.equal(fileCode, 0)
    assert.match(fileOut.join('\n'), /可盲评 1 例，跳过 1 例/)
    assert.match(fileOut.join('\n'), /missing-response/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }

  const badOut = []
  const badErr = []
  const badFile = path.join(os.tmpdir(), `not-a-judge-result-${process.pid}.json`)
  await writeFile(badFile, '{"nope": true}', 'utf8')
  const badCode = await main([badFile], {}, { out: (line) => badOut.push(line), err: (line) => badErr.push(line) })
  await rm(badFile, { force: true })
  assert.equal(badCode, 1)
  assert.match(badErr.join('\n'), /results 数组/)

  const missingKeyOut = []
  const missingKeyErr = []
  const missingCode = await main([badFile], {}, { out: (line) => missingKeyOut.push(line), err: (line) => missingKeyErr.push(line) })
  assert.equal(missingCode, 1)
  assert.match(missingKeyErr.join('\n'), /无法读取/)

  const helpOut = []
  assert.equal(await main(['--help'], {}, { out: (line) => helpOut.push(line), err: () => {} }), 0)
  assert.match(helpOut.join('\n'), /EVAL_JUDGE_MODEL/)
  assert.match(helpOut.join('\n'), /--dry/)
  assert.match(helpOut.join('\n'), /不是面向用户的“AI 分数”/)
})

test('blind-judge is developer-only: not packed, not in test/CI, and wired as a manual script', async () => {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.scripts['eval:judge'], 'node eval/blind-judge.mjs')
  assert.match(pkg.scripts.check, /eval\/blind-judge\.mjs/)
  assert.ok(!pkg.files.some((entry) => entry === 'eval' || entry.startsWith('eval/') || entry === 'test' || entry.startsWith('test/')))
  assert.ok(!pkg.scripts.test.includes('blind-judge'))
  const workflow = await readFile(path.join(root, '.github/workflows/ci.yml'), 'utf8')
  assert.doesNotMatch(workflow, /blind-judge|eval:judge/)
})
