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
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  analyzeText,
  buildBrief,
  formatAnalysis,
  MAX_TEXT_CHARS,
  parseProseInvocation,
  PLUGIN_NAME,
  VERSION,
} from './lib/core.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = PLUGIN_NAME

/** Services this plugin reads. Declared so the loader mounts it after them. */
export const inject = ['tools']

/** Same-origin endpoint used by the web client and tests. */
export const RPC_PATH = '/dsh-prose-checkup/api'

/** Slash command that starts a rewrite in the current conversation. */
export const COMMAND_NAME = 'prose-checkup'

/** Sources longer than this keep their full text out of the pre-step notice. */
export const LONG_TEXT_THRESHOLD = 2500

const MAX_BODY_BYTES = 256 * 1024
const PLUGIN_ROOT = dirname(fileURLToPath(import.meta.url))
const BUNDLED_SKILL = readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8')
const VOICE_PROFILE_FILE = new URL('./references/voice-profile.local.md', import.meta.url)

function unquoteYamlScalar(raw) {
  const value = raw.trim()
  if (value.length >= 2) {
    const quote = value[0]
    if ((quote === '"' || quote === "'") && value.at(-1) === quote) {
      const inner = value.slice(1, -1)
      if (quote === "'") return inner.replace(/''/g, "'")
      try {
        return JSON.parse(value)
      } catch {
        return inner
      }
    }
  }
  return value
}

export function readSkillFrontmatter(source) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? ''
  const value = (key) => {
    const line = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(block)?.[1]?.trim()
    if (!line) throw new Error(`SKILL.md frontmatter is missing ${key}`)
    return unquoteYamlScalar(line)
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
    lang: { type: 'string', enum: ['zh', 'en'] },
    level: { type: 'string', enum: ['light', 'standard', 'deep'] },
    mode: { type: 'string', enum: ['rewrite', 'review'] },
    modeLabel: { type: 'string' },
    context: { type: 'string' },
    total: { type: 'number' },
    prompt: { type: 'string', description: 'Copy-ready rewrite or review brief for kind=brief.' },
  },
  required: ['ok'],
}

