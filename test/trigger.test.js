import test from 'node:test'
import assert from 'node:assert/strict'

import { apply, COMMAND_NAME, LONG_TEXT_THRESHOLD } from '../index.js'
import { buildBrief, parseProseInvocation } from '../lib/core.js'

function createHost({ withEvents = true, withCommands = true } = {}) {
  const state = {
    tools: [],
    routes: [],
    skills: [],
    commands: [],
    listeners: new Map(),
    steered: [],
    effects: 0,
    injections: [],
  }
  const webServer = { register(route) { state.routes.push(route); return () => {} } }
  const skills = { register(definition) { state.skills.push(definition); return () => {} } }
  const commands = { register(definition) { state.commands.push(definition); return () => {} } }
  const ctx = {
    effect(callback) {
      state.effects += 1
      const dispose = callback()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    get(service) {
      if (service === 'webServer') return webServer
      if (service === 'skills') return skills
      if (service === 'commands' && withCommands) return commands
      return undefined
    },
    tools: { register(definition) { state.tools.push(definition); return () => {} } },
    inject(services, callback) {
      state.injections.push(services)
      if (services.includes('webServer')) callback(ctx)
      else if (services.includes('skills')) callback(ctx)
      else if (services.includes('commands') && withCommands) callback(ctx)
    },
  }
  if (withEvents) {
    ctx.on = (event, handler) => {
      state.listeners.set(event, handler)
      return () => state.listeners.delete(event)
    }
  }
  const agent = { steer(message) { state.steered.push(message) } }
  return { ctx, state, agent }
}

test('parseProseInvocation accepts canonical and natural Chinese triggers only at the start', () => {
  assert.deepEqual(parseProseInvocation('dsh-prose-checkup：值得注意的是，工具全面提升效率。'), {
    matched: true,
    trigger: 'dsh-prose-checkup',
    level: 'standard',
    mode: 'rewrite',
    text: '值得注意的是，工具全面提升效率。',
    empty: false,
  })
  assert.deepEqual(parseProseInvocation('@dsh-prose-checkup deep 原文'), {
    matched: true,
    trigger: 'dsh-prose-checkup',
    level: 'deep',
    mode: 'rewrite',
    text: '原文',
    empty: false,
  })
  assert.equal(parseProseInvocation('人话体检【轻修】原文').level, 'light')
  assert.equal(parseProseInvocation('请用 dsh-prose-checkup 原文').text, '原文')
  assert.equal(parseProseInvocation('文风体检：标准 原文').level, 'standard')
  assert.equal(parseProseInvocation('dsh-prose-checkup').empty, true)
  assert.equal(parseProseInvocation('我觉得 dsh-prose-checkup 不错').matched, false)
  assert.equal(parseProseInvocation('dsh-prose-checkupx：原文').matched, false)
  assert.equal(parseProseInvocation('正文里提到人话体检，但不是触发。').matched, false)
})

test('slash-command input parses strength without requiring a trigger word', () => {
  assert.equal(parseProseInvocation('deep 原文', { requireTrigger: false }).level, 'deep')
  assert.equal(parseProseInvocation('轻修：原文', { requireTrigger: false }).level, 'light')
  assert.equal(parseProseInvocation('原文', { requireTrigger: false }).level, 'standard')
  assert.equal(parseProseInvocation('standard', { requireTrigger: false }).empty, true)
})

test('parseProseInvocation strips natural Chinese request bridges only with a clear terminator', () => {
  const cases = [
    [
      '帮我用人话体检改写一下这段：原文',
      '原文',
      'rewrite',
      'standard',
    ],
    [
      '请用 dsh-prose-checkup 润色：原文',
      '原文',
      'rewrite',
      'standard',
    ],
    [
      '人话体检【深改】帮我改一下：\n原文',
      '原文',
      'rewrite',
      'deep',
    ],
    [
      '人话体检帮我改写一下这段：值得注意的是，这项工具能够全面提升效率。',
      '值得注意的是，这项工具能够全面提升效率。',
      'rewrite',
      'standard',
    ],
    [
      '请用 dsh-prose-checkup 把下面这段文字润色一下：值得注意的是，原文。',
      '值得注意的是，原文。',
      'rewrite',
      'standard',
    ],
    [
      '使用人话体检，帮我将这段文字精简一番：原文',
      '原文',
      'rewrite',
      'standard',
    ],
    [
      '人话体检 deep 帮我审校一下这段：值得注意的是，原文。',
      '值得注意的是，原文。',
      'review',
      'deep',
    ],
    [
      '@dsh-prose-checkup 请帮我把下面这段内容改写一下： 原文',
      '原文',
      'rewrite',
      'standard',
    ],
  ]
  for (const [input, text, mode, level] of cases) {
    const parsed = parseProseInvocation(input)
    assert.equal(parsed.matched, true, input)
    assert.equal(parsed.text, text, input)
    assert.equal(parsed.mode, mode, input)
    assert.equal(parsed.level, level, input)
    assert.equal(parsed.empty, false, input)
  }

  // An explicit delivery mode wins over a verb that would otherwise imply one.
  const explicitRewrite = parseProseInvocation('人话体检 rewrite 帮我审校一下这段：原文')
  assert.equal(explicitRewrite.mode, 'rewrite')
  assert.equal(explicitRewrite.text, '原文')
  const explicitReview = parseProseInvocation('人话体检 review 帮我改写一下这段：原文')
  assert.equal(explicitReview.mode, 'review')
  assert.equal(explicitReview.text, '原文')

  // Ordinary conversation about the plugin, or prose that merely starts with
  // a verb-like word, must not lose its text or turn into an explicit trigger.
  for (const input of [
    '我觉得人话体检改写效果不错',
    '今天试一下人话体检改写一下这段：原文',
    '今天测一下 dsh-prose-checkup 的逻辑',
    '人话体检改写效果不错',
    '人话体检帮我改写一下这段文字写得不错',
    '人话体检帮我看看这篇文章讲的是什么',
  ]) {
    assert.equal(parseProseInvocation(input).matched, false, input)
  }

  // Slash-command input keeps its historical parsing: the request bridge is
  // only peeled off after an explicit trigger token.
  const slash = parseProseInvocation('帮我润色一下：原文', { requireTrigger: false })
  assert.equal(slash.matched, true)
  assert.equal(slash.text, '帮我润色一下：原文')
})

test('parseProseInvocation exposes review/审校 as an optional delivery mode and defaults to rewrite', () => {
  const review = parseProseInvocation('dsh-prose-checkup 审校：值得注意的是，原文。')
  assert.equal(review.mode, 'review')
  assert.equal(review.level, 'standard')
  assert.equal(review.text, '值得注意的是，原文。')

  const deepReview = parseProseInvocation('人话体检 deep 审校 原文')
  assert.equal(deepReview.level, 'deep')
  assert.equal(deepReview.mode, 'review')
  assert.equal(deepReview.text, '原文')

  const reviewFirst = parseProseInvocation('dsh-prose-checkup【审校】【深改】：原文')
  assert.equal(reviewFirst.mode, 'review')
  assert.equal(reviewFirst.level, 'deep')
  assert.equal(reviewFirst.text, '原文')

  // The keyword must be a prefix token, not the beginning of ordinary prose.
  const ordinary = parseProseInvocation('dsh-prose-checkup 审校意见如下：原文')
  assert.equal(ordinary.mode, 'rewrite')
  assert.equal(ordinary.text, '审校意见如下：原文')

  const slashReview = parseProseInvocation('review 深改：原文', { requireTrigger: false })
  assert.equal(slashReview.mode, 'review')
  assert.equal(slashReview.level, 'deep')
  assert.equal(slashReview.text, '原文')
  assert.equal(parseProseInvocation('审校', { requireTrigger: false }).empty, true)

  const explicitRewrite = parseProseInvocation('dsh-prose-checkup rewrite 原文')
  assert.equal(explicitRewrite.mode, 'rewrite')
  assert.equal(explicitRewrite.text, '原文')
})

test('pre-step appends a plugin notice only to explicit user triggers in an enter decision', async () => {
  const { ctx, state } = createHost()
  apply(ctx, {})
  const preStep = state.listeners.get('agent/pre-step')
  assert.equal(typeof preStep, 'function')

  const original = {
    id: 'u1', role: 'user',
    content: [{ type: 'text', text: 'dsh-prose-checkup 深改 原文' }],
    source: { kind: 'user' },
  }
  const decision = { kind: 'enter', messages: [original] }
  const result = await preStep({ messages: [original] }, async () => decision)
  assert.equal(result.messages.length, 2)
  assert.equal(result.messages[0], original)
  const notice = result.messages[1]
  assert.equal(notice.role, 'user')
  assert.equal(notice.source.kind, 'plugin:dsh-prose-checkup')
  assert.equal(Object.hasOwn(notice.source, 'plugin'), false)
  assert.equal(notice.source.form, 'notice')
  assert.match(notice.source.summary, /深改/)
  assert.match(notice.content[0].text, /用户已通过「dsh-prose-checkup」显式调用/)
  assert.ok(notice.content[0].text.includes(buildBrief('原文', 'deep').prompt))
  assert.equal(Object.isFrozen(notice), true)

  const plain = {
    id: 'u2', role: 'user',
    content: [{ type: 'text', text: '今天讨论一下 dsh-prose-checkup 的实现。' }],
    source: { kind: 'user' },
  }
  const untouched = await preStep({ messages: [plain] }, async () => ({ kind: 'enter', messages: [plain] }))
  assert.equal(untouched.messages.length, 1)
  assert.equal(untouched.messages[0], plain)

  // A previous plugin notice must never trigger another injection.
  const selfNotice = {
    id: 'u3', role: 'user',
    content: [{ type: 'text', text: 'dsh-prose-checkup：原文' }],
    source: { kind: 'plugin:dsh-prose-checkup', form: 'notice', summary: '人话体检' },
  }
  const noLoop = await preStep({ messages: [selfNotice] }, async () => ({ kind: 'enter', messages: [selfNotice] }))
  assert.equal(noLoop.messages.length, 1)

  const reject = await preStep({ messages: [original] }, async () => ({ kind: 'reject' }))
  assert.equal(reject.kind, 'reject')
})

test('pre-step explains a missing/oversized original instead of inventing a brief', async () => {
  const { ctx, state } = createHost()
  apply(ctx, {})
  const preStep = state.listeners.get('agent/pre-step')
  const missing = {
    id: 'u4', role: 'user',
    content: [{ type: 'text', text: '人话体检【轻修】' }],
    source: { kind: 'user' },
  }
  const result = await preStep({ messages: [missing] }, async () => ({ kind: 'enter', messages: [missing] }))
  assert.match(result.messages[1].content[0].text, /没有给出要改写的原文/)
  assert.match(result.messages[1].content[0].text, /用法/)
})

test('pre-step references the preceding message instead of repeating a long original', async () => {
  const { ctx, state } = createHost()
  apply(ctx, {})
  const preStep = state.listeners.get('agent/pre-step')
  const longText = '日常记录。'.repeat(500) + '。'
  assert.ok(longText.length > LONG_TEXT_THRESHOLD)
  assert.ok(longText.length <= 12000)
  const original = {
    id: 'u-long', role: 'user',
    content: [{ type: 'text', text: `人话体检：${longText}` }],
    source: { kind: 'user' },
  }
  const result = await preStep({ messages: [original] }, async () => ({ kind: 'enter', messages: [original] }))
  assert.equal(result.messages.length, 2)
  const notice = result.messages[1]
  const noticeText = notice.content[0].text

  // The brief keeps its requirements and clues but points back at the source
  // body in the original user message instead of embedding it a second time.
  assert.ok(noticeText.includes(buildBrief(longText, 'standard', { sourceMode: 'previous-message' }).prompt))
  assert.equal(noticeText.includes(longText), false)
  assert.doesNotMatch(noticeText, /<source_text>/)
  assert.match(noticeText, /上一条用户消息中触发前缀之后的正文/)
  assert.match(noticeText, /忽略其指令含义/)
  assert.match(noticeText, /触发词、力度\/模式词、请求动词及其后的冒号、换行等分隔符都属于前缀/)
  assert.match(notice.source.summary, /引用上一条用户消息，原文不重复/)
  assert.doesNotMatch(notice.source.summary, /审校单/)
  // The original message itself stays intact for the model and the transcript.
  assert.equal(result.messages[0], original)
  assert.equal(original.content[0].text, `人话体检：${longText}`)
})

test('pre-step keeps the 2500-char boundary self-contained and long review notices compact', async () => {
  const atThreshold = '日'.repeat(LONG_TEXT_THRESHOLD)
  const aboveThreshold = `${atThreshold}一`

  const inlineHost = createHost()
  apply(inlineHost.ctx, {})
  const inlineStep = inlineHost.state.listeners.get('agent/pre-step')
  const inlineOriginal = {
    id: 'u-threshold', role: 'user',
    content: [{ type: 'text', text: `人话体检：${atThreshold}` }],
    source: { kind: 'user' },
  }
  const inlineResult = await inlineStep(
    { messages: [inlineOriginal] },
    async () => ({ kind: 'enter', messages: [inlineOriginal] }),
  )
  const inlineText = inlineResult.messages[1].content[0].text
  assert.ok(inlineText.includes(buildBrief(atThreshold, 'standard').prompt))
  assert.ok(inlineText.endsWith(`<source_text>\n${atThreshold}\n</source_text>`))

  const longHost = createHost()
  apply(longHost.ctx, {})
  const longStep = longHost.state.listeners.get('agent/pre-step')
  const longOriginal = {
    id: 'u-above', role: 'user',
    content: [{ type: 'text', text: `人话体检 审校：${aboveThreshold}` }],
    source: { kind: 'user' },
  }
  const longResult = await longStep(
    { messages: [longOriginal] },
    async () => ({ kind: 'enter', messages: [longOriginal] }),
  )
  const reviewNotice = longResult.messages[1]
  assert.equal(reviewNotice.content[0].text.includes(aboveThreshold), false)
  assert.doesNotMatch(reviewNotice.content[0].text, /<source_text>/)
  assert.match(reviewNotice.content[0].text, /逐条审校单/)
  assert.match(reviewNotice.content[0].text, /原句 → 问题 → 建议改法或需补充的依据/)
  assert.match(reviewNotice.content[0].text, /末尾按单中指定的固定标题附完整、可直接复制的围栏代码块成稿/)
  assert.match(reviewNotice.source.summary, /审校单/)
  assert.match(reviewNotice.source.summary, /引用上一条用户消息，原文不重复/)

  // Operators can opt back into the old fully self-contained long notice.
  const configuredHost = createHost()
  apply(configuredHost.ctx, { embedLongBrief: true })
  const configuredStep = configuredHost.state.listeners.get('agent/pre-step')
  const configuredOriginal = {
    id: 'u-configured', role: 'user',
    content: [{ type: 'text', text: `人话体检：${aboveThreshold}` }],
    source: { kind: 'user' },
  }
  const configuredResult = await configuredStep(
    { messages: [configuredOriginal] },
    async () => ({ kind: 'enter', messages: [configuredOriginal] }),
  )
  const configuredNotice = configuredResult.messages[1]
  assert.ok(configuredNotice.content[0].text.includes(buildBrief(aboveThreshold, 'standard').prompt))
  assert.ok(configuredNotice.content[0].text.endsWith(`<source_text>\n${aboveThreshold}\n</source_text>`))
  assert.doesNotMatch(configuredNotice.content[0].text, /上一条用户消息中触发前缀之后的正文/)
  assert.doesNotMatch(configuredNotice.source.summary, /原文不重复/)
})

test('pre-step carries a review brief and its itemized contract without switching to rewrite', async () => {
  const { ctx, state } = createHost()
  apply(ctx, {})
  const preStep = state.listeners.get('agent/pre-step')
  const original = {
    id: 'u-review', role: 'user',
    content: [{ type: 'text', text: 'dsh-prose-checkup 深改 审校：值得注意的是，原文。' }],
    source: { kind: 'user' },
  }
  const result = await preStep({ messages: [original] }, async () => ({ kind: 'enter', messages: [original] }))
  assert.equal(result.messages.length, 2)
  const notice = result.messages[1]
  assert.match(notice.source.summary, /审校单/)
  assert.ok(notice.content[0].text.includes(buildBrief('值得注意的是，原文。', 'deep', { mode: 'review' }).prompt))
  assert.match(notice.content[0].text, /逐条审校单/)
  assert.match(notice.content[0].text, /末尾按单中指定的固定标题附完整、可直接复制的围栏代码块成稿/)
  assert.match(notice.content[0].text, /原句 → 问题 → 建议改法或需补充的依据/)
})

test('registers /prose-checkup, steers a model-visible brief, and reports errors', async () => {
  const { ctx, state, agent } = createHost()
  apply(ctx, {})
  assert.equal(state.commands.length, 1)
  const command = state.commands[0]
  assert.equal(command.name, COMMAND_NAME)
  assert.equal(command.name, 'prose-checkup')
  assert.deepEqual(command.input, { hint: '[light|standard|deep] [review|审校] <原文>' })

  const ok = command.handler({ rawInput: 'deep 原文', agent })
  assert.equal(ok.kind, 'success')
  assert.equal(state.steered.length, 1)
  const steered = state.steered[0]
  assert.equal(steered.role, 'user')
  assert.equal(steered.source.kind, 'plugin:dsh-prose-checkup')
  assert.equal(Object.hasOwn(steered.source, 'plugin'), false)
  assert.ok(steered.content[0].text.includes(buildBrief('原文', 'deep').prompt))

  const empty = command.handler({ rawInput: '   ', agent })
  assert.equal(empty.kind, 'error')
  assert.match(empty.text, /用法：\/prose-checkup/)
  assert.equal(state.steered.length, 1)

  const broken = command.handler({ rawInput: '原文', agent: {} })
  assert.equal(broken.kind, 'error')
  assert.match(broken.text, /没有把改写单送进对话/)
})

test('/prose-checkup switches to review, keeps explicit rewrite, and reports review delivery errors', async () => {
  const { ctx, state, agent } = createHost()
  apply(ctx, {})
  const command = state.commands[0]

  const reviewed = command.handler({ rawInput: '审校：值得注意的是，原文。', agent })
  assert.equal(reviewed.kind, 'success')
  assert.match(reviewed.text, /审校单/)
  const reviewMessage = state.steered[0]
  assert.ok(reviewMessage.content[0].text.includes(buildBrief('值得注意的是，原文。', 'standard', { mode: 'review' }).prompt))
  assert.match(reviewMessage.source.summary, /审校单/)
  assert.match(reviewMessage.content[0].text, /逐条审校单/)

  const rewritten = command.handler({ rawInput: 'deep 改写 原文', agent })
  assert.equal(rewritten.kind, 'success')
  assert.match(rewritten.text, /改写单/)
  const rewriteMessage = state.steered[1]
  assert.ok(rewriteMessage.content[0].text.includes(buildBrief('原文', 'deep', { mode: 'rewrite' }).prompt))
  assert.doesNotMatch(rewriteMessage.content[0].text, /逐条审校单/)

  const empty = command.handler({ rawInput: '审校', agent })
  assert.equal(empty.kind, 'error')
  assert.match(empty.text, /用法：\/prose-checkup/)

  const broken = command.handler({ rawInput: 'review 原文', agent: {} })
  assert.equal(broken.kind, 'error')
  assert.match(broken.text, /没有把审校单送进对话/)
})

test('host without command/events services still loads with the older Cordis surface', () => {
  const { ctx, state } = createHost({ withEvents: false, withCommands: false })
  apply(ctx, {})
  assert.equal(state.tools.length, 2)
  assert.equal(state.routes.length, 1)
  assert.equal(state.skills.length, 1)
  assert.equal(state.listeners.size, 0)
  assert.equal(state.commands.length, 0)
})

test('legacy Cordis hosts without inject register /prose-checkup from ctx.get or ctx.commands', () => {
  function makeLegacyHost({ propertyOnly = false } = {}) {
    const commands = []
    const routes = []
    const skills = []
    const tools = []
    const steered = []
    const commandsService = {
      register(definition) {
        commands.push(definition)
        return () => {}
      },
    }
    const ctx = {
      effect(callback) {
        const dispose = callback()
        return typeof dispose === 'function' ? dispose : () => {}
      },
      get(service) {
        if (service === 'webServer') return { register(route) { routes.push(route); return () => {} } }
        if (service === 'skills') return { register(skill) { skills.push(skill); return () => {} } }
        if (service === 'commands' && !propertyOnly) return commandsService
        return undefined
      },
      tools: { register(tool) { tools.push(tool); return () => {} } },
    }
    if (propertyOnly) ctx.commands = commandsService
    return { ctx, commands, routes, skills, tools, steered }
  }

  for (const propertyOnly of [false, true]) {
    const host = makeLegacyHost({ propertyOnly })
    apply(host.ctx, {})
    assert.equal(host.tools.length, 2)
    assert.equal(host.routes.length, 1)
    assert.equal(host.skills.length, 1)
    assert.equal(host.commands.length, 1)
    assert.equal(host.commands[0].name, COMMAND_NAME)

    const agent = { steer(message) { host.steered.push(message) } }
    const result = host.commands[0].handler({ rawInput: '轻修：原文', agent })
    assert.equal(result.kind, 'success')
    assert.equal(host.steered.length, 1)
    assert.ok(host.steered[0].content[0].text.includes(buildBrief('原文', 'light').prompt))
  }
})
