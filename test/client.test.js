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
    "    return {\n      __test: { NESTED, makeT, slotLabel, fill, activeLanguage, planFillAction },\n      inject: ['slots'],",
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
  assert.equal(client.slotLabel(english), 'Plain speech check')
  assert.equal(client.slotLabel({ getLocale: () => ({ active: 'fr-FR' }) }), '人话体检')
})

test('slotLabel falls back to navigator language or Chinese when locale calls throw', () => {
  const broken = {
    bind() { throw new Error('no translation') },
    getLocale() { throw new Error('no locale') },
  }
  assert.equal(client.slotLabel(broken), '人话体检')
  const englishClient = loadClient({ navigatorLanguage: 'en-GB' })
  assert.equal(englishClient.slotLabel(undefined), 'Plain speech check')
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
