import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
const marker = "    return {\n      inject: ['slots'],"

function loadClient({ navigatorLanguage = 'zh-CN' } = {}) {
  assert.ok(source.includes(marker), 'client.js should expose its module definition for this sandbox')
  const instrumented = source.replace(
    marker,
    "    return {\n      __test: { NESTED, makeT, slotLabel, fill, activeLanguage, planFillAction, planDraftLoad, briefRequestArgs, previewSegments, focusWrapIndex, getTabbableElements, listContextPresets, contextPresetState, contextPresetChips, structureSignalItems, structureSummaryView },\n      inject: ['slots'],",
  )
  let definition
  const fakeReact = {
    createElement(type, props, ...children) {
      return { type, props, children }
    },
    Fragment: Symbol.for('react.fragment'),
  }
  const fakeReactDOM = { createPortal(node) { return node } }
  const require = (id) => {
    if (id === 'react') return fakeReact
    if (id === 'react-dom') return fakeReactDOM
    throw new Error(`unexpected client require: ${id}`)
  }
  const sandbox = {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    navigator: { language: navigatorLanguage },
    console,
    setTimeout,
    clearTimeout,
  }
  vm.createContext(sandbox)
  new vm.Script(instrumented, { filename: 'client.js' }).runInContext(sandbox)
  assert.ok(definition, 'client.js should register itself with the module loader')
  const plugin = definition.factory(require)
  assert.ok(plugin.__test, 'sandbox should expose the client test hooks')
  return { plugin, sandbox, ...plugin.__test }
}

const plain = (value) => JSON.parse(JSON.stringify(value))
const client = loadClient()
const nested = plain(client.NESTED)

test('the dictionaries embedded in client.js stay in sync with both locale JSON files', () => {
  for (const language of ['zh', 'en']) {
    const onDisk = JSON.parse(fs.readFileSync(path.join(root, 'locale', `${language}.json`), 'utf8'))
    assert.deepEqual(nested[language], onDisk)
  }
})

test('fill substitutes supplied placeholders only and keeps replacement text literal', () => {
  assert.equal(client.fill('{n} 处可多看一眼（上限 {max}）', { n: 3, max: 12 }), '3 处可多看一眼（上限 12）')
  assert.equal(client.fill('{n} / {missing}', { n: 5 }), '5 / {missing}')
  assert.equal(client.fill('{value}', { value: '$&-$1-$$' }), '$&-$1-$$')
  assert.equal(client.fill('{zero}', { zero: 0 }), '0')
})

test('activeLanguage reads the host locale and safely defaults to Chinese', () => {
  assert.equal(client.activeLanguage({ locale: { getLocale: () => ({ active: 'en-US' }) } }), 'en')
  assert.equal(client.activeLanguage({ locale: { getLocale: () => ({ active: 'fr-FR' }) } }), 'zh')
  assert.equal(
    client.activeLanguage({ locale: { getLocale: () => { throw new Error('not ready') } } }),
    'zh',
  )
  assert.equal(client.activeLanguage(undefined), 'zh')
})

test('makeT prefers a resolved host translation and replaces named placeholders', () => {
  const props = {
    locale: { getLocale: () => ({ active: 'en-US' }) },
    t(key) {
      return key === 'editor.charCount' ? 'Host: {n} of {max}' : key
    },
  }
  const t = client.makeT(props)
  assert.equal(t('editor.charCount', { n: 5, max: 12000 }), 'Host: 5 of 12000')
  assert.equal(t('button.label'), nested.en.button.label)
})

test('makeT falls back to the bundled dictionary for empty, thrown or untranslated host calls', () => {
  const english = { getLocale: () => ({ active: 'en-US' }) }
  const empty = client.makeT({ locale: english, t: () => '' })
  const thrown = client.makeT({ locale: english, t: () => { throw new Error('missing locale bundle') } })
  const untranslated = client.makeT({ locale: english, t: (key) => key })
  assert.equal(empty('editor.required'), nested.en.editor.required)
  assert.equal(thrown('editor.required'), nested.en.editor.required)
  assert.equal(untranslated('editor.required'), nested.en.editor.required)
  assert.equal(thrown('editor.charCount', { n: 2, max: 10 }), nested.en.editor.charCount.replaceAll('{n}', '2').replaceAll('{max}', '10'))
  assert.equal(thrown('does.not.exist'), 'does.not.exist')
})

