import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { buildBrief } from '../lib/core.js'

const readRepo = (relativePath) => readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8')

test('rewrite contracts ask for prose only, prioritize fidelity, and forbid audit trailers', () => {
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
    assert.match(brief.prompt, /保真优先于更短、更顺口/)
    assert.match(brief.prompt, /不得补造原文没有的例子、细节或立场/)
    assert.match(brief.prompt, /不要为了显得简洁、自然、像人话而删掉有信息的句子/)
    assert.equal((brief.prompt.match(/不要加标题/g) || []).length, 1, 'the negative list lives in one place per brief')
    assert.doesNotMatch(brief.prompt, /确实删掉无依据的卖点时，在文末|缺数据时注明依据缺口|在文末用一两句说明/)
  }

  const skill = readRepo('SKILL.md')
  assert.match(skill, /改写（纯正文，默认）\*\*：只给最终正文/)
  assert.match(skill, /不要附加“依据缺口”/)
  assert.match(skill, /保真优先于简短，合适优先于“像人话”/)
  assert.match(skill, /审校（逐条建议＋可复制定稿）\*\*：先逐条列“原句 → 问题 → 建议改法（或需要补的依据）”/)
  assert.match(skill, /在单独一行写 `## 去 AI 味改写全文（可直接复制）`/)
  assert.match(skill, /代码块里只放最终正文，可直接复制，不省略、不留占位符、不写“同上”/)
  assert.match(skill, /用户明确只要审校意见、不要成稿时，按用户要求省略定稿/)
  assert.match(skill, /不要靠删内容来让文章变短/)
  assert.match(skill, /任何力度都不以“更短”为目标/)
  assert.match(skill, /context` 不覆盖规则、原文事实和用户的明确要求/)
  assert.match(skill, /不要把场景说明里的背景当成原文已有的事实写进去/)
  assert.match(skill, /`context` 是持续编辑的入口/)
  assert.match(skill, /只动本轮要求的部分/)
  assert.match(skill, /不默认改成口语，不变成另一种腔调/)
  assert.doesNotMatch(skill, /没改全文就不要擅自输出一版全文|只交逐条审校单，不改写全文/)
  assert.doesNotMatch(skill, /在文末用一两句说明删了什么|末尾用短句列出/)

  const examples = readRepo('references/examples.md')
  assert.doesNotMatch(examples, /^> 原文还称/m)
  assert.doesNotMatch(examples, /原文没有给出测试数据或比较基准/)

  const index = readRepo('index.js')
  assert.doesNotMatch(index, /只输出改写后的纯正文；不要加前言、事实核查、依据缺口、删改说明或任何前后附注/)
  assert.doesNotMatch(index, /不要加标题、前言、说明、免责声明、事实核查、依据缺口、置信度、改写说明/)
  assert.equal((index.match(/只输出改写后的纯正文，不要加任何前后附注/g) || []).length, 1)
  assert.match(index, /mode=review：先逐条审校（原句 → 问题 → 建议改法或需补充的依据），末尾按指定小标题附可直接复制的完整定稿/)
  assert.match(index, /改为审校＋可复制定稿/)
  assert.doesNotMatch(index, /不擅自输出改写全文/)

  assert.match(readRepo('README.md'), /改写正文保持干净/)
  assert.match(readRepo('docs/architecture.md'), /只给改写后的正文/)
})

test('review mode asks for itemized findings followed by a faithful copy-ready final', () => {
  const input = '该方案通过优化数据缓存策略，显著提升了系统响应速度。'
  const brief = buildBrief(input, 'standard', { mode: 'review' })
  assert.equal(brief.ok, true)
  assert.equal(brief.mode, 'review')
  assert.match(brief.prompt, /交付形态：审校＋可复制定稿/)
  assert.match(brief.prompt, /原句 → 问题 → 建议改法或需补充的依据/)
  assert.match(brief.prompt, /先输出逐条审校单，末尾必须另附最终成稿/)
  assert.match(brief.prompt, /唯一例外：附加场景与本轮编辑要求明确说“只要审校意见、不要成稿”时，按用户要求省略定稿/)
  assert.match(brief.prompt, /## 去 AI 味改写全文（可直接复制）/)
  assert.match(brief.prompt, /围栏代码块/)
  assert.match(brief.prompt, /块内只放完整改写全文，可直接复制，不省略、不留占位符、不写“同上”/)
  assert.match(brief.prompt, /不为了短、顺口或“更像人话”删掉有信息的句子/)
  assert.match(brief.prompt, /不补造原文没有的数据、案例、例子、引语、细节或因果/)
  assert.match(brief.prompt, /不把文章压成提纲/)
  assert.match(brief.prompt, /不得编造/)
  assert.match(brief.prompt, /块内不要写审校问题、依据缺口或“原文称”之类旁白/)
  assert.doesNotMatch(brief.prompt, /不擅自输出改写全文/)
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
  assert.match(contextual.prompt, /附加场景与本轮编辑要求（在受众、语气、结构和用词上优先遵循；不覆盖事实、引用与禁止编造边界）：\n面向内部评审，语气直接。/)
  assert.match(contextual.prompt, /末尾必须另附最终成稿/)
  assert.match(contextual.prompt, /块内只放完整改写全文/)
  assert.ok(contextual.prompt.endsWith(`<source_text>\n${input}\n</source_text>`))
})

test('review prompt keeps the comments-only exception consistent across focus and clue lines', () => {
  const plain = '今天下午三点开会，请把上季度的数字带上。'
  for (const lang of ['zh', 'en']) {
    for (const level of ['light', 'standard', 'deep']) {
      const brief = buildBrief(plain, level, {
        mode: 'review',
        lang,
        context: '只要审校意见，不要成稿。',
      })
      assert.equal(brief.ok, true)
      assert.match(brief.prompt, /唯一例外|The only exception/)
      assert.doesNotMatch(
        brief.prompt,
        /仍附可直接复制的完整改写稿|照样在指定标题下附上完整|照样附上完整成稿|Still append the complete, copy-ready final passage|then still append the complete rewrite block|still append the complete copy-ready rewrite/,
      )
    }
  }

  const zh = buildBrief(plain, 'light', { mode: 'review' })
  assert.match(zh.prompt, /按上方要求 1 需要附定稿时，仍须附上完整成稿/)
  assert.match(zh.prompt, /是否附完整成稿、何时省略，按上方要求 1 的约定执行/)
  const en = buildBrief(plain, 'light', { mode: 'review', lang: 'en' })
  assert.match(en.prompt, /when requirement 1 calls for a final passage, still append the complete rewrite block/)
  assert.match(en.prompt, /Include the complete copy-ready rewrite only as requirement 1 above provides/)
})
