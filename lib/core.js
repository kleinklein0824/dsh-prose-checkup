/**
 * Shared, dependency-free core for dsh-prose-checkup.
 *
 * The Host tool, the local RPC route, and the composer panel all call these
 * functions. Nothing here reads files, touches the network, or stores text.
 * The checks are deliberately conservative writing clues, not authorship
 * attribution and not an "AI detector".
 */

export const PLUGIN_NAME = 'dsh-prose-checkup'
export const VERSION = '0.2.1'
export const MAX_TEXT_CHARS = 12000
export const MAX_FINDINGS = 100

export const LEVELS = Object.freeze(['light', 'standard', 'deep'])

/**
 * Explicit invocation words. They are deliberately longer and more specific
 * than a casual mention of "AI flavour": a user has to put one at the very
 * start of the message (optionally using "用/使用/调用" or an @ mention), then
 * add the text to rewrite. Merely discussing the plugin in a paragraph never
 * triggers a model-facing injection.
 */
export const TRIGGER_ALIASES = Object.freeze([
  'dsh-prose-checkup',
  'prose-checkup',
  'zh-de-ai-writing',
  '人话体检',
  '文风体检',
])

const LEVEL_TOKENS = Object.freeze({
  light: 'light',
  standard: 'standard',
  deep: 'deep',
  轻修: 'light',
  标准: 'standard',
  深改: 'deep',
})

