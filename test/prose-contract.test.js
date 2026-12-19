import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { buildBrief, analyzeText } from '../lib/core.js'

const readRepo = (relativePath) => readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8')

const ACADEMIC_OUTLINE = '本课程旨在引导同学们对博弈论这一分析框架进行系统性理解。首先，在理论层面，我们需要指出，任何理论模型均非现实世界的精确复刻。其次，在方法层面，我们强调理论模型的边界条件的重要性，同时需要说明的是，均衡分析是通过制度、组织与行动者之间的互动来实现的。最后，值得强调的是，本文不对具体案例的细节展开讨论，而是聚焦于分析工具的训练。综上所述，本课程旨在帮助同学们建立完整的分析框架，为后续深入研究奠定坚实基础。具体而言，同学们需要掌握纳什均衡、逆向归纳、囚徒困境、重复博弈、混合策略、完全信息与不完全信息等核心概念，并理解理性选择、激励相容、信息不对称、承诺可信性、动态博弈与机制设计等问题。'
const PLAIN_INPUT = '今天下午三点开会，请把上季度的数字带上。'

test('rewrite contracts lead with positive actions, keep one compact red-line block, and ask for prose only', () => {
  const input = '该方案通过优化数据缓存策略，显著提升了系统响应速度。'
  for (const level of ['light', 'standard', 'deep']) {
    const brief = buildBrief(input, level)
    assert.equal(brief.ok, true)
    assert.equal(brief.mode, 'rewrite')
    assert.match(brief.prompt, /本次执行重点：/)
    assert.match(brief.prompt, /只输出改写后的正文/)
    assert.match(brief.prompt, /不要加标题、前言、说明、免责声明、事实核查、依据缺口、置信度、改写说明/)
    assert.match(brief.prompt, /也不要在正文里加入“原文称”“作者认为”“依据不足”等校订旁白/)
    assert.match(brief.prompt, /不补造原文没有的数据、案例、例子、引语、细节、因果或立场/)
    assert.match(brief.prompt, /保真优先于更短、更顺口/)
    assert.match(brief.prompt, /数学公式与引文标记（如 \$\.\.\.\$、\\\(\.\.\.\\\)、\\\[\.\.\.\\\]、\[1\]、\(Smith, 2020\)）原样保留/)
    assert.equal((brief.prompt.match(/不补造原文没有的数据/g) || []).length, 1, 'the no-invention rule lives in one place per brief')
    assert.equal((brief.prompt.match(/不要加标题/g) || []).length, 1, 'the negative list lives in one place per brief')
    assert.doesNotMatch(brief.prompt, /不得补造原文没有的数据/)
    assert.doesNotMatch(brief.prompt, /不得补造原文没有的例子、细节或立场/)
    assert.doesNotMatch(brief.prompt, /去掉模板骨架、空评价/)
    assert.equal((brief.prompt.match(/为了显得简洁、自然、像人话而删掉/g) || []).length, 1, 'the brevity red line lives in one place per brief')
    assert.doesNotMatch(brief.prompt, /确实删掉无依据的卖点时，在文末|缺数据时注明依据缺口|在文末用一两句说明/)

    // Positive first: action focus, then the red lines, then clues, then the source.
    const focusAt = brief.prompt.indexOf('本次执行重点：')
    const requirementsAt = brief.prompt.indexOf('要求：')
    const cluesAt = brief.prompt.indexOf('【本地文风体检｜仅作线索】')
    const sourceAt = brief.prompt.lastIndexOf('<source_text>')
    assert.ok(focusAt >= 0 && focusAt < requirementsAt && requirementsAt < cluesAt && cluesAt < sourceAt)
  }

  const light = buildBrief(input, 'light').prompt
  const standard = buildBrief(input, 'standard').prompt
  const deep = buildBrief(input, 'deep').prompt
  assert.match(light, /轻修——只修最明显的模板、重复和别扭句/)
  assert.match(standard, /先按原文逻辑拆模板骨架/)
  assert.match(deep, /结构、段落和语序都可重搭/)

  for (const level of ['light', 'standard', 'deep']) {
    const review = buildBrief(input, level, { mode: 'review' })
    assert.doesNotMatch(review.prompt, /不要加标题、前言/)
    assert.match(review.prompt, /只列真正值得改的地方/)
  }
})

