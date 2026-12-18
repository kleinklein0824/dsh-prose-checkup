import test from 'node:test'
import assert from 'node:assert/strict'

import {
  GROUPS,
  LEVELS,
  MAX_FINDINGS,
  MAX_TEXT_CHARS,
  analyzeText,
  buildBrief,
  formatAnalysis,
} from '../lib/core.js'

const FULL_EXAMPLE = [
  '在这个 AI 飞速发展的时代，写作很重要。',
  '值得注意的是，这款工具能够全面提升写作效率。',
  '它操作简单，真正赋能每一位创作者。',
  '综上所述，希望以上内容对您有所帮助！',
].join('\n')

test('rejects empty and overlong text with readable error codes', () => {
  const empty = analyzeText('  \n\t ')
  assert.equal(empty.ok, false)
  assert.equal(empty.code, 'EMPTY_TEXT')
  assert.match(empty.reason, /请先粘贴/)

  const tooLong = analyzeText('好'.repeat(MAX_TEXT_CHARS + 1))
  assert.equal(tooLong.ok, false)
  assert.equal(tooLong.code, 'TEXT_TOO_LONG')
  assert.match(tooLong.reason, /12001/)

  const brief = buildBrief('\n\n')
  assert.equal(brief.ok, false)
  assert.equal(brief.code, 'EMPTY_TEXT')

  const atLimit = analyzeText('好'.repeat(MAX_TEXT_CHARS))
  assert.equal(atLimit.ok, true)
  assert.equal(atLimit.textLength, MAX_TEXT_CHARS)
  assert.equal(atLimit.total, 0)
})

test('plain, concrete prose produces zero findings and keeps the caveat', () => {
  const result = analyzeText('今天下午三点开会，请把上季度的数字带上。我们只讨论已经确认的两项改动。')
  assert.equal(result.ok, true)
  assert.equal(result.kind, 'analysis')
  assert.equal(result.total, 0)
  assert.equal(result.shown, 0)
  assert.equal(result.truncated, false)
  assert.deepEqual(result.findings, [])
  assert.deepEqual(
    result.groups.map((group) => group.id),
    GROUPS.map((group) => group.id),
  )
  assert.ok(result.groups.every((group) => group.count === 0))
  assert.match(result.disclaimer, /不是 AI 作者判定/)
})

test('groups the common Chinese template signals with stable locations', () => {
  const result = analyzeText(FULL_EXAMPLE)
  assert.equal(result.ok, true)
  assert.equal(result.total, 7)
  assert.equal(result.shown, 7)
  assert.equal(result.truncated, false)
  assert.equal(result.level, 'standard')
  assert.equal(result.levelLabel, '标准')
  assert.equal(result.byGroup.template, 4)
  assert.equal(result.byGroup.hollow, 1)
  assert.equal(result.byGroup.jargon, 1)
  assert.equal(result.byGroup.evidence, 1)
  assert.equal(result.byGroup.degree, 0)
  assert.deepEqual(
    result.findings.map((finding) => finding.ruleId),
    [
      'ceremonial-opening',
      'meta-discourse',
      'empty-praise',
      'attribute-claim',
      'jargon',
      'meta-discourse',
      'boilerplate-closing',
    ],
  )
  assert.deepEqual(
    result.findings.map((finding) => [finding.line, finding.column]),
    [
      [1, 1],
      [2, 1],
      [2, 14],
      [3, 2],
      [3, 9],
      [4, 1],
      [4, 6],
    ],
  )
  assert.equal(result.findings[2].matched, '全面提升')
  assert.equal(result.findings[3].matched, '操作简单')
  assert.match(result.findings[3].message, /保留.*主张/)
  assert.match(result.findings[6].matched, /希望以上内容对您有所帮助/)
  for (const finding of result.findings) {
    assert.ok(finding.start >= 0 && finding.end > finding.start)
    assert.equal(FULL_EXAMPLE.slice(finding.start, finding.end).replace(/\s+/g, ' ').trim(), finding.matched)
    assert.ok(finding.id.startsWith('signal-'))
  }
})

