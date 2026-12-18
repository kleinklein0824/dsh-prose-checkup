#!/usr/bin/env node
/**
 * Assert that the npm tarball contains the public plugin files and none of the
 * workspace-only material (tests, evaluation fixtures, CI, local voice data).
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const PUBLIC_REFERENCES = [
  'references/prose-principles.md',
  'references/voice-profile.md',
  'references/examples.md',
]

const REQUIRED_FILES = [
  'index.js',
  'client.js',
  'lib/core.js',
  'SKILL.md',
  'cordis.patch.yml',
  'icon.svg',
  'README.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'LICENSE',
  'locale/zh.json',
  'locale/en.json',
  'docs/architecture.md',
  'docs/screenshots/02-result.png',
  ...PUBLIC_REFERENCES,
]

const WORKSPACE_ONLY = [
  /^\.github\//u,
  /^\.tmp-tests\//u,
  /^eval\//u,
  /^scripts\//u,
  /^test\//u,
  /^references\/voice-profile\.local\.md$/u,
  /\.local\.md$/u,
]

function normalizePath(value) {
  return String(value).replaceAll('\\', '/').replace(/^\.\//u, '')
}

function isAllowed(pathName) {
  if ([
    'index.js',
    'client.js',
    'SKILL.md',
    'cordis.patch.yml',
    'icon.svg',
    'package.json',
    'README.md',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'LICENSE',
    'locale/zh.json',
    'locale/en.json',
  ].includes(pathName)) return true
  if (PUBLIC_REFERENCES.includes(pathName)) return true
  return pathName.startsWith('lib/')
    || pathName.startsWith('docs/')
}

/** npm may print one metadata object, a one-item array, or an object keyed by package name. */
export function normalizePack(payload) {
  const candidates = Array.isArray(payload) ? payload : [payload, ...Object.values(payload ?? {})]
  const candidate = candidates.find((item) => item && Array.isArray(item.files))
  if (!candidate || !Array.isArray(candidate.files)) {
    throw new Error(`npm pack --json did not return a package with a files array: ${JSON.stringify(payload ?? null).slice(0, 2000)}`)
  }
  return candidate
}

export function validatePack(payload, manifest) {
  const info = normalizePack(payload)
  const currentManifest = manifest || JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const files = info.files.map((entry) => normalizePath(entry.path)).sort()
  const errors = []
  if (info.name !== currentManifest.name) errors.push(`package name ${info.name} != ${currentManifest.name}`)
  if (info.version !== currentManifest.version) errors.push(`package version ${info.version} != ${currentManifest.version}`)
  if (info.filename && info.filename !== `${currentManifest.name}-${currentManifest.version}.tgz`) {
    errors.push(`tarball filename ${info.filename} has an unexpected name or version`)
  }

  for (const file of files) {
    if (WORKSPACE_ONLY.some((pattern) => pattern.test(file))) {
      errors.push(`workspace-only file was packaged: ${file}`)
    } else if (!isAllowed(file)) {
      errors.push(`file is not in the public package allow-list: ${file}`)
    }
  }
  for (const file of REQUIRED_FILES) {
    if (!files.includes(file)) errors.push(`required public file is missing: ${file}`)
  }
  if (!files.some((file) => file.startsWith('docs/screenshots/') && file.endsWith('.png'))) {
    errors.push('the public screenshot set is missing')
  }

  return { ok: errors.length === 0, errors, files, count: files.length }
}

export function runNpmPackDryRun() {
  const args = ['pack', '--dry-run', '--json']
  const npmCli = process.env.npm_execpath
  const useNodeCli = npmCli && /\.(?:c?js|mjs)$/iu.test(npmCli)
  const result = useNodeCli
    ? spawnSync(process.execPath, [npmCli, ...args], { cwd: root, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 })
    : spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        shell: process.platform === 'win32',
      })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`npm pack --dry-run --json exited ${result.status}: ${result.stderr || result.stdout}`)
  }
  try {
    return JSON.parse(result.stdout)
  } catch (error) {
    throw new Error(`npm pack --dry-run --json did not print JSON: ${error.message}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`)
  }
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const report = validatePack(runNpmPackDryRun(), manifest)
  if (!report.ok) {
    for (const error of report.errors) console.error(`FAIL ${error}`)
    process.exitCode = 1
    return
  }
  console.log(`PASS ${manifest.name}@${manifest.version}: ${report.count} packed files; no private, test, eval, script, or CI files.`)
}

const invoked = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : ''
const isMain = invoked === import.meta.url || invoked.toLowerCase() === import.meta.url.toLowerCase()
if (isMain) main()
