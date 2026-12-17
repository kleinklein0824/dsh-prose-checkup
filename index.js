/**
 * dsh-prose-checkup — Host half.
 *
 * Exposes one pure, local prose checkup as two agent tools and one same-origin
 * RPC route for the composer panel. The bundled zh-de-ai-writing Skill remains
 * the place where the rewriting judgment lives; this file only runs the
 * deterministic signal scan, builds a brief, and serves JSON to the browser.
 *
 * Nothing here writes text to disk, calls a model, or sends text off-machine.
 * The text reaches the model only if the user or agent chooses to include it
 * in a conversation (for example by pasting the generated brief).
 *
 * @module dsh-prose-checkup
 */
import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  analyzeText,
  buildBrief,
  formatAnalysis,
  MAX_TEXT_CHARS,
  PLUGIN_NAME,
  VERSION,
} from './lib/core.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = PLUGIN_NAME

/** Services this plugin reads. Declared so the loader mounts it after them. */
export const inject = ['tools']

/** Same-origin endpoint used by the web client and tests. */
export const RPC_PATH = '/dsh-prose-checkup/api'

const MAX_BODY_BYTES = 256 * 1024
const PLUGIN_ROOT = dirname(fileURLToPath(import.meta.url))
const BUNDLED_SKILL = readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8')

function readSkillFrontmatter(source) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? ''
  const value = (key) => {
    const line = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(block)?.[1]?.trim()
    if (!line) throw new Error(`SKILL.md frontmatter is missing ${key}`)
    return line
  }
  return { name: value('name'), description: value('description') }
}

const SKILL_META = readSkillFrontmatter(BUNDLED_SKILL)
const SKILL_DEFINITION = Object.freeze({
  ...SKILL_META,
  content: BUNDLED_SKILL,
  source: 'plugin',
  // SkillResourceBase is a tagged union in the host API; a bare file URL is
  // not enough for the host to render the resource hint.
  resourceBase: Object.freeze({ kind: 'directory', path: PLUGIN_ROOT }),
})

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean' },
    code: { type: 'string', description: 'Stable failure code when ok is false.' },
    reason: { type: 'string', description: 'Readable explanation when ok is false.' },
    kind: { type: 'string', enum: ['analysis', 'brief'] },
    plugin: { type: 'string' },
    version: { type: 'string' },
    level: { type: 'string', enum: ['light', 'standard', 'deep'] },
    total: { type: 'number' },
    prompt: { type: 'string', description: 'Copy-ready rewrite brief for kind=brief.' },
  },
  required: ['ok'],
}

const TOOLS = Object.freeze([
  Object.freeze({
    name: 'prose_checkup',
    description:
      '检查一段中文文本中可能模板化、空泛、过度包装或把效果说得过满的表达，并返回行号、触发片段、分组计数和按语境的改写线索。'
      + '只做本地写作体检：不判定作者身份，不是 AI 检测器，也不是逐条删改清单；引用、代码、链接、数字和具体信息优先保留。'
      + '适合用户提到“中文去 AI 味”、zh-de-ai-writing、文案润色、写作体检时先看一遍；只是给模型自己看，最终改写仍应依据随插件提供的 zh-de-ai-writing Skill。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        text: {
          type: 'string',
          maxLength: MAX_TEXT_CHARS,
          description: '要检查的中文原文，原样传入；最多 12000 个字符。',
        },
        level: {
          type: 'string',
          enum: ['light', 'standard', 'deep'],
          default: 'standard',
          description: '轻修 light、标准 standard、深改 deep；默认 standard。只影响给模型的改写力度，不改变线索判定。',
        },
      },
      required: ['text'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => formatAnalysis(value),
    },
    async execute(args) {
      return analyzeText(args?.text, { level: args?.level })
    },
  }),
  Object.freeze({
    name: 'prose_brief',
    description:
      '把一段中文原文、所选改写力度（轻修 / 标准 / 深改）和本地文风体检线索组装成一份可直接粘贴给模型的改写单。'
      + '改写单会要求模型保留数字、条件、否定、引用、代码、路径和链接，不补造证据，不靠口头禅或错别字装真人；已经自然的地方可以少改或不改。'
      + '适合用户要“给我一段改写的提示词”“生成改写单”或想把原文交给另一个会话改写时；本工具本身不改写正文。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        text: {
          type: 'string',
          maxLength: MAX_TEXT_CHARS,
          description: '要写进改写单的中文原文；最多 12000 个字符。',
        },
        level: {
          type: 'string',
          enum: ['light', 'standard', 'deep'],
          default: 'standard',
          description: '轻修 light、标准 standard、深改 deep；默认 standard。',
        },
      },
      required: ['text'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => {
        if (!value || value.ok !== true) return value?.reason || '改写单生成失败。'
        return `改写单已生成（${value.levelLabel || value.level}，${value.total} 处线索）。把下面的 prompt 原样交给要改写的模型即可；建议同时附上 zh-de-ai-writing Skill。\n\n${value.prompt}`
      },
    },
    async execute(args) {
      return buildBrief(args?.text, args?.level)
    },
  }),
])

function isSameOrigin(request) {
  const origin = request?.headers?.origin
  if (!origin) return true
  try {
    return new URL(origin).host === request.headers.host
  } catch {
    return false
  }
}

/**
 * Read and parse a JSON body with a hard ceiling.
 *
 * Returns `{ __tooLarge: true }` for an oversized body and `null` for invalid
 * JSON. Both are converted to readable failures before reaching core.
 */