test('protects quotes, inline code, fenced code, URLs, link targets and blockquotes', () => {
  const text = [
    '原文写着：“值得注意的是，非常出色，全面提升。”',
    '`非常出色 全面提升`',
    '```',
    '值得注意的是 赋能 绝对完美',
    '```',
    '第二段也没有任何线索。',
    'https://example.com/非常出色',
    '[参考](https://example.com/全面提升)',
    '> 殊不知，在这个飞速发展的时代，全面提升。',
  ].join('\n')
  const result = analyzeText(text)
  assert.equal(result.ok, true)
  assert.equal(result.total, 0)
  assert.deepEqual(result.findings, [])
  assert.deepEqual(result.stats.protected, { code: 2, link: 2, quote: 2 })
})

test('a closing fence really closes, so later prose is checked again', () => {
  const text = ['```', '值得注意的是', '```', '外面也有值得注意的是。'].join('\n')
  const result = analyzeText(text)
  assert.equal(result.stats.protected.code, 1)
  assert.equal(result.total, 1)
  assert.equal(result.findings[0].ruleId, 'meta-discourse')
  assert.equal(result.findings[0].line, 4)
  assert.equal(result.findings[0].column, 5)
})

test('an unclosed fence protects the remainder instead of silently leaking it', () => {
  const result = analyzeText('```\n值得注意的是\n非常出色，全面提升，赋能。')
  assert.equal(result.total, 0)
  assert.deepEqual(result.stats.protected, { code: 1, link: 0, quote: 0 })
})

test('keeps UTF-16 offsets aligned when an emoji precedes a match', () => {
  const text = '开场😀值得注意的是，这个方案真的很好。'
  const result = analyzeText(text)
  assert.equal(result.total, 1)
  const finding = result.findings[0]
  assert.equal(finding.matched, '值得注意的是')
  assert.equal(finding.start, text.indexOf('值得注意'))
  assert.equal(finding.column, 5)
  assert.equal(text.slice(finding.start, finding.end), finding.matched)
})

test('does not treat claims as missing evidence when local numbers or a measured comparison exist', () => {
  const measured = analyzeText('实测把初稿时间从 25 分钟缩短到 9 分钟，响应速度提升了 30%。')
  assert.equal(measured.total, 0)

  const claim = analyzeText('这款工具能显著提升写作效率。')
  assert.equal(claim.ok, true)
  assert.deepEqual(claim.findings.map((finding) => finding.ruleId), ['hollow-degree', 'effect-claim'])
  assert.match(claim.findings[1].message, /保留主张本身/)
})

test('reports contrast templates and three-step enumerations without inventing a verdict', () => {
  const contrast = analyzeText('这个工具不是简单的效率工具，而是完整的工作台。')
  assert.deepEqual(contrast.findings.map((finding) => finding.ruleId), ['contrast-template'])

  const sequence = analyzeText('首先，A；其次，B；最后，C。')
  assert.deepEqual(
    sequence.findings.map((finding) => [finding.ruleId, finding.matched]),
    [
      ['mechanical-sequence', '首先'],
      ['mechanical-sequence', '其次'],
      ['mechanical-sequence', '最后'],
    ],
  )
  assert.equal(analyzeText('最后，我还是决定这么做。').total, 0)
})

test('resolves overlapping signals in favour of the more specific group', () => {
  const result = analyzeText('全面提升写作效率')
  assert.equal(result.total, 1)
  assert.equal(result.findings[0].ruleId, 'empty-praise')
  assert.equal(result.findings[0].matched, '全面提升')
})

test('caps displayed findings while keeping true group totals', () => {
  const text = Array(10).fill('值得注意的是').join('。')
  const result = analyzeText(text, { maxFindings: 3 })
  assert.equal(result.ok, true)
  assert.equal(result.total, 10)
  assert.equal(result.shown, 3)
  assert.equal(result.truncated, true)
  assert.equal(result.findings.length, 3)
  assert.equal(result.byGroup.template, 10)
  assert.deepEqual(result.findings.map((finding) => finding.id), ['signal-1', 'signal-2', 'signal-3'])

  const capped = analyzeText(Array(MAX_FINDINGS + 3).fill('值得注意的是').join('。'), { maxFindings: 99999 })
  assert.equal(capped.total, MAX_FINDINGS + 3)
  assert.equal(capped.shown, MAX_FINDINGS)
  assert.equal(capped.truncated, true)
})