// The live DSH tool contract renders content-block arrays, not bare strings.
// Keep this tiny adapter so both the host and the tests exercise the same shape.
function textBlocks(text) {
  return [{ type: 'text', text: String(text) }]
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
        lang: {
          type: 'string',
          enum: ['zh', 'en'],
          default: 'zh',
          description: '规则说明语言：zh 中文（默认）或 en 英文。',
        },
      },
      required: ['text'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => textBlocks(formatAnalysis(value)),
    },
    async execute(args) {
      return analyzeText(args?.text, { level: args?.level, lang: args?.lang })
    },
  }),
  Object.freeze({
    name: 'prose_brief',
    description:
      '把一段中文原文、所选力度（轻修 / 标准 / 深改）和本地文风体检线索组装成一份可直接粘贴给模型的改写单或审校＋可复制定稿单。'
      + '默认 mode=rewrite：要求模型只输出改写后的纯正文，保留数字、条件、否定、引用、代码、路径和链接，数学公式与引文编号原样保留，不补造证据；不加“依据缺口”或删改说明等附注。'
      + 'mode=review：先逐条审校（原句 → 问题 → 建议改法或需补充的依据），末尾按指定小标题附可直接复制的完整定稿（同一保真原则）。可用 context 补充发布场景、语气、结构或本轮编辑要求，用 ignoreIds 忽略指定线索。'
      + '适合用户要“给我一段改写的提示词”“生成改写单”“逐条审校这段文字”或想把原文交给另一个会话处理时；本工具本身不改写正文。',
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
        mode: {
          type: 'string',
          enum: ['rewrite', 'review'],
          default: 'rewrite',
          description: '交付模式：rewrite 改写（纯正文，默认）；review 先逐条审校（原句 → 问题 → 建议改法或依据），末尾附可直接复制的完整定稿，保真优先。',
        },
        context: {
          type: 'string',
          maxLength: 2000,
          default: '',
          description: '可选场景说明与本轮编辑要求：发布平台、目标读者、语气、结构或这轮想改的地方；用于定表达与取舍，不覆盖保真规则。',
        },
        ignoreIds: {
          type: 'array',
          items: { type: 'string', maxLength: 64 },
          maxItems: 100,
          description: '可选：本次不纳入改写单的线索 id（如 signal-3），取自 prose_checkup 返回的 findings。',
        },
        ignoredFindingIds: {
          type: 'array',
          items: { type: 'string', maxLength: 64 },
          maxItems: 100,
          description: '可选：与 ignoreIds 等价的别名；同样指定本次不纳入改写单的线索 id。',
        },
        lang: {
          type: 'string',
          enum: ['zh', 'en'],
          default: 'zh',
          description: '改写单、审校＋定稿单与规则说明的语言：zh 中文（默认）或 en 英文。',
        },
      },
      required: ['text'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => {
        if (!value || value.ok !== true) {
          return textBlocks(value?.reason || '改写单生成失败。')
        }
        const english = value.lang === 'en'
        const review = value.mode === 'review'
        const label = value.levelLabel || value.level
        const noun = review ? '审校＋可复制定稿单' : '改写单'
        const verb = review ? '审校' : '改写'
        const verbEn = review ? 'review' : 'rewrite'
        if (english) {
          return textBlocks(`${review ? 'Review' : 'Rewrite'} brief ready (${label}, ${value.total} style clues). Paste the prompt below into the model that should ${verbEn} the text; attach the zh-de-ai-writing Skill if you can.\n\n${value.prompt}`)
        }
        return textBlocks(`${noun}已生成（${label}，${value.total} 处线索）。把下面的 prompt 原样交给要${verb}的模型即可；建议同时附上 zh-de-ai-writing Skill。\n\n${value.prompt}`)
      },
    },
    async execute(args) {
      return buildBrief(args?.text, args?.level, {
        mode: args?.mode,
        context: args?.context,
        ignoreIds: args?.ignoreIds,
        ignoredFindingIds: args?.ignoredFindingIds,
        lang: args?.lang,
      })
    },
  }),
])

function isSameOrigin(request) {
  const fetchSite = request?.headers?.['sec-fetch-site']
  const site = Array.isArray(fetchSite) ? fetchSite[0] : fetchSite
  if (typeof site === 'string' && site.trim().toLowerCase() === 'cross-site') return false
  const origin = request?.headers?.origin
  if (!origin) return true
  try {
    return new URL(origin).host === request.headers.host
  } catch {
    return false
  }
}

const SAFE_ERROR_NAMES = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'URIError',
  'EvalError',
  'AggregateError',
])

/**
 * Keep unexpected-error logs useful without ever echoing an exception message:
 * a thrown value may quote user input. Only an allow-listed error name and a
 * machine error code survive, both bounded to harmless identifier characters.
 */
function safeRouteError(error) {
  const name = SAFE_ERROR_NAMES.has(error?.name) ? error.name : 'Error'
  const code = typeof error?.code === 'string' && /^[A-Z][A-Z0-9_]{1,31}$/.test(error.code)
    ? ` ${error.code}`
    : ''
  return `${name}${code}`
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

function freezeValue(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) freezeValue(child)
  }
  return value
}

/**
 * Build a DSH-compatible user-role message carrying plugin context. No runtime
 * package is imported here on purpose: this relies only on the documented
 * Message shape, so the plugin keeps its single Cordis peer.
 */
function createNoticeMessage(text, summary) {
  return freezeValue({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: {
      // v4 message sources use a producer-owned string. The retired wrapper
      // shape ({ kind: 'plugin', plugin }) is rejected by the live runtime.
      kind: `plugin:${PLUGIN_NAME}`,
      form: 'notice',
      summary,
    },
  })
}