function readJsonBody(request, limit = MAX_BODY_BYTES) {
  return new Promise((resolveBody) => {
    const chunks = []
    let size = 0
    let done = false
    const settle = (value) => {
      if (done) return
      done = true
      resolveBody(value)
    }
    request.on('data', (chunk) => {
      if (done) return
      size += chunk.length
      if (size > limit) {
        settle({ __tooLarge: true })
        // Drain (without buffering) so the 413 response can be written on the
        // same keep-alive connection. Destroying the request here would tear
        // down the socket before the client could read our JSON error.
        request.resume()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '').trim()
      if (!raw) {
        settle({})
        return
      }
      try {
        settle(JSON.parse(raw))
      } catch {
        settle(null)
      }
    })
    request.on('error', () => settle(null))
  })
}

function writeJson(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(payload),
  })
  response.end(payload)
}

/**
 * The panel's transport. Registered only when a web server exists, so the
 * same bundle can load in a headless profile where only the two tools matter.
 */
function createRouteHandler() {
  return async (request, response) => {
    if (!isSameOrigin(request)) {
      writeJson(response, 403, { ok: false, code: 'FORBIDDEN_ORIGIN', reason: '来源不匹配，已拒绝。' })
      return
    }
    if (request.method !== 'POST') {
      writeJson(response, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', reason: '请用 POST 调用人话体检接口。' })
      return
    }

    const body = await readJsonBody(request)
    if (body && body.__tooLarge) {
      writeJson(response, 413, { ok: false, code: 'BODY_TOO_LARGE', reason: '请求体过大，已拒绝。' })
      return
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      writeJson(response, 400, { ok: false, code: 'BAD_JSON', reason: '请求应是 JSON 对象。' })
      return
    }

    const method = String(body.method || '')
    const args = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args : {}
    try {
      if (method === 'health') {
        writeJson(response, 200, { ok: true, plugin: PLUGIN_NAME, version: VERSION, maxTextChars: MAX_TEXT_CHARS })
        return
      }
      if (method === 'analyze') {
        writeJson(response, 200, analyzeText(args.text, { level: args.level }))
        return
      }
      if (method === 'brief') {
        writeJson(response, 200, buildBrief(args.text, args.level))
        return
      }
      writeJson(response, 400, { ok: false, code: 'UNKNOWN_METHOD', reason: `未知方法：${method || '（空）'}` })
    } catch (error) {
      // Keep one bad request from looking like a dead panel: turn any unexpected
      // failure into a readable JSON response.
      writeJson(response, 500, {
        ok: false,
        code: 'INTERNAL_ERROR',
        reason: `内部错误：${String(error?.message || error)}`,
      })
    }
  }
}

/**
 * Cordis entry point.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ enabled?: boolean }} [config]
 */
export function apply(ctx, config = {}) {
  if (config?.enabled === false) return

  const log = (message) => {
    try {
      if (typeof ctx.logger === 'function') {
        ctx.logger(PLUGIN_NAME).warn(message)
      } else {
        ctx.logger?.warn?.(`${PLUGIN_NAME}: ${message}`)
      }
    } catch {
      /* logging must never break mounting */
    }
  }

  const registerTools = () => {
    const tools = ctx.tools
    if (!tools || typeof tools.register !== 'function') return () => {}
    const disposers = []
    for (const definition of TOOLS) {
      try {
        const dispose = tools.register(definition)
        if (typeof dispose === 'function') disposers.push(dispose)
      } catch (error) {
        // A name collision should leave the other tool and the panel usable.
        log(`registering tool ${definition.name} failed: ${String(error?.message || error)}`)
      }
    }
    return () => {
      for (const dispose of disposers.splice(0).reverse()) {
        try {
          dispose()
        } catch {
          /* already disposed with its context */
        }
      }
    }
  }

  if (typeof ctx.effect === 'function') {
    ctx.effect(() => registerTools(), `${PLUGIN_NAME}: tools`)
  } else {
    registerTools()
  }

  const registerRoute = () => {
    const webServer = typeof ctx.get === 'function' ? ctx.get('webServer') : undefined
    if (!webServer || typeof webServer.register !== 'function') return () => {}
    return webServer.register({
      kind: 'exact',
      path: RPC_PATH,
      handler: createRouteHandler(),
    })
  }

  if (typeof ctx.inject === 'function') {
    // The panel route is optional: never make a headless/no-web profile wait
    // for a webServer just to use prose_checkup or prose_brief.
    ctx.inject(['webServer'], (hostCtx) =>
      hostCtx.effect(() => registerRoute(), `${PLUGIN_NAME}: rpc route`),
    )

    // Make the rewrite judgment available in the host's skill catalog too.
    // This is optional: older hosts without a skills service keep the tools.
    ctx.inject(['skills'], (hostCtx) =>
      hostCtx.effect(() => {
        const skills = typeof hostCtx.get === 'function' ? hostCtx.get('skills') : undefined
        if (!skills || typeof skills.register !== 'function') return () => {}
        try {
          return skills.register(SKILL_DEFINITION)
        } catch (error) {
          log(`registering bundled skill ${SKILL_META.name} failed: ${String(error?.message || error)}`)
          return () => {}
        }
      }, `${PLUGIN_NAME}: bundled skill`),
    )
  } else if (typeof ctx.effect === 'function') {
    ctx.effect(() => registerRoute(), `${PLUGIN_NAME}: rpc route`)
    const skills = typeof ctx.get === 'function' ? ctx.get('skills') : undefined
    if (skills && typeof skills.register === 'function') {
      try {
        ctx.effect(
          () => skills.register(SKILL_DEFINITION),
          `${PLUGIN_NAME}: bundled skill`,
        )
      } catch (error) {
        log(`registering bundled skill ${SKILL_META.name} failed: ${String(error?.message || error)}`)
      }
    }
  } else {
    registerRoute()
  }
}

export default { name, inject, apply }