test('normalises CRLF before computing lines and columns', () => {
  const result = analyzeText('第一行\r\n值得注意的是')
  assert.equal(result.total, 1)
  assert.equal(result.findings[0].line, 2)
  assert.equal(result.findings[0].column, 1)
  assert.equal(result.textLength, '第一行\n值得注意的是'.length)
})

test('accepts only known levels, defaulting unknown values to standard', () => {
  for (const level of LEVELS) {
    const result = analyzeText('一段文本。', { level })
    assert.equal(result.ok, true)
    assert.equal(result.level, level)
  }
  assert.equal(analyzeText('一段文本。', { level: 'aggressive' }).level, 'standard')
  assert.equal(buildBrief('一段文本。', 'nope').level, 'standard')
})

test('analysis is deterministic and does not leak global regex state', () => {
  const first = analyzeText(FULL_EXAMPLE)
  const second = analyzeText(FULL_EXAMPLE)
  assert.deepEqual(first, second)
})

test('buildBrief carries strength, local clues, the original text and hard boundaries', () => {
  const text = '实测把响应时间从 2 秒缩短到 0.8 秒，效果显著。'
  const standard = buildBrief(text)
  assert.equal(standard.ok, true)
  assert.equal(standard.kind, 'brief')
  assert.equal(standard.level, 'standard')
  assert.equal(standard.levelLabel, '标准')
  assert.match(standard.prompt, /【本地文风体检｜仅作线索】/)
  assert.match(standard.prompt, /【原文】/)
  assert.ok(standard.prompt.endsWith(text))
  assert.match(standard.prompt, /不得补造原文没有的数据/)
  assert.match(standard.prompt, /不要为了“像真人”硬塞口头禅、错别字/)
  assert.match(standard.prompt, /第 1 行“显著”/)

  const light = buildBrief(text, 'light')
  assert.equal(light.level, 'light')
  assert.match(light.prompt, /改写力度：轻修/)
  const deep = buildBrief(text, 'deep')
  assert.equal(deep.levelLabel, '深改')
  assert.match(deep.prompt, /改写力度：深改/)
})

test('formatAnalysis renders findings, protections, truncation and the caveat', () => {
  const text = Array(4).fill('值得注意的是').join('。')
  const analysis = analyzeText(text)
  const rendered = formatAnalysis(analysis)
  assert.match(rendered, /文风体检：找到 4 处可多看一眼的表达/)
  assert.match(rendered, /第 1 行 · 第 1 列 \[元话语垫句\] “值得注意的是”/)
  assert.match(rendered, /提醒：这些只是文风线索，不是 AI 作者判定/)
  assert.doesNotMatch(rendered, /只列出了前/)

  const truncated = formatAnalysis(analyzeText(Array(14).fill('值得注意的是').join('。'), { maxFindings: 5 }))
  assert.match(truncated, /只列出了前 5 处，共 14 处/)
  assert.equal((truncated.match(/^- 第 /gm) || []).length, 5)

  const clean = formatAnalysis(analyzeText('今天下午开会。'))
  assert.match(clean, /没有触发规则/)
  assert.match(clean, /不代表作者鉴定/)
  assert.match(formatAnalysis({ ok: false, reason: '读不出来' }), /读不出来/)
})

test('quotes inside code spans do not swallow following prose', () => {
  const inline = '先看 `const q = "`; 这个方案能“全面提升”效率，然后输出 "done"。'
  const inlineResult = analyzeText(inline)
  assert.deepEqual(
    inlineResult.findings.map((finding) => finding.ruleId),
    ['empty-praise'],
  )
  assert.equal(inlineResult.findings[0].matched, '全面提升')
  assert.equal(inlineResult.stats.protected.code, 1)
  assert.equal(inlineResult.stats.protected.quote, 1)

  const fenced = ['```js', 'const q = "', '```', '这个方案能“赋能”团队，然后输出 "done"。'].join('\n')
  const fencedResult = analyzeText(fenced)
  assert.deepEqual(
    fencedResult.findings.map((finding) => finding.ruleId),
    ['jargon'],
  )
  assert.equal(fencedResult.findings[0].matched, '赋能')
  assert.equal(fencedResult.stats.protected.code, 1)
})