function usageText(prefix = '/prose-checkup') {
  return `用法：${prefix} [light|standard|deep] [review|审校] <原文>。例如：${prefix} deep 这段文字……（强度也可用「轻修/标准/深改」；加「审校」或 review 改为审校＋可复制定稿，默认是改写纯正文）`
}

function briefNoun(brief) {
  return brief?.mode === 'review' ? '审校单' : '改写单'
}

function briefVerb(brief) {
  return brief?.mode === 'review' ? '审校' : '改写'
}

/**
 * One thin wrapper shared by the slash command and the explicit trigger. The
 * generated prompt owns the detailed instructions so the host notice does not
 * repeat every prohibition a second time.
 */
function executionNotice(parsed, brief, label) {
  const verb = briefVerb(brief)
  const how = brief.mode === 'review'
    ? `请直接执行下面的审校＋可复制定稿单：先按“原句 → 问题 → 建议改法或需补充的依据”逐条输出，末尾按单中指定的固定标题附完整、可直接复制的围栏代码块成稿；同样保真优先，不要删内容求短，也不要加任何前后附注；不要再问是否使用插件。`
    : `请直接执行下面的改写单，只输出改写后的纯正文，不要加任何前后附注；不要再问是否使用插件。`
  const sourceNote = brief.sourceMode === 'previous-message'
    ? `原文不在此处重复：请直接${verb}上一条用户消息中触发前缀之后的正文；触发词、力度/模式词、请求动词及其后的冒号、换行等分隔符都属于前缀，不是原文，不要改写、引用或输出它们。`
    : ''
  return `用户已通过${label}显式调用 ${PLUGIN_NAME}（人话体检）。${how}${sourceNote}\n\n${brief.prompt}`
}

function buildTriggeredNotice(parsed, options = {}) {
  const mode = parsed.mode === 'review' ? 'review' : 'rewrite'
  const wanted = mode === 'review' ? '要审校的原文' : '要改写的原文'
  if (parsed.empty) {
    return createNoticeMessage(
      `用户显式调用了 ${PLUGIN_NAME}（触发词：${parsed.trigger}），但消息里没有给出${wanted}。请简短说明用法，不要假装已经${mode === 'review' ? '审校' : '改写'}。\n${usageText(parsed.trigger)}`,
      '人话体检：调用成功，但缺少原文',
    )
  }
  // Short messages keep a fully self-contained brief. Long ones stay compact:
  // the prompt carries the requirements and clues and points at the source
  // body already present in the preceding user message, so the original is
  // not loaded a second time on every pre-step.
  const referenced = options.embedLongBrief !== true && parsed.text.length > LONG_TEXT_THRESHOLD
  const brief = buildBrief(parsed.text, parsed.level, {
    mode,
    ...(referenced ? { sourceMode: 'previous-message' } : {}),
  })
  if (!brief || brief.ok !== true) {
    return createNoticeMessage(
      `用户显式调用了 ${PLUGIN_NAME}，但这次输入没有生成${mode === 'review' ? '审校单' : '改写单'}：${brief?.reason || '输入无效'}。请简短转告这个原因，并给出正确用法；不要假装已经处理。\n${usageText(parsed.trigger)}`,
      '人话体检：输入未通过校验',
    )
  }
  return createNoticeMessage(
    executionNotice(parsed, brief, `「${parsed.trigger}」`),
    brief.sourceMode === 'previous-message'
      ? `人话体检：已注入${brief.levelLabel}${briefNoun(brief)}（引用上一条用户消息，原文不重复） · ${brief.total} 处线索`
      : `人话体检：已注入${brief.levelLabel}${briefNoun(brief)} · ${brief.total} 处线索`,
  )
}

function messageText(message) {
  if (!message || !Array.isArray(message.content)) return ''
  return message.content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n')
}

/**
 * Attach the generated brief to the very step that claimed a user's explicit
 * trigger message. It never mutates the claimed message and only reacts to
 * source.kind === 'user', so the injected plugin notice cannot trigger itself.
 */