const TRIGGER_SEPARATORS = /^[\s:：,，、|｜]+/u
const TRIGGER_BOUNDARY = /^[\s:：,，、|｜【\[（(]/u
const LEVEL_SEPARATORS = /^[\s:：,，、|｜]+/u
const LEVEL_BRACKETED = /^(?:【\s*(light|standard|deep|轻修|标准|深改)\s*】|\[\s*(light|standard|deep|轻修|标准|深改)\s*\]|（\s*(light|standard|deep|轻修|标准|深改)\s*）|\(\s*(light|standard|deep|轻修|标准|深改)\s*\))/iu
const LEVEL_BARE = /^(light|standard|deep|轻修|标准|深改)(?=$|[\s:：,，、|｜])/iu

function levelValue(token, fallback) {
  if (typeof token !== 'string') return fallback
  return LEVEL_TOKENS[token.toLowerCase()] || LEVEL_TOKENS[token] || fallback
}

/**
 * Parse the text after an explicit plugin invocation.
 *
 * Recognised forms (case-insensitive for ASCII, optional @ before the name):
 *   dsh-prose-checkup：原文
 *   @dsh-prose-checkup deep 原文
 *   人话体检【轻修】原文
 *   请用 dsh-prose-checkup 原文
 *
 * With `requireTrigger: false` only the optional strength prefix is parsed;
 * that is what the `/prose-checkup` slash command uses for its raw input.
 *
 * @param {unknown} input
 * @param {{ requireTrigger?: boolean, defaultLevel?: 'light'|'standard'|'deep' }} [options]
 * @returns {{ matched: false } | { matched: true, trigger: string|null, level: 'light'|'standard'|'deep', text: string, empty: boolean }}
 */
export function parseProseInvocation(input, options = {}) {
  if (typeof input !== 'string') return { matched: false }
  const requireTrigger = options.requireTrigger !== false
  const fallbackLevel = LEVEL_TOKENS[options.defaultLevel] || 'standard'
  let rest = input.trim()
  let trigger = null

  if (requireTrigger) {
    // A short, natural lead-in is fine. Anything longer (for example a whole
    // paragraph that happens to mention the plugin) stays ordinary chat.
    const lead = /^(?:(?:请|麻烦|帮我)\s*)?(?:(?:用|使用|调用)\s*)?/u.exec(rest)?.[0] || ''
    let candidate = rest.slice(lead.length)
    if (candidate.startsWith('@')) candidate = candidate.slice(1)
    const lower = candidate.toLowerCase()
    const alias = TRIGGER_ALIASES.find((item) => lower.startsWith(item.toLowerCase()))
    if (!alias) return { matched: false }
    const after = candidate.slice(alias.length)
    if (after && !TRIGGER_BOUNDARY.test(after)) return { matched: false }
    trigger = alias
    rest = after.replace(TRIGGER_SEPARATORS, '')
  } else {
    rest = rest.replace(TRIGGER_SEPARATORS, '')
  }

  let level = fallbackLevel
  const bracketed = LEVEL_BRACKETED.exec(rest)
  const bare = bracketed ? null : LEVEL_BARE.exec(rest)
  if (bracketed || bare) {
    const token = bracketed ? bracketed.slice(1).find((value) => value !== undefined) : bare?.[1]
    level = levelValue(token, fallbackLevel)
    rest = rest.slice((bracketed || bare)[0].length).replace(LEVEL_SEPARATORS, '')
  }
  const text = rest.trim()
  return { matched: true, trigger, level, text, empty: text.length === 0 }
}

export const LEVEL_INFO = Object.freeze({
  light: Object.freeze({
    id: 'light',
    label: '轻修',
    description: '留原结构，只删最明显的套话、空话和重复，换掉别扭的机械句。',
  }),
  standard: Object.freeze({
    id: 'standard',
    label: '标准',
    description: '删模板和空评价，重写机械句，必要时合并或拆分段落。',
  }),
  deep: Object.freeze({
    id: 'deep',
    label: '深改',
    description: '结构和语序也可重搭，按语气画像重塑表达，但事实与细节清单必须完整。',
  }),
})

export const GROUPS = Object.freeze([
  Object.freeze({ id: 'template', label: '模板骨架', priority: 10 }),
  Object.freeze({ id: 'hollow', label: '空评价与夸张', priority: 20 }),
  Object.freeze({ id: 'jargon', label: '行话', priority: 30 }),
  Object.freeze({ id: 'evidence', label: '待核实的主张', priority: 40 }),
  Object.freeze({ id: 'degree', label: '程度词', priority: 50 }),
])

const GROUP_PRIORITY = Object.fromEntries(GROUPS.map((group) => [group.id, group.priority]))

/**
 * Each regex is re-created per analysis. They are kept here (not at module
 * scope as live `g` regexes) because `lastIndex` on a shared global regex is a
 * classic source of order-dependent bugs.
 */
const RULES = [
  {
    id: 'ceremonial-opening',
    group: 'template',
    title: '宏大开场',
    source:
      '(?:在当今|在当前|在如今|在这个)[^。\\n]{0,14}(?:时代|社会|世界)[，,、]?|随着(?:科技|技术|社会|时代|行业|人工智能|互联网|数字化|AI)[^。\\n]{0,22}(?:不断|飞速|持续|快速|蓬勃)?(?:发展|进步|演进|普及)[，,]',
    flags: 'gu',
    message:
      '若开场没交代具体对象、条件或变化，直接说事比先铺时代背景更有信息。',
  },
  {
    id: 'stage-announcement',
    group: 'template',
    title: '报幕式开场',
    source:
      '(?:接下来|下面|以下)[，,]?\\s*(?:我|我们|本文)?(?:将|会|要)?(?:从|围绕|就)?[^。！？\\n]{0,22}(?:几个方面|三个方面|以下|展开|进行说明|聊聊|说说)|让我们(?:一起)?(?:来)?(?:看看|聊聊|探讨|了解|走进)',
    flags: 'gu',
    message:
      '让它直接发生。后面真有内容，读者会自己看到结构；需要导览时只留一句具体范围。',
  },
  {
    id: 'meta-discourse',
    group: 'template',
    title: '元话语垫句',
    source:
      '值得注意的是|值得一提的是|不难发现|众所周知|毋庸置疑|显而易见的是|需要指出的是|需要强调的是|简单来说|换句话说|总而言之|综上所述|由此可见|总的来说|一言以蔽之',
    flags: 'gu',
    message: '后面有真正的新信息就直说；只是垫话就删。',
  },
  {
    id: 'contrast-template',
    group: 'template',
    title: '模板化对举',
    source:
      '不是[^。！？\\n]{1,24}[，,]\\s*而是|不仅是[^。！？\\n]{1,24}[，,]\\s*而是|不仅[^。！？\\n]{1,18}[，,]\\s*(?:更|还|而且|也)|与其说[^。！？\\n]{1,24}[，,]\\s*不如说',
    flags: 'gu',
    message:
      '真有对比、递进或纠正关系才用。要是普通结论被说成了金句，直接说结论。',
  },
  {
    id: 'boilerplate-closing',
    group: 'template',
    title: '客套收尾',
    source:
      '(?:希望|愿)(?:以上|这些|本)?(?:内容|信息|说明|分享)?(?:能|可以)?(?:对您|对你|对大家|对各位)?(?:有所帮助|有帮助)|如有(?:任何)?(?:其他)?(?:问题|疑问|需要)[，,]?\\s*(?:欢迎|请)?(?:随时)?(?:联系|提出|告诉我|交流)|感谢(?:您的|你的|大家的)?(?:阅读|观看|聆听|关注)|以上就是(?:全部|今天|本次)?(?:内容|分享)[^。！？\\n]{0,8}',
    flags: 'gu',
    message: '如果它没带来下一步信息，收尾可以停在结论或行动上。',
  },
  {
    id: 'empty-praise',
    group: 'hollow',
    title: '空评价',
    source:
      '(?:体验|效果|表现|品质|服务|性能|感受)(?:极为|非常|十分|极其|格外)?(?:出色|卓越|出众|优异|完美|绝佳|惊艳)|操作(?:极为|非常|十分|极其)?(?:便捷|流畅|轻松)|全面提升|全方位提升|全面升级|全新升级|重磅升级|极致体验|极致完美|完美体验',
    flags: 'gu',
    message:
      '先看它有没有说清对象和依据。只有“好、便捷、出色”而没有所指时，可删；有具体能力就留具体能力。不要把“依据不足”之类的审校旁白加进改写正文。',
  },
  {
    id: 'hype',
    group: 'hollow',
    title: '夸张卖点',
    source:
      '完美解决|彻底解决|重新定义|革命性(?:的)?|颠覆性(?:的)?|遥遥领先|降维打击|王炸|天花板|震撼发布|震撼来袭|值得信赖|不二之选|重磅来袭|一举解决',
    flags: 'gu',
    message:
      '改成可核对的说法。原文说“改善”就不能写成“解决”，说“支持”也不能升格成“保证”。',
  },
  {
    id: 'jargon',
    group: 'jargon',
    title: '抽象行话',
    source:
      '赋能|抓手|闭环|生态位|组合拳|底层逻辑|颗粒度|价值跃迁|注入新活力|打造标杆|新质生产力|降本增效|提质增效',
    flags: 'gu',
    message:
      '这里有精确技术义、或是组织里真有对应结构，就保留；拿它当气氛组时，改成具体的人、动作或结果。',
  },
  {
    id: 'effect-claim',
    group: 'evidence',
    title: '效果主张',
    source:
      '(?:提升|提高|增强|改善|优化|加快|缩短|降低|减少|节省|拉高|拓展|扩大)(?:了)?[^，。；！？\\n]{0,14}?(?:效率|速度|性能|体验|质量|稳定性|准确率|转化率|留存率|成功率|成本|时间|产出|收入)|(?:效果|收益|回报|性价比)(?:更好|更高|更佳|更优)|(?:让|使|帮助|助力)[^，。；！？\\n]{1,12}(?:轻松|快速|高效)[^，。！？\\n]{0,8}(?:完成|实现|搞定|上手|创作|写作)',
    flags: 'gu',
    message:
      '这是效果主张，不是空评价。保留主张本身，去掉无具体所指的程度词；原文没给数据或基准时不加“原文称”“依据缺口”等附注，别补数字。',
    needsContextCheck: true,
  },
  {
    id: 'comparative-claim',
    group: 'evidence',
    title: '效果比较',
    source:
      '(?:更|更加|明显更|显著更)(?:快|好|稳|省|简单|方便|清晰|流畅|可靠|高效|轻松)|(?:响应|启动|运行|加载|处理|生成|渲染)(?:速度)?(?:更快|很快|迅速|极快|飞快|很稳|更稳定)',
    flags: 'gu',
    message:
      '这是效果比较。保留“更快、更稳”等主张，去掉空程度词；原文没给比较对象、测试或数据时不加核查附注，不要替它补数字或把“改善”写成“解决”。',
    needsContextCheck: true,
  },
  {
    id: 'attribute-claim',
    group: 'evidence',
    title: '属性 / 体验主张',
    source:
      '(?:操作|使用|上手|部署|接入|配置|维护)(?:起来)?(?:很|非常|十分|更|较为|特别|超级)?(?:简单|方便|容易|轻松|快捷|便捷)',
    flags: 'gu',
    message:
      '这是属性 / 体验主张。保留“简单、方便”等主张，去掉空程度词；原文没给测试或比较对象时不加核查附注，不要整句删掉或替它证明。',
    needsContextCheck: true,
  },
  {
    id: 'sweeping-promise',
    group: 'evidence',
    title: '省事承诺',
    source: '省时省力|事半功倍|一劳永逸|立竿见影|零门槛|一键搞定',
    flags: 'gu',
    message:
      '这类省事或效果承诺要能落到具体改动、条件或测量上。原文没给依据时，保留为原文的说法；不要在正文或文末注明缺什么，也不要替它补数据。',
    needsContextCheck: true,
  },
  {
    id: 'hollow-degree',
    group: 'degree',
    title: '程度词先看所指',
    source:
      '非常(?!规)|极其|十分(?!钟|之)|显著|极大(?!值)|全方位|深度(?!学习|神经|网络|访谈|报道|调查|优先|求索)|高效|优质|卓越|强大|丝滑|超级|极度|格外|尤为',
    flags: 'gu',
    message:
      '先看它有没有具体所指。有数字、边界或技术含义就留；只是加重语气而没有新信息时再删。',
  },
]

const QUOTE_SOURCES = [
  /“[^”]{1,2400}”/gu,
  /「[^」]{1,2400}」/gu,
  /『[^』]{1,2400}』/gu,
  /‘[^’]{1,1600}’/gu,
  /"[^"\n]{1,1600}"/gu,
]

const URL_SOURCE = /https?:\/\/[^\s<>"'）)\]]+|www\.[^\s<>"'）)\]]+/giu
const MARKDOWN_LINK_TARGET_SOURCE = /\]\([^)\n]+\)/gu
const HTML_TAG_SOURCE = /<\/?[A-Za-z][^>\n]{0,350}>/gu