test('slotLabel prefers a real host-bound label and otherwise follows the active language', () => {
  const bound = {
    bind(namespace) {
      assert.equal(namespace, 'prose-checkup')
      return (key) => (key === 'button.label' ? 'Bound checkup' : key)
    },
  }
  assert.equal(client.slotLabel(bound), 'Bound checkup')

  const english = {
    bind: () => (key) => key,
    getLocale: () => ({ active: 'en-US' }),
  }
  assert.equal(client.slotLabel(english), 'Plain speech')
  assert.equal(client.slotLabel({ getLocale: () => ({ active: 'fr-FR' }) }), '人话体检')
})

test('slotLabel falls back to navigator language or Chinese when locale calls throw', () => {
  const broken = {
    bind() { throw new Error('no translation') },
    getLocale() { throw new Error('no locale') },
  }
  assert.equal(client.slotLabel(broken), '人话体检')
  const englishClient = loadClient({ navigatorLanguage: 'en-GB' })
  assert.equal(englishClient.slotLabel(undefined), 'Plain speech')
  englishClient.sandbox.navigator.language = 'zh-TW'
  assert.equal(englishClient.slotLabel(undefined), '人话体检')
})

test('planFillAction refuses an empty prompt and reports a missing composer input action', () => {
  assert.deepEqual(plain(client.planFillAction({ prompt: '', liveDraft: '', canFill: true })), { type: 'fail' })
  assert.deepEqual(
    plain(client.planFillAction({ prompt: 'use this brief', liveDraft: '', canFill: false })),
    { type: 'unavailable' },
  )
})

test('planFillAction fills an empty draft directly and accepts an already identical draft', () => {
  assert.deepEqual(
    plain(client.planFillAction({ prompt: 'brief', liveDraft: '', canFill: true, fillState: null, confirmedDraft: null })),
    { type: 'apply' },
  )
  assert.deepEqual(
    plain(client.planFillAction({ prompt: 'brief', liveDraft: '  \n', canFill: true, fillState: null, confirmedDraft: null })),
    { type: 'apply' },
  )
  assert.deepEqual(
    plain(client.planFillAction({ prompt: 'brief', liveDraft: 'brief', canFill: true, fillState: null, confirmedDraft: null })),
    { type: 'filled', close: true },
  )
})

test('planFillAction asks twice before replacing a non-empty edited draft', () => {
  const first = { prompt: 'brief', liveDraft: '我还没写完', canFill: true, fillState: null, confirmedDraft: null }
  assert.deepEqual(plain(client.planFillAction(first)), { type: 'confirm', confirmDraft: '我还没写完' })
  assert.deepEqual(
    plain(client.planFillAction({ ...first, fillState: 'filled', confirmedDraft: null })),
    { type: 'confirm', confirmDraft: '我还没写完' },
  )
  assert.deepEqual(
    plain(client.planFillAction({ ...first, fillState: 'confirm', confirmedDraft: '我还没写完' })),
    { type: 'apply' },
  )
  assert.deepEqual(
    plain(client.planFillAction({ ...first, fillState: 'confirm', confirmedDraft: '另一份草稿' })),
    { type: 'confirm', confirmDraft: '我还没写完' },
  )
})

test('planDraftLoad treats an empty editor directly but confirms before overwriting edits', () => {
  assert.deepEqual(plain(client.planDraftLoad({ text: '', liveDraft: '  \n' })), { type: 'unavailable' })
  assert.deepEqual(plain(client.planDraftLoad({ text: '同一份', liveDraft: '同一份' })), { type: 'focus' })
  assert.deepEqual(plain(client.planDraftLoad({ text: '', liveDraft: '新的草稿' })), { type: 'apply' })
  assert.deepEqual(plain(client.planDraftLoad({ text: ' \n', liveDraft: '新的草稿' })), { type: 'apply' })
  assert.deepEqual(
    plain(client.planDraftLoad({ text: '我写的内容', liveDraft: '新的草稿', confirmingDraft: null })),
    { type: 'confirm', draft: '新的草稿' },
  )
  assert.deepEqual(
    plain(client.planDraftLoad({ text: '我写的内容', liveDraft: '新的草稿', confirmingDraft: '新的草稿' })),
    { type: 'apply' },
  )
  assert.deepEqual(
    plain(client.planDraftLoad({ text: '我写的内容', liveDraft: '又改过的草稿', confirmingDraft: '新的草稿' })),
    { type: 'confirm', draft: '又改过的草稿' },
  )
})

