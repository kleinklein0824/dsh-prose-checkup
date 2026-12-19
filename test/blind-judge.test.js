import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import {
  JUDGE_DIMENSIONS,
  JUDGE_SYSTEM_PROMPT,
  PAIRWISE_SYSTEM_PROMPT,
  buildJudgeMessages,
  buildPairwiseMessages,
  candidateFromResult,
  canonicalizePairwiseJudgment,
  compareReportToSource,
  compareReports,
  computePositionConsistency,
  judgeReport,
  main,
  parseJudgeResponse,
  parsePairwiseResponse,
  prepareJudgeItems,
  preparePairwiseItems,
  prepareVsSourceItems,
  redactSecret,
  resolveJudgeConfig,
  runDryCheck,
  runPairwiseDryCheck,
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

const pairwiseJudgment = (winner = 'A') => JSON.stringify({
  winner,
  scores: {
    A: { skeletonRhythm: winner === 'A' ? 8 : 6, syntaxContext: 8, fidelity: 9 },
    B: { skeletonRhythm: winner === 'B' ? 8 : 6, syntaxContext: 8, fidelity: 9 },
  },
  residualReskin: {
    A: winner === 'A' ? [] : ['显示 A 的残留换壳点'],
    B: winner === 'B' ? [] : ['显示 B 的残留换壳点'],
  },
  summary: winner === 'A' ? 'A 更接近真拆壳。' : winner === 'B' ? 'B 更接近真拆壳。' : '两者相当。',
})

function optionText(prompt, name) {
  const match = prompt.match(new RegExp(`<${name}>\\n([\\s\\S]*?)\\n</${name}>`, 'u'))
  assert.ok(match, `missing <${name}>`)
  return match[1]
}

test('pairwise prompt carries the anti-reskin cap and parser validates strict winner/scores/residual points', () => {
  assert.match(PAIRWISE_SYSTEM_PROMPT, /反换壳评分封顶锚点/)
  assert.match(PAIRWISE_SYSTEM_PROMPT, /skeletonRhythm 最高 5 分/)
  assert.match(PAIRWISE_SYSTEM_PROMPT, /四段切片式大纲骨架/)
  assert.match(PAIRWISE_SYSTEM_PROMPT, /3 项以上均匀对称/)
  assert.match(PAIRWISE_SYSTEM_PROMPT, /都只能视为……并非/)
  assert.match(PAIRWISE_SYSTEM_PROMPT, /winner 只能是 "A"、"B" 或 "tie"/)
  assert.match(PAIRWISE_SYSTEM_PROMPT, /不推测作者身份/)

  const raw = parsePairwiseResponse(pairwiseJudgment('B'))
  assert.equal(raw.winner, 'B')
  assert.deepEqual(raw.scores.A, { skeletonRhythm: 6, syntaxContext: 8, fidelity: 9 })
  assert.deepEqual(raw.scores.B, { skeletonRhythm: 8, syntaxContext: 8, fidelity: 9 })
  assert.deepEqual(raw.residualReskin, { A: ['显示 A 的残留换壳点'], B: [] })

  const fenced = parsePairwiseResponse('前言\n```json\n' + JSON.stringify({
    winner: 'tie',
    scores: {
      A: { skeletonRhythm: '7', syntaxContext: 7, fidelity: 10 },
      B: { skeletonRhythm: 7, syntaxContext: 7, fidelity: 9 },
    },
    residualReskin: { A: '残留一', B: ['残留二', '残留二'] },
    summary: '接近。',
  }) + '\n```\n尾巴')
  assert.equal(fenced.winner, 'tie')
  assert.equal(fenced.scores.A.skeletonRhythm, 7)
  assert.deepEqual(fenced.residualReskin.A, ['残留一'])
  assert.deepEqual(fenced.residualReskin.B, ['残留二'])

  for (const bad of [
    '',
    '不是 JSON',
    '[]',
    '{"winner":"C","scores":{"A":{"skeletonRhythm":7,"syntaxContext":7,"fidelity":7},"B":{"skeletonRhythm":7,"syntaxContext":7,"fidelity":7}},"residualReskin":{"A":[],"B":[]}}',
    '{"winner":"A","scores":{"A":{"skeletonRhythm":11,"syntaxContext":7,"fidelity":7},"B":{"skeletonRhythm":7,"syntaxContext":7,"fidelity":7}},"residualReskin":{"A":[],"B":[]}}',
    '{"winner":"A","scores":{"A":{"skeletonRhythm":7,"syntaxContext":7,"fidelity":7}},"residualReskin":{"A":[],"B":[]}}',
    '{"winner":"tie","scores":{"A":{"skeletonRhythm":7,"syntaxContext":7,"fidelity":7},"B":{"skeletonRhythm":7,"syntaxContext":7,"fidelity":7}},"residualReskin":{"A":"","B":42}}',
  ]) {
    assert.throws(() => parsePairwiseResponse(bad), /成对盲评/)
  }
})

test('pairwise canonicalization and consistency detect and exclude position bias', () => {
  const parsed = parsePairwiseResponse(pairwiseJudgment('A'))
  const ab = canonicalizePairwiseJudgment(parsed, 'AB')
  const ba = canonicalizePairwiseJudgment(parsed, 'BA')
  assert.equal(ab.winner, 'A')
  assert.equal(ab.rawWinner, 'A')
  assert.equal(ba.winner, 'B')
  assert.equal(ba.rawWinner, 'A')
  assert.equal(ba.scores.B.skeletonRhythm, 8)
  assert.equal(ba.scores.A.skeletonRhythm, 6)
  assert.deepEqual(ba.residualReskin.B, [])
  assert.deepEqual(ba.residualReskin.A, ['显示 B 的残留换壳点'])

  assert.deepEqual(computePositionConsistency('A', 'B'), {
    consistent: true, positionConsistent: true, abWinner: 'A', baWinner: 'A', winner: 'A',
  })
  assert.deepEqual(computePositionConsistency('B', 'A'), {
    consistent: true, positionConsistent: true, abWinner: 'B', baWinner: 'B', winner: 'B',
  })
  assert.deepEqual(computePositionConsistency('tie', 'tie'), {
    consistent: true, positionConsistent: true, abWinner: 'tie', baWinner: 'tie', winner: 'tie',
  })
  for (const [rawAB, rawBA] of [['A', 'A'], ['B', 'B'], ['A', 'tie'], ['tie', 'B']]) {
    const result = computePositionConsistency(rawAB, rawBA)
    assert.equal(result.consistent, false)
    assert.equal(result.positionConsistent, false)
    assert.equal(result.winner, 'inconsistent')
  }
  assert.throws(() => computePositionConsistency('A', 'C'), /未知 winner/)
})

test('pairwise preparation aligns reports by caseId, blinds ids, and swaps AB/BA options', async () => {
  const cases = await loadEvalCases()
  const rewrite = cases.find((item) => item.id === 'product-ai-buzz')
  const review = cases.find((item) => item.id === 'review-checklist')
  const reportA = {
    results: [
      { id: rewrite.id, mode: 'rewrite', response: rewrite.sampleOutput, error: null },
      { id: 'broken-a', mode: 'rewrite', response: '', error: 'HTTP 500' },
      { id: review.id, mode: 'review', response: review.sampleOutput, error: null },
    ],
  }
  const reportB = {
    results: [
      { id: review.id, mode: 'review', response: review.sampleOutput, error: null },
      { id: rewrite.id, mode: 'rewrite', response: rewrite.sampleOutput, error: null },
      { id: 'only-b', mode: 'rewrite', response: '仅 B 有。', error: null },
    ],
  }
  const aligned = preparePairwiseItems(reportA, reportB, cases)
  assert.equal(aligned.items.length, 2)
  assert.deepEqual(aligned.items.map((item) => item.caseId), [rewrite.id, review.id])
  assert.deepEqual(aligned.items.map((item) => item.pairId), ['pair-001', 'pair-002'])
  assert.deepEqual(aligned.items.map((item) => item.candidateLabels), [
    { A: 'reportA', B: 'reportB' },
    { A: 'reportA', B: 'reportB' },
  ])
  assert.equal(aligned.items[0].candidateA, rewrite.sampleOutput)
  assert.equal(aligned.items[0].candidateB, rewrite.sampleOutput)
  assert.equal(aligned.items[1].candidateA, aligned.items[1].candidateB)
  assert.ok(aligned.items[1].candidateA.includes('这款笔记应用'))
  assert.ok(!aligned.items[1].candidateA.includes('原句：'))
  assert.deepEqual(aligned.skipped.map((item) => item.caseId).sort(), ['broken-a', 'only-b'])
  assert.match(aligned.skipped.find((item) => item.caseId === 'broken-a').reason, /请求失败|空内容|HTTP 500/)
  assert.match(aligned.skipped.find((item) => item.caseId === 'only-b').reason, /reportA/)

  for (const item of aligned.items) {
    const ab = buildPairwiseMessages(item, 'AB')
    const ba = buildPairwiseMessages(item, 'BA')
    assert.equal(ab.length, 2)
    assert.equal(ab[0].content, PAIRWISE_SYSTEM_PROMPT)
    assert.equal(ab[0].role, 'system')
    assert.equal(ab[1].role, 'user')
    assert.equal(optionText(ab[1].content, 'option_A'), item.candidateA.trim())
    assert.equal(optionText(ab[1].content, 'option_B'), item.candidateB.trim())
    assert.equal(optionText(ba[1].content, 'option_A'), item.candidateB.trim())
    assert.equal(optionText(ba[1].content, 'option_B'), item.candidateA.trim())
    for (const prompt of [ab[1].content, ba[1].content]) {
      assert.ok(prompt.includes('<source_text>'))
      for (const forbidden of [item.caseId, item.pairId, 'reportA', 'reportB', 'mustInclude', 'sampleOutput', 'evaluation']) {
        assert.ok(!prompt.includes(forbidden), `pairwise prompt leaked ${forbidden}`)
      }
    }
  }
  const noContext = buildPairwiseMessages({ source: '原文。', candidateA: '候选一。', candidateB: '候选二。' }, 'AB')
  assert.doesNotMatch(noContext[1].content, /<context>/)
})

test('vs-source preparation uses the original source as baseline A and the rewrite as B', async () => {
  const cases = await loadEvalCases()
  const rewrite = cases.find((item) => item.id === 'academic-course-intro')
  const report = { results: [{ id: rewrite.id, mode: 'rewrite', response: rewrite.sampleOutput, error: null }] }
  const prepared = prepareVsSourceItems(report, cases)
  assert.equal(prepared.items.length, 1)
  assert.equal(prepared.items[0].candidateA, rewrite.input)
  assert.equal(prepared.items[0].candidateB, rewrite.sampleOutput)
  assert.deepEqual(prepared.items[0].candidateLabels, { A: 'source', B: 'rewrite' })
  const ab = buildPairwiseMessages(prepared.items[0], 'AB')
  assert.equal(optionText(ab[1].content, 'option_A'), rewrite.input.trim())
  assert.equal(optionText(ab[1].content, 'option_B'), rewrite.sampleOutput.trim())
})

test('compareReports performs AB and BA calls, canonicalizes residual points, and aggregates consistent wins', async () => {
  const cases = await loadEvalCases()
  const first = cases.find((item) => item.id === 'product-ai-buzz')
  const second = cases.find((item) => item.id === 'level-standard')
  const reportA = {
    results: [
      { id: first.id, mode: 'rewrite', response: '候选甲：产品描述更直接。', error: null },
      { id: second.id, mode: 'rewrite', response: '候选甲：等级说明更自然。', error: null },
    ],
  }
  const reportB = {
    results: [
      { id: second.id, mode: 'rewrite', response: '候选乙：等级说明仍有套话。', error: null },
      { id: first.id, mode: 'rewrite', response: '候选乙：产品描述仍有套话。', error: null },
    ],
  }
  const bodies = []
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body)
    bodies.push({ url, body })
    const prompt = body.messages[1].content
    // Consistent preference for reportA: in AB reportA is displayed A; in BA it is displayed B.
    const winner = optionText(prompt, 'option_A').startsWith('候选甲') ? 'A' : 'B'
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: pairwiseJudgment(winner) } }] }) }
  }
  const judged = await compareReports(reportA, reportB, {
    cases,
    env: { EVAL_API_KEY: 'sk-test-key', EVAL_JUDGE_MODEL: 'pairwise-model' },
    fetchImpl,
  })
  assert.equal(bodies.length, 4)
  for (const call of bodies) {
    assert.equal(call.url, 'https://api.deepseek.com/chat/completions')
    assert.equal(call.body.model, 'pairwise-model')
    assert.equal(call.body.temperature, 0)
    assert.equal(call.body.messages[0].content, PAIRWISE_SYSTEM_PROMPT)
    assert.ok(call.body.messages[1].content.includes('<option_A>') && call.body.messages[1].content.includes('<option_B>'))
  }
  assert.equal(judged.kind, 'blind-judge-pairwise')
  assert.equal(judged.comparison, 'report-vs-report')
  assert.deepEqual(judged.candidateLabels, { A: 'reportA', B: 'reportB' })
  assert.deepEqual(judged.directions, ['AB', 'BA'])
  assert.equal(judged.results.length, 2)
  for (const result of judged.results) {
    assert.equal(result.ok, true)
    assert.equal(result.winner, 'A')
    assert.equal(result.outcome, 'winA')
    assert.equal(result.positionConsistent, true)
    assert.equal(result.positionBiasSuspected, false)
    assert.deepEqual(result.directions.map((entry) => entry.order), ['AB', 'BA'])
    assert.equal(result.directions[0].displayedWinner, 'A')
    assert.equal(result.directions[1].displayedWinner, 'B')
    assert.equal(result.directions[0].canonicalWinner, 'A')
    assert.equal(result.directions[1].canonicalWinner, 'A')
    assert.equal(result.scores.A.skeletonRhythm, 8)
    assert.equal(result.scores.B.skeletonRhythm, 6)
    assert.deepEqual(result.residualReskin.A, [])
    assert.ok(result.residualReskin.B.includes('显示 B 的残留换壳点'))
  }
  assert.equal(judged.summary.compared, 2)
  assert.equal(judged.summary.passed, 2)
  assert.equal(judged.summary.failed, 0)
  assert.equal(judged.summary.requests, 4)
  assert.equal(judged.summary.positionConsistent, 2)
  assert.equal(judged.summary.positionInconsistent, 0)
  assert.equal(judged.summary.winsA, 2)
  assert.equal(judged.summary.winsB, 0)
  assert.equal(judged.summary.ties, 0)
  assert.equal(judged.summary.inconsistent, 0)
  assert.deepEqual(judged.summary.scoreAverages.A, { skeletonRhythm: 8, syntaxContext: 8, fidelity: 9 })
  assert.deepEqual(judged.summary.scoreAverages.B, { skeletonRhythm: 6, syntaxContext: 8, fidelity: 9 })
  assert.deepEqual(judged.summary.residualReskin.casesWithResidual, { A: 0, B: 2 })
  assert.deepEqual(judged.summary.residualReskin.totalPoints, { A: 0, B: 4 })
  assert.ok(judged.summary.residualReskin.points.B.includes('显示 B 的残留换壳点'))
  assert.ok(judged.summary.residualReskin.points.B.includes('显示 A 的残留换壳点'))
})