async function handlePreStep(payload, next, options = {}) {
  const decision = await next()
  if (!decision || decision.kind !== 'enter' || payload?.signal?.aborted) return decision
  const extras = []
  for (const message of Array.isArray(payload.messages) ? payload.messages : []) {
    if (!message || message.role !== 'user' || message.source?.kind !== 'user') continue
    let parsed
    try {
      parsed = parseProseInvocation(messageText(message))
    } catch {
      parsed = { matched: false }
    }
    if (!parsed.matched) continue
    try {
      extras.push(buildTriggeredNotice(parsed, options))
    } catch (error) {
      extras.push(
        createNoticeMessage(
          `用户显式调用了 ${PLUGIN_NAME}，但本地体检出错：${String(error?.message || error)}。请简短说明没有生成改写单，不要虚构结果。`,
          '人话体检：本地体检未完成',
        ),
      )
    }
    if (extras.length >= 3) break
  }
  if (extras.length === 0) return decision
  return { ...decision, messages: [...decision.messages, ...extras] }
}

function commandHandler(log) {
  return (invocation) => {
    const parsed = parseProseInvocation(invocation?.rawInput ?? '', { requireTrigger: false })
    if (!parsed.matched || parsed.empty) return { kind: 'error', text: usageText() }
    const brief = buildBrief(parsed.text, parsed.level, { mode: parsed.mode })
    if (!brief || brief.ok !== true) {
      return { kind: 'error', text: `没有生成${parsed.mode === 'review' ? '审校单' : '改写单'}：${brief?.reason || '输入无效'}` }
    }
    const message = createNoticeMessage(
      executionNotice(parsed, brief, ` /${COMMAND_NAME} `),
      `人话体检：已通过命令注入${brief.levelLabel}${briefNoun(brief)} · ${brief.total} 处线索`,
    )
    try {
      if (!invocation?.agent || typeof invocation.agent.steer !== 'function') {
        throw new Error('当前没有可用的会话')
      }
      invocation.agent.steer(message)
    } catch (error) {
      log(`steering written brief failed: ${String(error?.message || error)}`)
      return { kind: 'error', text: `没有把${parsed.mode === 'review' ? '审校单' : '改写单'}送进对话：${String(error?.message || error)}` }
    }
    return {
      kind: 'success',
      text: `已按「${brief.levelLabel}」生成${briefNoun(brief)}并送进当前对话。接下来由当前模型按 zh-de-ai-writing Skill ${briefVerb(brief)}。`,
    }
  }
}

/**
 * The panel's transport. Registered only when a web server exists, so the
 * same bundle can load in a headless profile where only the two tools matter.
 */