test('briefRequestArgs sends trim context, unique ignore ids and the active UI language', () => {
  const args = client.briefRequestArgs({
    text: '一段文字',
    level: 'deep',
    mode: 'review',
    context: '  给同事看的说明  ',
    ignoredIds: new Set(['a', 7, 'b', 'a']),
    lang: 'en',
  })
  assert.deepEqual(plain(args), {
    text: '一段文字',
    level: 'deep',
    mode: 'review',
    context: '给同事看的说明',
    ignoreIds: ['a', 'b'],
    lang: 'en',
  })
  assert.deepEqual(plain(client.briefRequestArgs(undefined)), {
    text: '',
    context: '',
    ignoreIds: [],
    lang: 'zh',
  })
  assert.equal(client.briefRequestArgs({ lang: 'fr' }).lang, 'zh')
})

test('previewSegments splits source text once, skipping overlaps and invalid ranges', () => {
  const findings = [
    { id: 'a', start: 1, end: 3 },
    { id: 'overlap', start: 2, end: 4 },
    { id: 'bad', start: -1, end: 2 },
    { id: 'empty', start: 3, end: 3 },
    { id: 'c', start: 4, end: 5 },
  ]
  const segments = plain(client.previewSegments('甲乙丙丁戊', findings))
  assert.deepEqual(
    segments.map((segment) => [segment.kind, segment.text, segment.finding?.id]),
    [
      ['text', '甲', undefined],
      ['finding', '乙丙', 'a'],
      ['text', '丁', undefined],
      ['finding', '戊', 'c'],
    ],
  )
  assert.deepEqual(plain(client.previewSegments('abc', null)), [{ kind: 'text', text: 'abc' }])
})

test('focusWrapIndex wraps forwards, backwards and from outside the tab order', () => {
  assert.equal(client.focusWrapIndex(4, 0, false), 1)
  assert.equal(client.focusWrapIndex(4, 3, false), 0)
  assert.equal(client.focusWrapIndex(4, -1, false), 0)
  assert.equal(client.focusWrapIndex(4, 0, true), 3)
  assert.equal(client.focusWrapIndex(4, 2, true), 1)
  assert.equal(client.focusWrapIndex(4, -1, true), 3)
  assert.equal(client.focusWrapIndex(1, 0, false), 0)
  assert.equal(client.focusWrapIndex(1, 0, true), 0)
  assert.equal(client.focusWrapIndex(0, 0, false), -1)
})

test('getTabbableElements keeps visible enabled controls and skips hidden or negative ones', () => {
  const make = (id, attrs = {}, extra = {}) => ({
    id,
    disabled: false,
    hidden: false,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null
    },
    closest() {
      return null
    },
    ...extra,
  })
  const visible = make('visible', { tabindex: '0' })
  const nodes = [
    visible,
    make('disabled', {}, { disabled: true }),
    make('aria-hidden', { 'aria-hidden': 'true' }),
    make('hidden-prop', {}, { hidden: true }),
    make('hidden-parent', {}, { closest: () => make('section') }),
    make('negative', { tabindex: '-1' }),
  ]
  const root = {
    querySelectorAll(selector) {
      assert.match(selector, /button/)
      assert.match(selector, /textarea/)
      return nodes
    },
  }
  assert.deepEqual(
    Array.from(client.getTabbableElements(root), (element) => element.id),
    ['visible'],
  )
  assert.equal(client.getTabbableElements(null).length, 0)
})