test('inconsistent AB/BA winners are flagged and excluded from win/tie totals, while failed calls are redacted', async () => {
  const cases = await loadEvalCases()
  const item = cases.find((entry) => entry.id === 'product-ai-buzz')
  const reportA = { results: [{ id: item.id, mode: 'rewrite', response: '候选甲：改写一。', error: null }] }
  const reportB = { results: [{ id: item.id, mode: 'rewrite', response: '候选乙：改写二。', error: null }] }
  const alwaysFirst = async (url, init) => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: pairwiseJudgment('A') } }] }),
  })
  const biased = await compareReports(reportA, reportB, {
    cases,
    env: { EVAL_API_KEY: 'sk-test-key' },
    fetchImpl: alwaysFirst,
  })
  assert.equal(biased.results[0].winner, 'inconsistent')
  assert.equal(biased.results[0].outcome, 'inconsistent')
  assert.equal(biased.results[0].positionConsistent, false)
  assert.equal(biased.results[0].positionBiasSuspected, true)
  assert.equal(biased.summary.positionConsistent, 0)
  assert.equal(biased.summary.positionInconsistent, 1)
  assert.equal(biased.summary.winsA, 0)
  assert.equal(biased.summary.winsB, 0)
  assert.equal(biased.summary.ties, 0)
  assert.equal(biased.summary.inconsistent, 1)

  const secret = 'sk-pairwise-secret-123456'
  const leaky = async () => {
    throw new Error(`socket closed with ${secret} and Bearer ${secret}`)
  }
  const failed = await compareReports(reportA, reportB, {
    cases,
    env: { EVAL_API_KEY: secret },
    fetchImpl: leaky,
  })
  assert.equal(failed.summary.passed, 0)
  assert.equal(failed.summary.failed, 1)
  assert.equal(failed.results[0].ok, false)
  assert.equal(failed.results[0].winner, null)
  assert.equal(failed.results[0].outcome, 'error')
  assert.match(failed.results[0].error, /AB 方向失败.*BA 方向失败/)
  assert.ok(!JSON.stringify(failed).includes(secret))

  let calls = 0
  await assert.rejects(
    () => compareReports(reportA, reportB, {
      cases,
      env: {},
      fetchImpl: async () => { calls += 1; throw new Error('must not be called') },
    }),
    (error) => error.code === 'JUDGE_MISSING_KEY' && /EVAL_API_KEY/.test(error.message),
  )
  assert.equal(calls, 0)
})

