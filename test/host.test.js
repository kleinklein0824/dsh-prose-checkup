import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { apply, inject, name, RPC_PATH } from '../index.js'
import { MAX_TEXT_CHARS, VERSION } from '../lib/core.js'

function createHost() {
  const state = {
    tools: [],
    routes: [],
    skills: [],
    effects: 0,
    injections: [],
  }
  const webServer = {
    register(route) {
      state.routes.push(route)
      return () => {}
    },
  }
  const ctx = {
    logger: Object.assign(
      () => ({ warn() {} }),
      { warn() {} },
    ),
    tools: {
      register(definition) {
        state.tools.push(definition)
        return () => {}
      },
    },
    effect(callback, label) {
      state.effects += 1
      const dispose = callback()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    get(service) {
      if (service === 'webServer') return webServer
      if (service === 'skills') {
        return {
          register(definition) {
            state.skills.push(definition)
            return () => {}
          },
        }
      }
      return undefined
    },
    inject(services, callback) {
      state.injections.push(services)
      callback(ctx)
    },
  }
  return { ctx, state }
}

let server
let baseUrl
let host

before(async () => {
  host = createHost()
  apply(host.ctx, {})
  assert.equal(host.state.routes.length, 1)
  server = http.createServer(host.state.routes[0].handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  baseUrl = `http://127.0.0.1:${address.port}`
})

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
})

async function rpc(method, args, extraHeaders = {}) {
  return fetch(baseUrl + RPC_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...extraHeaders },
    body: JSON.stringify({ method, args }),
  })
}

test('apply registers two tools, the route, and optional webServer injection', () => {
  assert.equal(name, 'dsh-prose-checkup')
  assert.deepEqual(inject, ['tools'])
  assert.deepEqual(
    host.state.tools.map((tool) => tool.name),
    ['prose_checkup', 'prose_brief'],
  )
  assert.equal(host.state.routes[0].kind, 'exact')
  assert.equal(host.state.routes[0].path, RPC_PATH)
  assert.equal(typeof host.state.routes[0].handler, 'function')
  assert.ok(host.state.injections.some((services) => services.includes('webServer')))
})

test('apply registers the bundled skill with its own frontmatter', () => {
  assert.equal(host.state.skills.length, 1)
  const skill = host.state.skills[0]
  assert.equal(skill.name, 'zh-de-ai-writing')
  assert.match(skill.description, /去掉中文文本里的.*AI 味/)
  assert.match(skill.content, /^---\nname: zh-de-ai-writing\n/)
  assert.equal(skill.source, 'plugin')
  assert.match(skill.content, /## 边界/)
  assert.deepEqual(skill.resourceBase, {
    kind: 'directory',
    path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  })
})

test('tools declare the text limit and execute the same core', async () => {
  const [checkup, brief] = host.state.tools
  for (const tool of [checkup, brief]) {
    assert.equal(tool.parameters.properties.text.maxLength, MAX_TEXT_CHARS)
    assert.deepEqual(tool.parameters.required, ['text'])
    assert.deepEqual(tool.parameters.properties.level.enum, ['light', 'standard', 'deep'])
    assert.equal(tool.parameters.additionalProperties, false)
    assert.equal(tool.output.schema.required.includes('ok'), true)
  }

  const checked = await checkup.execute({
    text: '值得注意的是，这款工具能够全面提升写作效率。',
    level: 'deep',
  })
  assert.equal(checked.ok, true)
  assert.equal(checked.kind, 'analysis')
  assert.equal(checked.level, 'deep')
  assert.ok(checked.total > 0)
  assert.match(checkup.output.render({}, checked), /文风体检：找到/)

  const briefed = await brief.execute({ text: '这是一段普通的话。', level: 'light' })
  assert.equal(briefed.ok, true)
  assert.equal(briefed.kind, 'brief')
  assert.match(briefed.prompt, /改写力度：轻修/)
  assert.match(brief.output.render({}, briefed), /改写单已生成（轻修/)
  assert.match(brief.output.render({}, briefed), /这是一段普通的话/)
})

test('apply with enabled=false touches nothing', () => {
  const disabled = createHost()
  apply(disabled.ctx, { enabled: false })
  assert.equal(disabled.state.tools.length, 0)
  assert.equal(disabled.state.routes.length, 0)
  assert.equal(disabled.state.effects, 0)
  assert.equal(disabled.state.injections.length, 0)
  assert.equal(disabled.state.skills.length, 0)
})

test('route health is POST-only, JSON, no-store and same-origin checked', async () => {
  const health = await rpc('health', {})
  assert.equal(health.status, 200)
  assert.match(health.headers.get('content-type'), /^application\/json/)
  assert.equal(health.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await health.json(), {
    ok: true,
    plugin: 'dsh-prose-checkup',
        version: VERSION,
    maxTextChars: MAX_TEXT_CHARS,
  })

  const get = await fetch(baseUrl + RPC_PATH)
  assert.equal(get.status, 405)
  assert.equal((await get.json()).code, 'METHOD_NOT_ALLOWED')

  const originalUrl = `${baseUrl}${RPC_PATH}`
  const crossOrigin = await fetch(originalUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://not-here.example' },
    body: JSON.stringify({ method: 'health' }),
  })
  assert.equal(crossOrigin.status, 403)
  assert.equal((await crossOrigin.json()).code, 'FORBIDDEN_ORIGIN')

  const sameOrigin = await fetch(originalUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: baseUrl },
    body: JSON.stringify({ method: 'health' }),
  })
  assert.equal(sameOrigin.status, 200)
})

test('route rejects bad JSON, unknown methods and reports validation failures', async () => {
  const malformed = await fetch(baseUrl + RPC_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{',
  })
  assert.equal(malformed.status, 400)
  assert.equal((await malformed.json()).code, 'BAD_JSON')

  const arrayBody = await fetch(baseUrl + RPC_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '[]',
  })
  assert.equal(arrayBody.status, 400)
  assert.equal((await arrayBody.json()).code, 'BAD_JSON')

  const unknown = await rpc('not-a-method', {})
  assert.equal(unknown.status, 400)
  assert.equal((await unknown.json()).code, 'UNKNOWN_METHOD')

  const empty = await rpc('analyze', { text: '  ' })
  assert.equal(empty.status, 200)
  assert.equal((await empty.json()).code, 'EMPTY_TEXT')
})

test('route serves analyze and brief payloads', async () => {
  const text = '值得注意的是，这款工具能够全面提升写作效率。'
  const analyze = await rpc('analyze', { text, level: 'deep' })
  assert.equal(analyze.status, 200)
  const analyzed = await analyze.json()
  assert.equal(analyzed.ok, true)
  assert.equal(analyzed.kind, 'analysis')
  assert.equal(analyzed.level, 'deep')
  assert.ok(analyzed.total > 0)
  assert.ok(Array.isArray(analyzed.findings))

  const response = await rpc('brief', { text, level: 'light' })
  assert.equal(response.status, 200)
  const brief = await response.json()
  assert.equal(brief.ok, true)
  assert.equal(brief.kind, 'brief')
  assert.match(brief.prompt, /改写力度：轻修/)
  assert.ok(brief.prompt.endsWith(text))
})

test('oversized bodies get a clean 413 rather than a torn connection', async () => {
  const response = await rpc('analyze', { text: 'a'.repeat(300 * 1024) })
  assert.equal(response.status, 413)
  const body = await response.json()
  assert.equal(body.ok, false)
  assert.equal(body.code, 'BODY_TOO_LARGE')
})