test('both locale bundles carry every newly exposed mode, context and editor key', () => {
  const keys = [
    'editor.editTab', 'editor.previewTab', 'editor.previewLabel', 'editor.previewHint',
    'editor.viewLabel', 'editor.loadDraft', 'editor.confirmDraft', 'editor.draftConfirm',
    'editor.overLimit', 'mode.label', 'mode.rewrite', 'mode.review', 'mode.rewriteHint',
    'mode.reviewHint', 'context.label', 'context.placeholder', 'context.hint',
    'result.truncatedGroup', 'result.dismiss', 'result.restore', 'result.dismissAria',
    'result.restoreAria', 'finding.markAria', 'brief.contextLabel', 'brief.contextPlaceholder',
    'brief.controlsHint', 'brief.dirty', 'brief.refresh', 'brief.refreshReview', 'brief.refreshing',
  ]
  for (const language of ['zh', 'en']) {
    for (const key of keys) {
      const value = key.split('.').reduce((node, part) => node && node[part], nested[language])
      assert.equal(typeof value, 'string', `${language} should define ${key}`)
      assert.notEqual(value, key)
      assert.ok(value.length > 0)
    }
  }
})

test('context presets ship seven localized chips; the review-only chip stays out of rewrite', () => {
  for (const language of ['zh', 'en']) {
    const t = client.makeT({ locale: { getLocale: () => ({ active: language === 'en' ? 'en-US' : 'zh-CN' }) } })
    const rewrite = plain(client.listContextPresets(t, 'rewrite'))
    const review = plain(client.listContextPresets(t, 'review'))
    assert.deepEqual(
      rewrite.map((item) => item.id),
      ['academic', 'syllabus', 'technical', 'product', 'opinion', 'prioritize'],
    )
    assert.deepEqual(
      review.map((item) => item.id),
      ['academic', 'syllabus', 'technical', 'product', 'opinion', 'prioritize', 'opinionOnly'],
    )
    for (const item of review) {
      assert.ok(item.label.length > 0)
      assert.ok(item.text.length > 0)
      assert.notEqual(item.label, `context.presets.${item.id}.label`)
      assert.notEqual(item.text, `context.presets.${item.id}.text`)
    }
  }
  const t = client.makeT({})
  const items = plain(client.listContextPresets(t, 'review'))
  const byId = Object.fromEntries(items.map((item) => [item.id, item]))
  assert.equal(byId.academic.label, '学术/论文')
  assert.equal(byId.opinionOnly.label, '只要意见')
  assert.equal(byId.opinionOnly.text, '只要审校意见，不要成稿。')
  assert.equal(byId.prioritize.label, '分主次减清单')
  assert.match(byId.prioritize.text, /分清主次/)
  assert.match(byId.prioritize.text, /折叠跨段重复/)
  assert.match(byId.prioritize.text, /不编造案例或数据/)
  assert.match(byId.academic.text, /克制/)
  assert.match(byId.academic.text, /合并割裂|等权排比/)
  assert.match(byId.academic.text, /不口语|不编造/)
  assert.match(byId.syllabus.text, /层面/)
  assert.match(byId.syllabus.text, /保留全部概念/)
  assert.match(byId.syllabus.text, /合并切片段落/)
  assert.match(byId.syllabus.text, /打破等权排比/)
  assert.match(byId.syllabus.text, /就地绑定/)
  assert.match(byId.technical.text, /代码/)
  assert.match(byId.technical.text, /失败/)
  assert.match(byId.product.text, /卖点/)
  assert.match(byId.product.text, /不补造数据/)
  assert.match(byId.opinion.text, /立场/)
  assert.match(byId.opinion.text, /网感/)
})

