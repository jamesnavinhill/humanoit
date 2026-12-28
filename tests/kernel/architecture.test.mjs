import assert from 'node:assert/strict'
import {readdir, readFile} from 'node:fs/promises'
import {dirname, join, relative, resolve, sep} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const kernelDir = join(repo, 'src', 'kernel')

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await walk(path))
    else if (entry.name.endsWith('.js')) out.push(path)
  }
  return out.sort()
}

const files = await walk(kernelDir)
const sources = new Map()
for (const file of files) sources.set(file, await readFile(file, 'utf8'))

const importSpecifiers = source => {
  const found = []
  for (const match of source.matchAll(/(?:^|[^\w$])(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)) found.push(match[1])
  for (const match of source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) found.push(match[1])
  return found
}

test('kernel modules import only zod and files inside src/kernel', () => {
  assert.ok(files.length >= 20, 'kernel has its modules')
  const problems = []
  for (const [file, source] of sources) {
    for (const specifier of importSpecifiers(source)) {
      if (specifier === 'zod') continue
      if (specifier.startsWith('.')) {
        const target = resolve(dirname(file), specifier)
        const rel = relative(kernelDir, target)
        if (rel.startsWith('..') || rel.includes('..' + sep)) problems.push(relative(repo, file) + ' escapes kernel: ' + specifier)
        continue
      }
      problems.push(relative(repo, file) + ' imports non-kernel module: ' + specifier)
    }
  }
  assert.deepEqual(problems, [])
})

test('kernel source stays free of React, three.js, DOM APIs and node: modules', () => {
  const problems = []
  const forbidden = [
    [/\bfrom\s+['"]react(?:-dom)?['"]/, 'react import'],
    [/\bfrom\s+['"]three(\/[^'"]*)?['"]/, 'three import'],
    [/\bfrom\s+['"]node:[^'"]+['"]/, 'node: import'],
    [/\brequire\(\s*['"](?:react|three|node:)/, 'require of host module'],
    [/\b(?:querySelector|createElement|getElementById|localStorage|sessionStorage|indexedDB|requestAnimationFrame)\b/, 'DOM API'],
    [/\bnew\s+(?:Worker|Image|AudioContext)\b/, 'browser runtime API'],
  ]
  for (const [file, source] of sources) {
    for (const [pattern, label] of forbidden) {
      if (pattern.test(source)) problems.push(relative(repo, file) + ': ' + label)
    }
  }
  assert.deepEqual(problems, [])
})

test('kernel source contains no legacy engine id literals or engine switches', () => {
  const problems = []
  const strictEngineLiteral = /(['"])(epic|momentum|genesis|daz)\1/g
  const glbEngineSwitch = /(?:s\.)?engine\s*(?:===?|:)\s*['"]glb['"]|['"]glb['"]\s*===?\s*(?:s\.)?engine/g
  const engineMember = /\.engine\b/g
  for (const [file, source] of sources) {
    for (const pattern of [strictEngineLiteral, glbEngineSwitch, engineMember]) {
      if (pattern.test(source)) {
        pattern.lastIndex = 0
        problems.push(relative(repo, file) + ': ' + pattern)
      }
    }
  }
  assert.deepEqual(problems, [])
})

test('automation kernel bridge has no legacy engine literals', async () => {
  const bridge = ['src/automation/kernel.js', 'src/automation/kernel-protocol.js']
  for (const rel of bridge) {
    const text = await readFile(join(repo, rel), 'utf8')
    assert.ok(!/(['"])(epic|momentum|genesis|daz)\1/.test(text), rel + ' has legacy engine literals')
    assert.ok(!importSpecifiers(text).includes('three'), rel + ' must not import three')
  }
})