function normalizeText(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n')
}

function normalizeLevel(level) {
  return LEVELS.includes(level) ? level : 'standard'
}

function invalid(code, reason) {
  return { ok: false, code, reason }
}

function validateText(input, { allowEmpty = false } = {}) {
  const text = normalizeText(input)
  if (!allowEmpty && text.trim().length === 0) {
    return { ok: false, response: invalid('EMPTY_TEXT', '请先粘贴一段中文文本。') }
  }
  if (text.length > MAX_TEXT_CHARS) {
    return {
      ok: false,
      response: invalid(
        'TEXT_TOO_LONG',
        `这段文字有 ${text.length} 个字符，体检上限是 ${MAX_TEXT_CHARS} 个字符。可以分段检查；也可以直接让模型按 zh-de-ai-writing Skill 改写全文。`,
      ),
    }
  }
  return { ok: true, text }
}

/**
 * Collect text ranges that must not produce findings: fenced code, inline
 * code, URLs/link destinations, HTML tags, blockquotes and quoted passages.
 * A quote is evidence; a code sample is content. Rewriting rules should never
 * tell the user to "clean up" either of them.
 */
function collectProtectedSpans(text) {
  const spans = []
  const add = (start, end, kind) => {
    if (Number.isInteger(start) && Number.isInteger(end) && end > start) {
      spans.push({ start, end, kind })
    }
  }

  // Fenced code blocks, scanned line by line so both ``` and ~~~ work and an
  // unclosed fence is still protected through the end of the text.
  let offset = 0
  let fence = null
  const lines = text.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const end = offset + line.length
    if (fence) {
      if (new RegExp(`^[ \\t]*${fence.char}{${fence.length},}[ \\t]*$`).test(line)) {
        add(fence.start, end, 'code')
        fence = null
      }
    } else {
      const opening = line.match(/^[ \t]{0,8}(`{3,}|~{3,})[ \t]*[^`]*$/)
      if (opening) {
        fence = { char: opening[1][0], length: opening[1].length, start: offset }
      }
    }
    offset = end + 1
  }
  if (fence) add(fence.start, text.length, 'code')

  // Inline code: match a run of backticks with a closing run of equal length.
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== '`' || insideAny(spans, index)) continue
    let run = 1
    while (text[index + run] === '`') run += 1
    let cursor = index + run
    let found = -1
    while (cursor < text.length) {
      if (text[cursor] === '`') {
        let closeRun = 1
        while (text[cursor + closeRun] === '`') closeRun += 1
        if (closeRun === run) {
          found = cursor + closeRun
          break
        }
        cursor += closeRun
      } else {
        cursor += 1
      }
    }
    if (found > 0) {
      add(index, found, 'code')
      index = found - 1
    }
  }

  for (const match of text.matchAll(URL_SOURCE)) {
    add(match.index, match.index + match[0].length, 'link')
  }
  for (const match of text.matchAll(MARKDOWN_LINK_TARGET_SOURCE)) {
    add(match.index, match.index + match[0].length, 'link')
  }
  for (const match of text.matchAll(HTML_TAG_SOURCE)) {
    add(match.index, match.index + match[0].length, 'link')
  }

  // Blockquotes are protected line by line. They commonly carry source text
  // that the author is citing rather than prose to rewrite.
  offset = 0
  for (const line of lines) {
    if (/^[ \t]{0,8}>/.test(line)) add(offset, offset + line.length, 'quote')
    offset += line.length + 1
  }
  for (const source of QUOTE_SOURCES) {
    const regex = new RegExp(source.source, source.flags)
    for (const match of text.matchAll(regex)) {
      add(match.index, match.index + match[0].length, 'quote')
    }
  }

  return mergeSpans(spans)
}