test('contextPresetState fills, appends, skips duplicates and respects the 500 character cap', () => {
  const preset = '保持克制、精确。'
  assert.deepEqual(plain(client.contextPresetState('', preset)), { action: 'fill', value: preset })
  assert.deepEqual(plain(client.contextPresetState('   ', preset)), { action: 'fill', value: preset })
  assert.deepEqual(plain(client.contextPresetState('面向内部评审', preset)), {
    action: 'append',
    value: `面向内部评审；${preset}`,
  })
  assert.deepEqual(plain(client.contextPresetState('面向内部评审。', preset)), {
    action: 'append',
    value: `面向内部评审。${preset}`,
  })
  assert.deepEqual(plain(client.contextPresetState('For engineers', preset, 'en')), {
    action: 'append',
    value: `For engineers; ${preset}`,
  })
  assert.deepEqual(plain(client.contextPresetState(`前面；${preset}`, preset)), {
    action: 'present',
    value: `前面；${preset}`,
  })
  const nearlyFull = '字'.repeat(495)
  assert.deepEqual(plain(client.contextPresetState(nearlyFull, preset)), {
    action: 'overflow',
    value: nearlyFull,
  })
  assert.deepEqual(plain(client.contextPresetState('', 'x'.repeat(501))), {
    action: 'overflow',
    value: '',
  })
  assert.deepEqual(plain(client.contextPresetState('保留', '')), { action: 'noop', value: '保留' })
  assert.deepEqual(plain(client.contextPresetState(null, preset)), { action: 'fill', value: preset })
})

test('context preset chips report active state from the current context text', () => {
  const t = client.makeT({})
  const first = client.listContextPresets(t, 'review')[0]
  const active = plain(client.contextPresetChips(t, 'review', `已有要求；${first.text}`)).find((item) => item.id === first.id)
  assert.equal(active.active, true)
  const inactive = plain(client.contextPresetChips(t, 'rewrite', '')).find((item) => item.id === first.id)
  assert.equal(inactive.active, false)
  assert.equal(client.contextPresetChips(t, 'rewrite', '').length, 6)
  assert.equal(client.contextPresetChips(t, 'review', '').length, 7)
})

test('structure clues normalize into a summary view-model and never render for empty findings', () => {
  const t = client.makeT({})
  const analysis = {
    total: 3,
    structureSignals: [
      { id: 'long-sentence-wall', title: '超长句壁垒', message: '最长句 120 字', count: 2 },
      { id: 'dense-enumeration', title: '并列清单密集', message: '顿号并列 3 处' },
      { id: 'no-title', message: '只有 id' },
      { id: '', title: '', message: '空标题应跳过' },
      null,
      'bad',
    ],
  }
  const items = plain(client.structureSignalItems(analysis))
  assert.deepEqual(items.map((item) => item.id), ['long-sentence-wall', 'dense-enumeration', 'no-title'])
  assert.equal(items[0].count, 2)
  assert.equal(items[1].count, null)
  assert.equal(items[2].title, 'no-title')

  const view = plain(client.structureSummaryView(t, analysis))
  assert.equal(view.heading, '篇章结构线索')
  assert.equal(view.note, '仅结构线索，非评分')
  assert.match(view.note, /非评分|不是.*分/)
  assert.match(view.ariaLabel, /仅结构线索|非评分/)
  assert.equal(view.items[0].countText, '出现 2 处')
  assert.equal(view.items[1].countText, '')
  assert.equal(client.structureSummaryView(t, { total: 0, structureSignals: [] }), null)
  assert.equal(client.structureSummaryView(t, null), null)
  assert.equal(client.structureSummaryView(t, { structureSignals: [null, { id: '' }] }), null)
  assert.equal(client.structureSignalItems(undefined).length, 0)

  const english = client.makeT({ locale: { getLocale: () => ({ active: 'en-US' }) } })
  const enView = plain(client.structureSummaryView(english, analysis))
  assert.match(enView.note, /not a score/i)
  assert.match(enView.items[0].countText, /2/)
})

test('client wiring places context chips in both views and the structure strip in both result branches', () => {
  assert.equal((source.match(/renderContextPresets\(\),/g) || []).length, 2)
  assert.equal((source.match(/renderStructureSummary\(\),/g) || []).length, 2)
  assert.match(source, /'\.dsh-pc-preset\{[^}]*overflow-wrap:anywhere/)
  assert.match(source, /'\.dsh-pc-presets\{[^}]*flex-wrap:wrap/)
  assert.match(source, /\.dsh-pc-preset:focus-visible/)
  assert.match(source, /data-testid': 'structure-signals'/)
  assert.match(source, /data-testid': 'context-presets'/)
  for (const key of ['context.presetsLabel', 'context.presetsAria', 'context.presetNotes.fill', 'structure.heading', 'structure.note', 'structure.summaryAria']) {
    assert.ok(source.includes(`'${key}'`), `client wiring should use ${key}`)
  }
})