test('compareReportToSource runs bidirectional tie judgments against the original as baseline A', async () => {
  const cases = await loadEvalCases()
  const item = cases.find((entry) => entry.id === 'product-ai-buzz')
  const report = { results: [{ id: item.id, mode: 'rewrite', response: '改写候选正文。', error: null }] }
  const prompts = []
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body)
    prompts.push(body.messages[1].content)
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({
        winner: 'tie',
        scores: {
          A: { skeletonRhythm: 6, syntaxContext: 7, fidelity: 9 },
          B: { skeletonRhythm: 6, syntaxContext: 7, fidelity: 9 },
        },
        residualReskin: { A: ['原文骨架'], B: ['改写残留'] },
        summary: '改写幅度不足以拉开差距。',
      }) } }] }),
    }
  }
  const judged = await compareReportToSource(report, {
    cases,
    env: { EVAL_API_KEY: 'sk-test-key' },
    fetchImpl,
  })
  assert.equal(prompts.length, 2)
  assert.ok(optionText(prompts[0], 'option_A').includes(item.input.trim()))
  assert.equal(optionText(prompts[0], 'option_B'), '改写候选正文。')
  assert.equal(optionText(prompts[1], 'option_A'), '改写候选正文。')
  assert.ok(optionText(prompts[1], 'option_B').includes(item.input.trim()))
  assert.equal(judged.comparison, 'report-vs-source')
  assert.deepEqual(judged.candidateLabels, { A: 'source', B: 'rewrite' })
  assert.equal(judged.results[0].winner, 'tie')
  assert.equal(judged.results[0].positionConsistent, true)
  assert.deepEqual(judged.results[0].residualReskin.A, ['原文骨架', '改写残留'])
  assert.deepEqual(judged.results[0].residualReskin.B, ['改写残留', '原文骨架'])
  assert.equal(judged.summary.ties, 1)
  assert.equal(judged.summary.winsA, 0)
  assert.equal(judged.summary.winsB, 0)
})