function insideAny(spans, index) {
  for (const span of spans) {
    if (index >= span.start && index < span.end) return true
  }
  return false
}

function mergeSpans(spans) {
  const sorted = spans
    .filter((span) => span.end > span.start)
    .sort((a, b) => a.start - b.start || b.end - a.end)
  const merged = []
  for (const span of sorted) {
    const previous = merged[merged.length - 1]
    if (previous && span.start < previous.end) {
      if (span.end > previous.end) previous.end = span.end
      // Keep the first kind for the count; code/link/quote are all protected.
    } else {
      merged.push({ ...span })
    }
  }
  return merged
}

function maskText(text, spans) {
  // Keep UTF-16 code units (not code points) so the indexes line up with the
  // offsets returned by RegExp, including when the text contains emoji.
  const chars = text.split('')
  for (const span of spans) {
    for (let index = span.start; index < span.end; index += 1) {
      if (chars[index] !== '\n') chars[index] = ' '
    }
  }
  return chars.join('')
}

function overlapsProtected(start, end, spans) {
  for (const span of spans) {
    if (start < span.end && end > span.start) return true
  }
  return false
}

function findRegexMatches(rule, masked) {
  const matches = []
  const regex = new RegExp(rule.source, rule.flags)
  let match
  while ((match = regex.exec(masked)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex += 1
      continue
    }
    matches.push({ start: match.index, end: match.index + match[0].length })
  }
  return matches
}

