import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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
