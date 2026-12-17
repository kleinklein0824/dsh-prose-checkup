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
    assert.match(brief.prompt, /只输出改写后的正文/)
    assert.match(brief.prompt, /不要加标题、前言、说明、免责声明、事实核查、依据缺口、置信度、改写说明/)
    assert.match(brief.prompt, /也不要在正文里加入“原文称”“作者认为”“依据不足”等校订旁白/)
    assert.doesNotMatch(brief.prompt, /确实删掉无依据的卖点时，在文末|缺数据时注明依据缺口|在文末用一两句说明/)
  }

  const skill = readRepo('SKILL.md')
  assert.match(skill, /改写\*\*：只给最终正文/)
  assert.match(skill, /不要附加“依据缺口”/)
  assert.doesNotMatch(skill, /在文末用一两句说明删了什么|末尾用短句列出/)

  const examples = readRepo('references/examples.md')
  assert.doesNotMatch(examples, /^> 原文还称/m)
  assert.doesNotMatch(examples, /原文没有给出测试数据或比较基准/)

  const index = readRepo('index.js')
  assert.equal((index.match(/只输出改写后的纯正文；不要加前言、事实核查、依据缺口、删改说明或任何前后附注/g) || []).length, 2)

  assert.match(readRepo('README.md'), /改写正文保持干净/)
  assert.match(readRepo('docs/architecture.md'), /只给改写后的正文/)
})