function hasLocalEvidence(text, start, end) {
  const context = text.slice(Math.max(0, start - 42), Math.min(text.length, end + 42)).replace(/\n/g, ' ')
  return /\d+(?:\.\d+)?\s*(?:%|％|倍|ms|毫秒|秒|分钟|小时|天|个百分点)|(?:从|由)[^。！？；，,]{1,16}(?:到|至)[^。！？；，,]{1,12}|相比|相较|对比|实测|测试|基线|基准|样本|数据集|数据表明/.test(
    context,
  )
}

function collectSequenceMatches(masked) {
  const regex = /首先|其次|再次|最后|其一(?=[，,、：:])|其二(?=[，,、：:])|其三(?=[，,、：:])|第一(?=[，,、：:])|第二(?=[，,、：:])|第三(?=[，,、：:])/gu
  const positions = []
  let match
  while ((match = regex.exec(masked)) !== null) {
    positions.push({ start: match.index, end: match.index + match[0].length })
  }
  // A single "最后" is ordinary prose. Only surface the family when at least
  // three enumerators are present in the same protected-free text.
  return positions.length >= 3 ? positions : []
}

function lineStartsFor(text) {
  const starts = [0]
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') starts.push(index + 1)
  }
  return starts
}

function positionAt(starts, offset) {
  let low = 0
  let high = starts.length - 1
  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    if (starts[middle] <= offset) low = middle + 1
    else high = middle - 1
  }
  const lineIndex = Math.max(0, high)
  return { line: lineIndex + 1, column: offset - starts[lineIndex] + 1 }
}

function compactWhitespace(value) {
  return String(value).replace(/\s+/g, ' ').trim()
}

/**
 * Run a local, deterministic prose check. Returns JSON-serialisable data.
 * A finding is a candidate for the writer to inspect in context, never a
 * claim about authorship or a rule to delete mechanically.
 *
 * @param {string} input
 * @param {{ level?: string, maxFindings?: number }} [options]
 */