test('pairwise dry checks and CLI submodes stay offline, blind, and key-free', async () => {
  const cases = await loadEvalCases()
  const rewrite = cases.find((item) => item.id === 'product-ai-buzz')
  const reportA = { results: [{ id: rewrite.id, mode: 'rewrite', response: '候选甲：改写。', error: null }] }
  const reportB = { results: [{ id: rewrite.id, mode: 'rewrite', response: '候选乙：改写。', error: null }] }
  const fixture = runPairwiseDryCheck()
  assert.equal(fixture.ok, true)
  assert.equal(fixture.parserSamplesPassed, 2)
  assert.equal(fixture.invalidResponsesRejected, 6)
  assert.equal(fixture.consistencyCasesPassed, 6)
  assert.equal(fixture.networkCalls, 0)
  assert.equal(fixture.keyRead, false)
  const compareDry = runPairwiseDryCheck(reportA, reportB, cases, { mode: 'compare' })
  assert.equal(compareDry.preparedPairs, 1)
  assert.deepEqual(compareDry.directionsChecked, ['pair-001'])
  const sourceDry = runPairwiseDryCheck(reportA, null, cases, { mode: 'vs-source' })
  assert.equal(sourceDry.preparedPairs, 1)
  assert.equal(sourceDry.networkCalls, 0)

  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-prose-pairwise-'))
  try {
    const pathA = path.join(dir, 'a.json')
    const pathB = path.join(dir, 'b.json')
    const outPath = path.join(dir, 'pairwise-out.json')
    await writeFile(pathA, JSON.stringify(reportA), 'utf8')
    await writeFile(pathB, JSON.stringify(reportB), 'utf8')
    const neverFetch = async () => { throw new Error('network must not be called') }

    const dryOut = []
    const dryErr = []
    const dryCode = await main(['--dry', '--compare', pathA, pathB], { EVAL_API_KEY: 'sk-should-not-be-read' }, {
      out: (line) => dryOut.push(line),
      err: (line) => dryErr.push(line),
      fetchImpl: neverFetch,
    })
    assert.equal(dryCode, 0)
    assert.equal(dryErr.length, 0)
    const dryText = dryOut.join('\n')
    assert.match(dryText, /成对盲评离线自检（--compare/)
    assert.match(dryText, /AB\/BA 正反序提示词与匿名化/)
    assert.match(dryText, /可成对盲评 1 例/)
    assert.match(dryText, /网络请求 0/)
    assert.ok(!dryText.includes('sk-should-not-be-read'))

    const sourceOut = []
    const sourceCode = await main(['--dry', '--vs-source', pathA], { EVAL_API_KEY: 'sk-should-not-be-read' }, {
      out: (line) => sourceOut.push(line),
      err: () => {},
      fetchImpl: neverFetch,
    })
    assert.equal(sourceCode, 0)
    assert.match(sourceOut.join('\n'), /成对盲评离线自检（--vs-source/)
    assert.match(sourceOut.join('\n'), /与原文基线成对盲评/)

    const noKeyOut = []
    const noKeyErr = []
    const noKeyCode = await main(['--compare', pathA, pathB], {}, {
      out: (line) => noKeyOut.push(line),
      err: (line) => noKeyErr.push(line),
      fetchImpl: neverFetch,
    })
    assert.equal(noKeyCode, 2)
    assert.match(noKeyErr.join('\n'), /缺少 EVAL_API_KEY/)

    const usageErr = []
    const usageCode = await main(['--compare', pathA], {}, { out: () => {}, err: (line) => usageErr.push(line), fetchImpl: neverFetch })
    assert.equal(usageCode, 2)
    assert.match(usageErr.join('\n'), /--compare 后面需要两份/)

    const realOut = []
    const realErr = []
    const mockFetch = async (url, init) => {
      const body = JSON.parse(init.body)
      const prompt = body.messages[1].content
      const winner = optionText(prompt, 'option_A').startsWith('候选甲') ? 'A' : 'B'
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: pairwiseJudgment(winner) } }] }) }
    }
    const realCode = await main(['--compare', pathA, pathB, '--out', outPath], { EVAL_API_KEY: 'sk-test-key' }, {
      out: (line) => realOut.push(line),
      err: (line) => realErr.push(line),
      fetchImpl: mockFetch,
    })
    assert.equal(realCode, 0)
    assert.equal(realErr.length, 0)
    assert.match(realOut.join('\n'), /成对盲评完成：1\/1 例双向完成/)
    const saved = JSON.parse(await readFile(outPath, 'utf8'))
    assert.equal(saved.kind, 'blind-judge-pairwise')
    assert.equal(saved.summary.winsA, 1)
    assert.equal(saved.summary.positionConsistent, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
