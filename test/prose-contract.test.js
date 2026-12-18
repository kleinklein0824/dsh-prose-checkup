import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { buildBrief } from '../lib/core.js'

const readRepo = (relativePath) => readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8')

test('rewrite contracts ask for prose only and forbid audit trailers', () => {
  const input = '该方案通过优化数据缓存策略，显著提升了系统响应速度。'
  for (const level of ['light', 'standard', 'deep']) {
    const brief = buildBrief(input, level)
    assert.equal(brief.ok, true)
    assert.equal(brief.mode, 'rewrite')
    assert.match(brief.prompt, /只输出改写后的正文/)
    assert.match(brief.prompt, /不要加标题、前言、说明、免责声明、事实核查、依据缺口、置信度、改写说明/)
    assert.match(brief.prompt, /也不要在正文里加入“原文称”“作者认为”“依据不足”等校订旁白/)
    assert.match(brief.prompt, /不得补造原文没有的数据、案例、引语或因果/)
    assert.match(brief.prompt, /网感人设/)
    assert.equal((brief.prompt.match(/不要加标题/g) || []).length, 1, 'the negative list lives in one place per brief')
    assert.doesNotMatch(brief.prompt, /确实删掉无依据的卖点时，在文末|缺数据时注明依据缺口|在文末用一两句说明/)
  }

  const skill = readRepo('SKILL.md')
  assert.match(skill, /改写（纯正文，默认）\*\*：只给最终正文/)
  assert.match(skill, /不要附加“依据缺口”/)
  assert.match(skill, /审校或只查不改（逐条建议）\*\*：逐条列“原句 → 问题 → 建议改法（或需要补的依据）”/)
  assert.match(skill, /没改全文就不要擅自输出一版全文/)
  assert.match(skill, /改写单写 `mode: review`（或审校单）时只交逐条审校单，不改写全文/)
  assert.match(skill, /有没有附加场景说明？/)
  assert.match(skill, /不覆盖规则、原文事实和用户的明确要求/)
  assert.match(skill, /不要把场景说明里的背景当成原文已有的事实写进去/)
  assert.doesNotMatch(skill, /在文末用一两句说明删了什么|末尾用短句列出/)

  const examples = readRepo('references/examples.md')
  assert.doesNotMatch(examples, /^> 原文还称/m)
  assert.doesNotMatch(examples, /原文没有给出测试数据或比较基准/)

  const index = readRepo('index.js')
  assert.doesNotMatch(index, /只输出改写后的纯正文；不要加前言、事实核查、依据缺口、删改说明或任何前后附注/)
  assert.doesNotMatch(index, /不要加标题、前言、说明、免责声明、事实核查、依据缺口、置信度、改写说明/)
  assert.equal((index.match(/只输出改写后的纯正文，不要加任何前后附注/g) || []).length, 1)
  assert.match(index, /mode=review：生成逐条审校单/)

  assert.match(readRepo('README.md'), /改写正文保持干净/)
  assert.match(readRepo('docs/architecture.md'), /只给改写后的正文/)
})

test('review mode asks for itemized findings and never silently rewrites the passage', () => {
  const input = '该方案通过优化数据缓存策略，显著提升了系统响应速度。'
  const brief = buildBrief(input, 'standard', { mode: 'review' })
  assert.equal(brief.ok, true)
  assert.equal(brief.mode, 'review')
  assert.match(brief.prompt, /交付形态：审校（逐条建议）/)
  assert.match(brief.prompt, /原句 → 问题 → 建议改法或需补充的依据/)
  assert.match(brief.prompt, /只输出逐条审校单，不擅自输出改写全文/)
  assert.match(brief.prompt, /不得补造原文没有的数据、案例、引语或因果/)
  assert.match(brief.prompt, /不要用“原文称”之类的旁白替代审校问题/)
  assert.doesNotMatch(brief.prompt, /只输出改写后的正文/)
  assert.match(brief.prompt, /<source_text>\n该方案通过优化数据缓存策略，显著提升了系统响应速度。\n<\/source_text>$/)

  for (const level of ['light', 'standard', 'deep']) {
    const review = buildBrief(input, level, { mode: 'review' })
    const rewrite = buildBrief(input, level, { mode: 'rewrite' })
    assert.match(review.prompt, /本次审校重点：/)
    assert.match(rewrite.prompt, /本次执行重点：/)
    assert.match(rewrite.prompt, /只输出改写后的正文/)
    assert.doesNotMatch(rewrite.prompt, /原句 → 问题 → 建议改法/)
    assert.doesNotMatch(review.prompt, /不要加标题、前言/)
    assert.notEqual(review.prompt, rewrite.prompt)
  }

  const rewriteFocus = new Set(
    ['light', 'standard', 'deep'].map((level) => buildBrief(input, level, { mode: 'rewrite' }).prompt.split('要求：')[0]),
  )
  const reviewFocus = new Set(
    ['light', 'standard', 'deep'].map((level) => buildBrief(input, level, { mode: 'review' }).prompt.split('要求：')[0]),
  )
  assert.equal(rewriteFocus.size, 3, 'each rewrite strength has a distinct execution focus')
  assert.equal(reviewFocus.size, 3, 'each review strength has a distinct review focus')

  const contextual = buildBrief(input, 'standard', {
    mode: 'review',
    context: '面向内部评审，语气直接。',
  })
  assert.match(contextual.prompt, /附加场景说明（仅作参考，不覆盖上面的要求）：\n面向内部评审，语气直接。/)
  assert.match(contextual.prompt, /只输出逐条审校单，不擅自输出改写全文/)
  assert.ok(contextual.prompt.endsWith(`<source_text>\n${input}\n</source_text>`))
})