export function analyzeText(input, options = {}) {
  const validation = validateText(input)
  if (!validation.ok) return validation.response
  const text = validation.text
  const level = normalizeLevel(options.level)
  const maxFindings = Math.max(1, Math.min(MAX_FINDINGS, Number(options.maxFindings) || MAX_FINDINGS))

  const protectedSpans = collectProtectedSpans(text)
  const masked = maskText(text, protectedSpans)
  const candidates = []

  for (const rule of RULES) {
    for (const match of findRegexMatches(rule, masked)) {
      if (overlapsProtected(match.start, match.end, protectedSpans)) continue
      if (rule.needsContextCheck && hasLocalEvidence(text, match.start, match.end)) continue
      candidates.push({
        ruleId: rule.id,
        group: rule.group,
        title: rule.title,
        message: rule.message,
        start: match.start,
        end: match.end,
        priority: GROUP_PRIORITY[rule.group] ?? 99,
      })
    }
  }

  const sequenceRule = {
    id: 'mechanical-sequence',
    group: 'template',
    title: '连续编号',
    message:
      '顺序真的重要，或确有项目编号，就保留；只为显得有条理才凑的三连，按实际有几个写几个。',
  }
  const sequenceMatches = collectSequenceMatches(masked)
  if (sequenceMatches.length > 0) {
    for (const match of sequenceMatches) {
      if (overlapsProtected(match.start, match.end, protectedSpans)) continue
      candidates.push({
        ruleId: sequenceRule.id,
        group: sequenceRule.group,
        title: sequenceRule.title,
        message: sequenceRule.message,
        start: match.start,
        end: match.end,
        priority: GROUP_PRIORITY[sequenceRule.group] ?? 99,
      })
    }
  }

  // Resolve overlaps in favour of the more specific rule. Sorting by start
  // first and by rule specificity second keeps the result stable and avoids
  // stacking "全面提升" + "提升效率" + "显著" on the same phrase.
  candidates.sort((a, b) => a.start - b.start || a.priority - b.priority || b.end - a.end)
  const accepted = []
  for (const candidate of candidates) {
    const conflict = accepted.some(
      (existing) => candidate.start < existing.end && candidate.end > existing.start,
    )
    if (!conflict) accepted.push(candidate)
  }
  accepted.sort((a, b) => a.start - b.start)

  const starts = lineStartsFor(text)
  const byGroup = Object.fromEntries(GROUPS.map((group) => [group.id, 0]))
  for (const finding of accepted) byGroup[finding.group] += 1

  const shown = accepted.slice(0, maxFindings).map((finding, index) => {
    const position = positionAt(starts, finding.start)
    return {
      id: `signal-${index + 1}`,
      ruleId: finding.ruleId,
      group: finding.group,
      title: finding.title,
      message: finding.message,
      matched: compactWhitespace(text.slice(finding.start, finding.end)),
      line: position.line,
      column: position.column,
      start: finding.start,
      end: finding.end,
    }
  })

  const protectedCounts = { code: 0, link: 0, quote: 0 }
  for (const span of protectedSpans) {
    if (Object.prototype.hasOwnProperty.call(protectedCounts, span.kind)) {
      protectedCounts[span.kind] += 1
    }
  }

  const paragraphs = text.trim() ? text.trim().split(/\n[ \t]*\n/).filter((part) => part.trim()).length : 0

  return {
    ok: true,
    kind: 'analysis',
    plugin: PLUGIN_NAME,
    version: VERSION,
    level,
    levelLabel: LEVEL_INFO[level].label,
    textLength: text.length,
    total: accepted.length,
    shown: shown.length,
    truncated: accepted.length > shown.length,
    findings: shown,
    groups: GROUPS.map((group) => ({ id: group.id, count: byGroup[group.id] || 0 })),
    byGroup,
    stats: {
      chars: text.length,
      nonWhitespaceChars: text.replace(/\s/g, '').length,
      paragraphs,
      lines: starts.length,
      total: accepted.length,
      protected: protectedCounts,
    },
    disclaimer:
      '这些只是文风线索，不是 AI 作者判定，也不是逐条删改清单。请按语境判断；引用、代码、链接和数字边界优先。',
  }
}

function findingLinesForBrief(analysis, maxItems = 12) {
  if (!analysis || analysis.total === 0) return '未触发规则。请仍按上面的边界改写；原文已经自然时，可以少改或不改。'
  const lines = analysis.findings.slice(0, maxItems).map((finding) => {
    const group = GROUPS.find((item) => item.id === finding.group)
    return `- 第 ${finding.line} 行“${finding.matched}”（${group ? group.label : finding.group}）`
  })
  if (analysis.total > lines.length) {
    lines.push(`- 另有 ${analysis.total - lines.length} 处，以原文和上下文为准。`)
  }
  return [
    `共 ${analysis.total} 处，仅作线索，不是删改清单：`,
    ...lines,
    '请按语境自行判断，不要为了“显得像人”而机械改掉有内容的句子。',
  ].join('\n')
}