function createRouteHandler(log = () => {}) {
  return async (request, response) => {
    const headerLang = String(request?.headers?.['x-prose-lang'] || '').toLowerCase() === 'en' ? 'en' : 'zh'
    const say = (lang, zh, en) => (lang === 'en' ? en : zh)
    if (!isSameOrigin(request)) {
      writeJson(response, 403, {
        ok: false,
        code: 'FORBIDDEN_ORIGIN',
        reason: say(headerLang, '来源不匹配，已拒绝。', 'Origin mismatch; request rejected.'),
      })
      return
    }
    if (request.method !== 'POST') {
      writeJson(response, 405, {
        ok: false,
        code: 'METHOD_NOT_ALLOWED',
        reason: say(headerLang, '请用 POST 调用人话体检接口。', 'Use POST to call the prose checkup API.'),
      })
      return
    }

    const body = await readJsonBody(request)
    if (body && body.__tooLarge) {
      writeJson(response, 413, {
        ok: false,
        code: 'BODY_TOO_LARGE',
        reason: say(headerLang, '请求体过大，已拒绝。', 'Request body is too large; rejected.'),
      })
      return
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      writeJson(response, 400, {
        ok: false,
        code: 'BAD_JSON',
        reason: say(headerLang, '请求应是 JSON 对象。', 'Request body must be a JSON object.'),
      })
      return
    }

    const method = String(body.method || '')
    const args = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args : {}
    const lang = args.lang === 'en' ? 'en' : 'zh'
    try {
      if (method === 'health') {
        writeJson(response, 200, {
          ok: true,
          plugin: PLUGIN_NAME,
          version: VERSION,
          maxTextChars: MAX_TEXT_CHARS,
          hasLocalVoiceProfile: existsSync(VOICE_PROFILE_FILE),
        })
        return
      }
      if (method === 'analyze') {
        writeJson(response, 200, analyzeText(args.text, { level: args.level, lang: args.lang }))
        return
      }
      if (method === 'brief') {
        writeJson(
          response,
          200,
          buildBrief(args.text, args.level, {
            mode: args.mode,
            context: args.context,
            ignoreIds: args.ignoreIds,
            ignoredFindingIds: args.ignoredFindingIds,
            lang: args.lang,
          }),
        )
        return
      }
      writeJson(response, 400, {
        ok: false,
        code: 'UNKNOWN_METHOD',
        reason: say(lang, `未知方法：${method || '（空）'}`, `Unknown method: ${method || '(empty)'}`),
      })
    } catch (error) {
      // Keep one bad request from looking like a dead panel. The log carries
      // only an allow-listed error kind/code; never the exception message or
      // the request body, either of which could quote user text.
      const safeReason = safeRouteError(error)
      const methodLabel = /^[a-z][a-z0-9_-]{0,31}$/i.test(method) ? method : 'unknown'
      log(`rpc ${methodLabel} failed: ${safeReason} (details redacted)`)
      writeJson(response, 500, {
        ok: false,
        code: 'INTERNAL_ERROR',
        reason: say(lang, `内部错误（${safeReason}），请稍后重试。`, `Internal error (${safeReason}); please try again.`),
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

  // A user can put an explicit plugin trigger at the start of a normal message.
  // The resulting brief travels with that same step and is model-visible.
  if (typeof ctx.on === 'function') {
    ctx.on('agent/pre-step', (payload, next) =>
      handlePreStep(payload, next, { embedLongBrief: config?.embedLongBrief === true }),
    )
  }

  const registerRoute = () => {
    const webServer = typeof ctx.get === 'function' ? ctx.get('webServer') : undefined
    if (!webServer || typeof webServer.register !== 'function') return () => {}
    return webServer.register({
      kind: 'exact',
      path: RPC_PATH,
      handler: createRouteHandler(log),
    })
  }

  // Shared by the modern injected branch and legacy Cordis surfaces that do
  // not expose ctx.inject. Resolve the service through ctx.get or a direct
  // property so command discovery works on both layouts.
  const mountCommands = (hostCtx) => {
    const commands = (typeof hostCtx?.get === 'function' ? hostCtx.get('commands') : undefined)
      || hostCtx?.commands
    if (!commands || typeof commands.register !== 'function') return () => {}
    try {
      const dispose = commands.register({
        name: COMMAND_NAME,
        description: '用内置人话体检为一段中文生成改写单或审校单，并送进当前对话。',
        input: { hint: '[light|standard|deep] [review|审校] <原文>' },
        handler: commandHandler(log),
      })
      return typeof dispose === 'function' ? dispose : () => {}
    } catch (error) {
      log(`registering /${COMMAND_NAME} failed: ${String(error?.message || error)}`)
      return () => {}
    }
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

    // Slash command: runs locally, then steers the brief into the conversation.
    ctx.inject(['commands'], (hostCtx) =>
      hostCtx.effect(() => mountCommands(hostCtx), `${PLUGIN_NAME}: /${COMMAND_NAME}`),
    )
  } else if (typeof ctx.effect === 'function') {
    ctx.effect(() => registerRoute(), `${PLUGIN_NAME}: rpc route`)
    ctx.effect(() => mountCommands(ctx), `${PLUGIN_NAME}: /${COMMAND_NAME}`)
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
    mountCommands(ctx)
  }
}

export default { name, inject, apply }