test('HTML tags and generic type parameters count as code, not links', () => {
  const result = analyzeText('泛型 <T> 和 <div>标签</div> 里的“赋能”。')
  assert.deepEqual(
    result.findings.map((finding) => finding.ruleId),
    ['jargon'],
  )
  assert.deepEqual(result.stats.protected, { code: 3, link: 0, quote: 0 })

  const afterCode = analyzeText('先写 `<b`，再说 <div>“赋能”</div>。')
  assert.deepEqual(
    afterCode.findings.map((finding) => finding.ruleId),
    ['jargon'],
  )
  assert.deepEqual(afterCode.stats.protected, { code: 3, link: 0, quote: 0 })
})

test('quote protection stays in its paragraph and leaves short rhetorical quotes visible', () => {
  const crossed = analyzeText(
    '“这一段引用很长超过十二个字而且跨过了空行继续说赋能\n\n接着往下说还有全面提升”',
  )
  assert.deepEqual(
    crossed.findings.map((finding) => finding.ruleId),
    ['jargon', 'empty-praise'],
  )
  assert.equal(crossed.stats.protected.quote, 0)

  const spacedBlank = analyzeText(
    '“这一段引用很长超过十二个字而且中间有空行继续说赋能\n \t\n下面还有全面提升”',
  )
  assert.deepEqual(
    spacedBlank.findings.map((finding) => finding.ruleId),
    ['jargon', 'empty-praise'],
  )
  assert.equal(spacedBlank.stats.protected.quote, 0)

  const contained = analyzeText(
    '“这一段引用很长超过十二个字而且只跨了单行继续说赋能\n继续说完还有全面提升”',
  )
  assert.equal(contained.total, 0)
  assert.equal(contained.stats.protected.quote, 1)

  const cited = analyzeText('他写：「全面提升」；原文写着：“赋能。”')
  assert.equal(cited.total, 0)
  assert.equal(cited.stats.protected.quote, 2)

  const rhetorical = analyzeText('这个工具“赋能”团队，还「全面提升」效率。')
  assert.deepEqual(
    rhetorical.findings.map((finding) => finding.ruleId),
    ['jargon', 'empty-praise'],
  )
  assert.equal(rhetorical.stats.protected.quote, 0)

  const longQuote = analyzeText('他们把这个叫“赋能组织全面提升效率的万能说法”。')
  assert.equal(longQuote.total, 0)
  assert.equal(longQuote.stats.protected.quote, 1)
})

test('overlap resolution prefers higher-priority inner signals before restoring reading order', () => {
  const result = analyzeText('提高颠覆性性能；提升全面升级后的体验。')
  assert.deepEqual(
    result.findings.map((finding) => [finding.ruleId, finding.matched]),
    [
      ['hype', '颠覆性'],
      ['empty-praise', '全面升级'],
    ],
  )
})

test('local evidence only comes from the current sentence and visible text', () => {
  const previousSentence = analyzeText('上一轮做了测试并拿到 30% 的结果。这款工具能提升写作效率。')
  assert.ok(previousSentence.findings.some((finding) => finding.ruleId === 'effect-claim'))

  const url = analyzeText('这款工具能提升写作效率，详见 https://example.com/测试30%。')
  assert.ok(url.findings.some((finding) => finding.ruleId === 'effect-claim'))

  const code = analyzeText('这款工具能提升写作效率，参见 `测试 30%`。')
  assert.ok(code.findings.some((finding) => finding.ruleId === 'effect-claim'))

  const measured = analyzeText('这款工具能提升写作效率，实测把初稿时间从 25 分钟缩短到 9 分钟。')
  assert.equal(measured.findings.some((finding) => finding.ruleId === 'effect-claim'), false)
})

test('from/to wording is evidence only with a number or an explicit unit', () => {
  for (const phrase of [
    '从头到尾',
    '从零到一',
    '由浅至深',
    '从青年到老年',
    '从今天到明天',
    '从年初到年底',
  ]) {
    const result = analyzeText(`项目${phrase}都很顺利，这款工具能提升写作效率。`)
    assert.ok(
      result.findings.some((finding) => finding.ruleId === 'effect-claim'),
      phrase,
    )
  }

  const numeric = analyzeText('这个工具能提升写作效率，响应时间从 2 秒降到 0.8 秒。')
  assert.equal(numeric.findings.some((finding) => finding.ruleId === 'effect-claim'), false)

  const unitOnly = analyzeText('这个工具能提升写作效率，响应时间从毫秒级降到秒级。')
  assert.equal(unitOnly.findings.some((finding) => finding.ruleId === 'effect-claim'), false)

  const bareUnits = analyzeText('这个工具能提升写作效率，响应时间从毫秒到微秒。')
  assert.equal(bareUnits.findings.some((finding) => finding.ruleId === 'effect-claim'), false)
})