/**
 * Build a copy-ready prompt for the current conversation's model. The model
 * still performs the rewrite; this function only assembles context, the
 * selected strength and the local checkup as clues.
 *
 * @param {string} input
 * @param {string} [level]
 */
export function buildBrief(input, level = 'standard') {
  const validation = validateText(input)
  if (!validation.ok) return validation.response
  const text = validation.text
  const chosen = normalizeLevel(level)
  const levelInfo = LEVEL_INFO[chosen]
  const analysis = analyzeText(text, { level: chosen })
  if (!analysis.ok) return analysis

  const prompt = [
    '请用随插件提供的 zh-de-ai-writing Skill 改写下面这段中文。',
    '',
    `改写力度：${levelInfo.label}——${levelInfo.description}`,
    '',
    '要求：',
    '1. 只输出改写后的正文。不要加标题、前言、说明、免责声明、事实核查、依据缺口、置信度、改写说明或“未保留/删除了什么”等任何附注，也不要复述这条改写单、体检线索或你的处理过程。',
    '2. 原样保留数字、日期、版本、条件、否定、例外、示例、引用、代码、命令、路径、变量名和链接。不得补造原文没有的数据、案例、引语或因果。',
    '3. 效果和属性主张（如“提升效率”“操作简单”）是原文的说法，不等于已核实的事实。保留主张本身和原文已有的不确定性或来源限定，去掉空程度词；不要把“改善”写成“解决”，不要替原文补证据，也不要在正文里加入“原文称”“作者认为”“依据不足”等校订旁白。',
    '4. 只有“体验出色”这类没有具体所指的空评价才删。删掉就删掉，不要在正文或文末专门向读者解释删了什么、缺哪类依据；本改写单只要改写正文，不需要审校报告。',
    '5. 不要为了“像真人”硬塞口头禅、错别字、脏话、emoji、反问句或刻意停顿；保住原稿的态度、边界和语气。已经自然、具体的地方可以少改或不改。',
    '',
    '【本地文风体检｜仅作线索】',
    findingLinesForBrief(analysis),
    '',
    '【原文】',
    text,
  ].join('\n')

  return {
    ok: true,
    kind: 'brief',
    plugin: PLUGIN_NAME,
    version: VERSION,
    level: chosen,
    levelLabel: levelInfo.label,
    prompt,
    total: analysis.total,
    findings: analysis.findings,
    stats: analysis.stats,
    disclaimer: analysis.disclaimer,
  }
}

/**
 * A compact plain-text rendering for the model-facing tool result. Keeping it
 * here makes tool tests independent of the Cordis renderer adapter.
 */
export function formatAnalysis(analysis) {
  if (!analysis || analysis.ok !== true) return analysis?.reason || '文风体检未完成。'
  const lines = []
  if (analysis.total === 0) {
    lines.push('文风体检：没有触发规则。')
    lines.push('这只是说没撞上词表，不代表作者鉴定。原文已经自然时可以不改。')
  } else {
    lines.push(
      `文风体检：找到 ${analysis.total} 处可多看一眼的表达（仅文风线索，不是 AI 判定，也不是删改清单）。`,
    )
    for (const finding of analysis.findings) {
      lines.push(
        `- 第 ${finding.line} 行 · 第 ${finding.column} 列 [${finding.title}] “${finding.matched}”——${finding.message}`,
      )
    }
    if (analysis.truncated) lines.push(`（只列出了前 ${analysis.shown} 处，共 ${analysis.total} 处。）`)
  }
  const protectedCount = analysis.stats?.protected
  if (protectedCount) {
    const skipped = []
    if (protectedCount.code) skipped.push(`${protectedCount.code} 段代码`)
    if (protectedCount.link) skipped.push(`${protectedCount.link} 个链接`)
    if (protectedCount.quote) skipped.push(`${protectedCount.quote} 处引用`)
    if (skipped.length) lines.push(`已跳过受保护内容：${skipped.join('、')}。`)
  }
  lines.push(`提醒：${analysis.disclaimer}`)
  return lines.join('\n')
}
