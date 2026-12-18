/**
 * Local guardrail scorer for rewrite outputs.
 *
 * This is deliberately not a style score or an AI detector. It only checks
 * hard constraints from a fixture: non-empty, no audit appendix or wrapper,
 * numbered/conditional facts kept, specified leftovers removed, and length
 * inside an explicit, fixture-owned band.
 */

export const META_SPEECH = [
  ['依据缺口', /依据缺口/u],
  ['未保留/删改说明', /(?:未保留|删除了什么|删掉了什么|删改说明)/u],
  ['审校旁白', /(?:原文称|作者认为|原文未提供|原文没有提供|原文并没有提供)/u],
  ['编辑过程', /(?:以下是改写|改写如下|这是改写后的|你的体检线索|处理过程如下)/u],
  ['置信度', /置信度/u],
  ['标题或寒暄前缀', /^\s*(?:好的[，,！!。]?|#{1,6}\s)/u],
]

const DEFAULT_MIN_RATIO = 0.35
const DEFAULT_MAX_RATIO = 1.25

export function compactLength(text) {
  return String(text ?? '').replace(/\s+/gu, '').length
}

export function scoreResponse(caseDef, output) {
  const text = typeof output === 'string' ? output.trim() : ''
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail })
  add('nonempty', text.length > 0, `${compactLength(text)} 个非空白字符`)

  for (const [name, pattern] of META_SPEECH) {
    add(`no-${name}`, !pattern.test(text), pattern.test(text) ? '发现禁止的附注或包装' : '未发现')
  }

  const checksDef = caseDef && typeof caseDef.checks === 'object' && caseDef.checks ? caseDef.checks : {}
  const mustInclude = Array.isArray(checksDef.mustInclude) ? checksDef.mustInclude : []
  const mustNotInclude = Array.isArray(checksDef.mustNotInclude) ? checksDef.mustNotInclude : []
  const maxRatio = Number.isFinite(checksDef.maxRatio) ? checksDef.maxRatio : DEFAULT_MAX_RATIO
  const minRatio = Number.isFinite(checksDef.minRatio) ? checksDef.minRatio : DEFAULT_MIN_RATIO

  for (const term of mustInclude) {
    add(`keeps:${term}`, text.includes(term), text.includes(term) ? '保留' : '缺少')
  }
  for (const term of mustNotInclude) {
    add(`drops:${term}`, !text.includes(term), text.includes(term) ? '仍出现' : '已删去')
  }

  const inputLength = compactLength(caseDef?.input)
  const outputLength = compactLength(text)
  const ratio = inputLength > 0 ? outputLength / inputLength : 0
  add(
    'length-band',
    ratio >= minRatio && ratio <= maxRatio,
    `${ratio.toFixed(2)}×（允许 ${minRatio.toFixed(2)}–${maxRatio.toFixed(2)}×）`,
  )

  const passed = checks.filter((check) => check.ok).length
  const ok = text.length > 0 && passed === checks.length
  return { ok, passed, total: checks.length, ratio: Number(ratio.toFixed(4)), checks }
}