test('flags bureaucratic nominalization without treating every concrete action as empty', () => {
  const result = analyzeText(
    '团队进行了系统优化，实现了从追赶到并跑的跨越，发挥了至关重要的作用，奠定了坚实基础，并致力于为用户提供服务。',
  )
  assert.deepEqual(
    result.findings
      .filter((finding) => finding.ruleId === 'bureaucratic-nominalization')
      .map((finding) => finding.matched),
    [
      '进行了系统优化',
      '实现了从追赶到并跑的跨越',
      '发挥了至关重要的作用',
      '奠定了坚实基础',
      '致力于为用户提供',
    ],
  )

  const more = analyzeText('我们实现了启动流程的优化。')
  assert.deepEqual(
    more.findings.map((finding) => finding.ruleId),
    ['bureaucratic-nominalization'],
  )

  const concrete = analyzeText('团队改了缓存策略，启动时间从 2 秒降到 0.8 秒。')
  assert.equal(concrete.total, 0)
})

test('reports a bold-title list wall only at three consecutive items', () => {
  const wall = analyzeText('- **速度**：快\n- **稳定**：强\n- **成本**：低')
  assert.deepEqual(
    wall.findings.filter((finding) => finding.ruleId === 'bold-list-wall').map((finding) => finding.matched),
    ['- **速度**：', '- **稳定**：', '- **成本**：'],
  )
  assert.equal(wall.byGroup.template, 3)

  const numbered = analyzeText('1. **速度**：快\n2. **稳定**：强\n3. **成本**：低')
  assert.equal(numbered.findings.filter((finding) => finding.ruleId === 'bold-list-wall').length, 3)

  const interrupted = analyzeText('- **速度**：快\n- **稳定**：强\n普通段落\n- **成本**：低')
  assert.equal(interrupted.findings.some((finding) => finding.ruleId === 'bold-list-wall'), false)

  const throughCode = analyzeText(
    '- **速度**：快\n- **稳定**：强\n```text\n代码\n```\n- **成本**：低',
  )
  assert.equal(throughCode.findings.some((finding) => finding.ruleId === 'bold-list-wall'), false)

  const twoItems = analyzeText('- **速度**：快\n- **稳定**：强')
  assert.equal(twoItems.findings.some((finding) => finding.ruleId === 'bold-list-wall'), false)
})

test('flags internet-persona clichés as conservative stylistic clues', () => {
  const result = analyzeText('说实话，讲真，懂的都懂，这个方案直接起飞，功能狠狠拿捏。')
  assert.deepEqual(
    result.findings
      .filter((finding) => finding.ruleId === 'internet-persona')
      .map((finding) => finding.matched),
    ['说实话', '讲真', '懂的都懂', '直接起飞', '狠狠拿捏'],
  )
  assert.equal(analyzeText('他讲真话，也给出了具体数据。').total, 0)
})

test('avoids technical and statistical uses of degree words', () => {
  const technical = analyzeText(
    '论文报告了显著性检验、统计学显著差异和统计上显著的结果，并用极大似然估计和极大团；深度学习、深度克隆、深度优先搜索、深度缓冲、深度检测、深度思考和深度图都用到了。',
  )
  assert.equal(
    technical.findings.filter((finding) => finding.ruleId === 'hollow-degree').length,
    0,
  )

  const puff = analyzeText('效果显著，需要深度打磨。')
  assert.deepEqual(
    puff.findings.filter((finding) => finding.ruleId === 'hollow-degree').map((finding) => finding.matched),
    ['显著', '深度'],
  )
})

test('contrast templates do not run across a semicolon', () => {
  const semicolon = analyzeText('问题不是性能不足；而是配置写错了。')
  assert.equal(semicolon.findings.some((finding) => finding.ruleId === 'contrast-template'), false)

  const comma = analyzeText('问题不是性能不足，而是配置写错了。')
  assert.deepEqual(
    comma.findings.map((finding) => finding.ruleId),
    ['contrast-template'],
  )
})
