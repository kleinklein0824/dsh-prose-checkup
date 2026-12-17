import test from 'node:test'
import assert from 'node:assert/strict'

import { apply, COMMAND_NAME } from '../index.js'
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
    text: '值得注意的是，工具全面提升效率。',
    empty: false,
  })
  assert.deepEqual(parseProseInvocation('@dsh-prose-checkup deep 原文'), {
    matched: true,
    trigger: 'dsh-prose-checkup',
    level: 'deep',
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

test('registers /prose-checkup, steers a model-visible brief, and reports errors', async () => {
  const { ctx, state, agent } = createHost()
  apply(ctx, {})
  assert.equal(state.commands.length, 1)
  const command = state.commands[0]
  assert.equal(command.name, COMMAND_NAME)
  assert.equal(command.name, 'prose-checkup')
  assert.deepEqual(command.input, { hint: '[light|standard|deep] <原文>' })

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

test('host without command/events services still loads with the older Cordis surface', () => {
  const { ctx, state } = createHost({ withEvents: false, withCommands: false })
  apply(ctx, {})
  assert.equal(state.tools.length, 2)
  assert.equal(state.routes.length, 1)
  assert.equal(state.skills.length, 1)
  assert.equal(state.listeners.size, 0)
  assert.equal(state.commands.length, 0)
})