test('review mode asks for itemized findings followed by a faithful copy-ready final', () => {
  const input = '该方案通过优化数据缓存策略，显著提升了系统响应速度。'
  const brief = buildBrief(input, 'standard', { mode: 'review' })
  assert.equal(brief.ok, true)
  assert.equal(brief.mode, 'review')
  assert.match(brief.prompt, /交付形态：审校＋可复制定稿/)
  assert.match(brief.prompt, /原句 → 问题 → 建议改法或需补充的依据/)
  assert.match(brief.prompt, /先读懂附加场景与本轮意图，再动笔：按本次审校重点给出逐条审校单，末尾必须另附最终成稿/)
  assert.match(brief.prompt, /唯一例外：附加场景与本轮编辑要求明确说“只要审校意见、不要成稿”时，按用户要求省略定稿/)
  assert.match(brief.prompt, /## 去 AI 味改写全文（可直接复制）/)
  assert.match(brief.prompt, /围栏代码块/)
  assert.match(brief.prompt, /块内只放完整改写全文，可直接复制，不省略、不留占位符、不写“同上”/)
  assert.match(brief.prompt, /不为了短、顺口或“更像人话”删掉有信息的句子，不把文章压成提纲/)
  assert.match(brief.prompt, /不补造原文没有的数据、案例、例子、引语、细节或因果/)
  assert.match(brief.prompt, /不得编造/)
  assert.match(brief.prompt, /数学公式与引文标记（如 \$\.\.\.\$、\\\(\.\.\.\\\)、\\\[\.\.\.\\\]、\[1\]、\(Smith, 2020\)）原样保留/)
  assert.match(brief.prompt, /块内不要写审校问题、依据缺口或“原文称”之类旁白/)
  assert.doesNotMatch(brief.prompt, /只输出改写后的正文/)
  assert.doesNotMatch(brief.prompt, /不补造原文没有的例子、细节或立场/)
  assert.match(brief.prompt, /<source_text>\n该方案通过优化数据缓存策略，显著提升了系统响应速度。\n<\/source_text>$/)

  for (const level of ['light', 'standard', 'deep']) {
    const review = buildBrief(input, level, { mode: 'review' })
    const rewrite = buildBrief(input, level, { mode: 'rewrite' })
    assert.match(review.prompt, /本次审校重点：/)
    assert.match(rewrite.prompt, /本次执行重点：/)
    assert.match(rewrite.prompt, /只输出改写后的正文/)
    assert.doesNotMatch(rewrite.prompt, /原句 → 问题 → 建议改法/)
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
  for (const lang of ['zh', 'en']) {
    for (const level of ['light', 'standard', 'deep']) {
      const brief = buildBrief(PLAIN_INPUT, level, {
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

  const zh = buildBrief(PLAIN_INPUT, 'light', { mode: 'review' })
  assert.match(zh.prompt, /按上方要求 1 需要附定稿时，仍须附上完整成稿/)
  assert.match(zh.prompt, /是否附完整成稿、何时省略，按上方要求 1 的约定执行/)
  const en = buildBrief(PLAIN_INPUT, 'light', { mode: 'review', lang: 'en' })
  assert.match(en.prompt, /when requirement 1 calls for a final passage, still append the complete rewrite block/)
  assert.match(en.prompt, /Include the complete copy-ready rewrite only as requirement 1 above provides/)
})

test('structure clues are surfaced as clues only in briefs, both languages, without changing the red lines', () => {
  const analysis = analyzeText(ACADEMIC_OUTLINE)
  assert.equal(analysis.ok, true)
  assert.ok(Array.isArray(analysis.structureSignals))
  const ids = analysis.structureSignals.map((item) => item.id)
  assert.deepEqual(ids.sort(), ['dense-enumeration', 'modifier-nest'])

  const multiSignal = '本课程旨在引导同学们对建立在长期观察与反复验证基础之上的关于组织如何适应技术变化的分析框架进行系统性理解，并在方法层面强调理论模型的边界条件的重要性以及同时说明均衡分析是通过制度、组织与行动者之间的互动来实现且依赖理性选择与激励相容与信息不对称等核心概念。\n\n团队对方案进行评估，对系统进行验证，对流程进行重构。\n\n课程讨论制度、政策、组织、数据、伦理与平台。另一段讨论制度、政策、组织、数据、伦理与平台。'
  const multi = analyzeText(multiSignal)
  assert.deepEqual(multi.structureSignals.map((item) => item.id).sort(), ['dense-enumeration', 'light-verb-density', 'long-sentence-wall', 'modifier-nest'])
  for (const signal of multi.structureSignals) {
    assert.equal(typeof signal.title, 'string')
    assert.equal(typeof signal.message, 'string')
    assert.ok(signal.count === undefined || typeof signal.count === 'number')
  }

  for (const lang of ['zh', 'en']) {
    for (const level of ['light', 'standard', 'deep']) {
      for (const mode of ['rewrite', 'review']) {
        const brief = buildBrief(ACADEMIC_OUTLINE, level, { lang, mode })
        assert.equal(brief.ok, true)
        assert.ok(Array.isArray(brief.structureSignals) && brief.structureSignals.length === analysis.structureSignals.length)
        const marker = lang === 'en' ? 'structure clues only, not an AI score' : '仅作结构线索，不是 AI 打分'
        assert.ok(brief.prompt.includes(marker), `${lang}/${level}/${mode} labels structure lines as clues only`)
        assert.match(brief.prompt, lang === 'en' ? /Text-level structure clues/ : /篇章结构线索/)
        const structureStart = brief.prompt.indexOf(lang === 'en' ? 'Text-level structure clues' : '篇章结构线索')
        const structureEnd = brief.prompt.lastIndexOf('<source_text>')
        const structureBlock = brief.prompt.slice(structureStart, structureEnd)
        const lines = structureBlock.split('\n').filter((line) => line.startsWith('- '))
        assert.ok(lines.length >= 2 && lines.length <= 3, '1-3 compact structure lines')
        assert.match(structureBlock, lang === 'en' ? /not a deletion list|not a checklist|clues only/i : /仅作|线索/)
      }
    }
  }

  const plain = buildBrief(PLAIN_INPUT, 'standard')
  assert.equal(plain.structureSignals.length, 0)
  assert.doesNotMatch(plain.prompt, /篇章结构线索/)
  assert.doesNotMatch(plain.prompt, /仅作结构线索，不是 AI 打分/)
  const plainEn = buildBrief(PLAIN_INPUT, 'standard', { lang: 'en' })
  assert.doesNotMatch(plainEn.prompt, /Text-level structure clues/)
})

test('review briefs escalate structural review items by strength, and keep content trade-offs as author decisions', () => {
  for (const level of ['light', 'standard', 'deep']) {
    const brief = buildBrief(ACADEMIC_OUTLINE, level, { mode: 'review' })
    if (level === 'light') {
      assert.doesNotMatch(brief.prompt, /先列结构级条目/)
      assert.doesNotMatch(brief.prompt, /需作者拍板/)
    } else {
      assert.match(brief.prompt, /先列结构级条目/)
      assert.match(brief.prompt, /需作者拍板/)
      assert.match(brief.prompt, /未获授权前定稿不擅自删编、不补例子或数据、不替作者立立场/)
    }
  }
  const deep = buildBrief(ACADEMIC_OUTLINE, 'deep', { mode: 'review' }).prompt
  assert.match(deep, /最终围栏定稿按结构重组方案通篇重写/)
})

test('EN briefs mirror the positive-first focus, concise red lines and structure-clue labels', () => {
  const input = '该方案通过优化数据缓存策略，显著提升了系统响应速度。'
  for (const level of ['light', 'standard', 'deep']) {
    for (const mode of ['rewrite', 'review']) {
      const brief = buildBrief(input, level, { mode, lang: 'en' })
      assert.equal(brief.ok, true)
      assert.equal(brief.lang, 'en')
      assert.match(brief.prompt, /^(?:Please )?(?:rewrite|review)/i)
    }
  }
  const rewrite = buildBrief(input, 'standard', { lang: 'en' }).prompt
  assert.match(rewrite, /Focus for this pass:/)
  assert.match(rewrite, /Fidelity red lines: .*keep math formulas and citation markers/)
  assert.match(rewrite, /Do not invent data, cases, examples, quotations, details, causal links, or positions absent from the source\./)
  assert.match(rewrite, /Fidelity comes before brevity or smoothness/)
  assert.match(rewrite, /Delivery: output only the rewritten prose\./)
  assert.equal((rewrite.match(/Do not invent data/g) || []).length, 1)
  assert.doesNotMatch(rewrite, /不得补造/)

  const review = buildBrief(input, 'standard', { mode: 'review', lang: 'en' }).prompt
  assert.match(review, /Delivery form: Review with a fenced final passage|Delivery form: Review/)
  assert.match(review, /Output an itemized review, then append the final passage/)
  assert.match(review, /## Full Rewrite \(Copy-Ready\)/)
  assert.match(review, /Original sentence → Issue → Suggested revision or evidence needed/)
  assert.match(review, /structural items first/)
  assert.match(review, /author decision needed/)
  assert.match(review, /when requirement 1 calls for a final passage, still append the complete rewrite block/)
  assert.doesNotMatch(review, /output only the rewritten prose/i)
})

test('repository prose contracts document the concise prompt, structure clues and protected spans', () => {
  const skill = readRepo('SKILL.md')
  assert.match(skill, /数学公式与引文编号原样保留/)
  assert.match(skill, /不加前言、后记、依据缺口/)
  assert.match(skill, /保真优先于简短/)
  assert.match(skill, /结构线索摘要/)
  assert.match(skill, /不是 AI 打分/)

  const examples = readRepo('references/examples.md')
  assert.doesNotMatch(examples, /^> 原文还称/m)

  const index = readRepo('index.js')
  assert.match(index, /数学公式与引文编号原样保留/)
  assert.equal((index.match(/只输出改写后的纯正文，不要加任何前后附注/g) || []).length, 1)

  assert.match(readRepo('README.md'), /改写正文保持干净/)
  assert.match(readRepo('docs/architecture.md'), /只给改写后的正文/)
})

test('academic example 9 keeps every term and boundary while the positive rewrite triggers zero local findings', () => {
  const examples = readRepo('references/examples.md')
  const section = examples.slice(examples.indexOf('## 9. 学术课程导论'))
  const positive = section
    .split('**深改保真正面示范**')[1]
    .split('**判断**')[0]
    .split('\n')
    .filter((line) => line.startsWith('>'))
    .map((line) => line.replace(/^>\s?/, ''))
    .join('\n')
    .trim()

  const analysis = analyzeText(positive, { maxFindings: Infinity })
  assert.equal(analysis.total, 0, JSON.stringify(analysis.findings.map((finding) => [finding.ruleId, finding.matched])))
  assert.equal(analysis.stats.lightVerbStructures, 0)
  assert.equal(analysis.findings.some((finding) => ['template', 'hollow', 'jargon'].includes(finding.group)), false)
  assert.deepEqual(analysis.structureSignals.map((signal) => signal.id), ['modifier-nest'])

  for (const term of [
    '数字治理',
    '制度分析',
    '政策过程',
    '组织行为',
    '数据伦理',
    '社会影响',
    '平台监管',
    '数据开放',
    '隐私保护',
    '算法问责',
    '公共参与',
    '概念辨析',
    '因果推断',
    '比较分析',
    '案例研究',
    '规范评估',
    '条件性推断',
    '无边界概括',
    '制度、技术与公共价值',
  ]) {
    assert.ok(positive.includes(term), `positive example must keep ${term}`)
  }
  assert.match(positive, /制度环境与信息结构彼此塑形/)
  assert.match(positive, /它便只能充当解释特定问题的条件性工具，并无普遍有效的固定答案/)
  assert.match(positive, /数字治理的复杂性同样不能简化成技术问题/)
  assert.match(positive, /只孤立考察技术工具，就会漏掉制度与组织以及行动者之间的互动/)
  assert.match(positive, /它也只是条件性推断，不能充当对复杂治理实践的无边界概括/)
  assert.doesNotMatch(positive, /本课程旨在|在方法论层面|在应用层面|进行(?:系统性|深入)|列为[^。]+等|问题时，|首先[，,]|最后[，,]|综上所述/)

  for (const marker of ['工具嵌议题', '句法角色分化', '边界就地绑定']) {
    assert.ok(readRepo('SKILL.md').includes(marker), `SKILL.md must document ${marker}`)
  }
  assert.match(readRepo('references/prose-principles.md'), /正反对照/)
})
