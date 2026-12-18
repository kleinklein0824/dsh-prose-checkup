import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { VERSION } from '../lib/core.js'
import { normalizePack, runNpmPackDryRun, validatePack } from '../scripts/verify-pack.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('the package manifest points at real DSH bundle and client files', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.name, 'dsh-prose-checkup')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.main, 'index.js')
  assert.equal(manifest.exports['./client'], './client.js')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.ok(Array.isArray(manifest.dsh.client.inject))
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'))

  for (const file of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'SKILL.md', 'LICENSE']) {
    assert.equal(fs.existsSync(path.join(root, file)), true, `${file} should exist`)
  }
  for (const directory of ['lib', 'locale', 'references']) {
    assert.equal(fs.statSync(path.join(root, directory)).isDirectory(), true, `${directory}/ should exist`)
  }
})

test('locale dictionaries are valid JSON with matching keys', () => {
  const zh = JSON.parse(fs.readFileSync(path.join(root, 'locale', 'zh.json'), 'utf8'))
  const en = JSON.parse(fs.readFileSync(path.join(root, 'locale', 'en.json'), 'utf8'))
  const flatten = (object, prefix = '', out = []) => {
    for (const [key, value] of Object.entries(object)) {
      const pathName = prefix ? `${prefix}.${key}` : key
      if (value && typeof value === 'object') flatten(value, pathName, out)
      else out.push(pathName)
    }
    return out
  }
  assert.deepEqual(flatten(zh).sort(), flatten(en).sort())
  assert.equal(typeof zh.editor.required, 'string')
  assert.ok(zh.editor.required.length > 0)
})

test('version, changelog, install examples and test badges do not drift', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  const validation = fs.readFileSync(path.join(root, 'VALIDATION.md'), 'utf8')
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
  const testFiles = fs.readdirSync(path.join(root, 'test')).filter((name) => name.endsWith('.test.js'))
  const testCount = testFiles.reduce((total, name) => {
    const source = fs.readFileSync(path.join(root, 'test', name), 'utf8')
    return total + (source.match(/^test\(/gmu) || []).length
  }, 0)

  assert.equal(VERSION, manifest.version)
  assert.match(changelog, new RegExp(`^## \\[${manifest.version.replaceAll('.', '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}`, 'mu'))
  assert.ok(changelog.includes('## [Unreleased]'), 'an empty Unreleased section should remain at the top')
  assert.ok(changelog.indexOf('## [Unreleased]') < changelog.indexOf(`## [${manifest.version}]`))
  assert.ok(readme.includes(`tests-${testCount}_passing`), `README badge should say ${testCount}`)
  assert.ok(readme.includes(`目前 ${testCount} 项通过`), `README prose should say ${testCount}`)
  assert.ok(readme.includes(`dsh-prose-checkup-${manifest.version}.tgz`), 'README tarball example should use the current version')
  assert.ok(readme.includes(`v${manifest.version}`), 'README release examples should use the current version')
  assert.ok(validation.includes(manifest.version), 'VALIDATION should record the current version')
  assert.match(validation, new RegExp(`${testCount}\\s*(?:\\/\\s*${testCount}|项)\\s*通过`), `VALIDATION should report ${testCount} passing tests`)
})

test('package files keep a strict allow-list and never include local or verification-only material', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.deepEqual(manifest.files, [
    'index.js',
    'client.js',
    'lib/',
    'SKILL.md',
    'references/prose-principles.md',
    'references/voice-profile.md',
    'references/examples.md',
    'locale/',
    'docs/',
    'cordis.patch.yml',
    'icon.svg',
    'README.md',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'LICENSE',
  ])
  for (const privatePath of [
    '.github/',
    '.tmp-tests/',
    'eval/',
    'scripts/',
    'test/',
    'references/voice-profile.local.md',
    'references/examples.local.md',
  ]) {
    assert.equal(manifest.files.includes(privatePath), false, `${privatePath} must stay out of the tarball`)
  }
})

test('npm pack dry-run contains only public files and the validator rejects a leaked file', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const payload = runNpmPackDryRun()
  const report = validatePack(payload, manifest)
  assert.deepEqual(report.errors, [])
  assert.equal(report.ok, true)
  assert.ok(report.files.includes('client.js'))
  assert.ok(report.files.includes('eval/') === false)
  assert.ok(report.files.some((file) => file.startsWith('docs/screenshots/') && file.endsWith('.png')))

  const leaked = structuredClone(normalizePack(payload))
  leaked.files.push({ path: 'test/eval.test.js', size: 1, mode: 0o644 })
  const rejected = validatePack(leaked, manifest)
  assert.equal(rejected.ok, false)
  assert.ok(rejected.errors.some((message) => message.includes('test/eval.test.js')))
})
