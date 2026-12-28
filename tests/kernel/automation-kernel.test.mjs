import assert from 'node:assert/strict'
import test from 'node:test'
import {commands, permission} from '../../src/automation/protocol.js'
import {toolCatalog} from '../../src/automation/tool-catalog.js'
import {runEditorCommand} from '../../src/automation/editor.js'
import {legacyGlbState, legacyEpicState} from './fixtures.mjs'

const KERNEL_COMMANDS = [
  'humanoit_character_inspect', 'humanoit_character_providers', 'humanoit_character_capabilities',
  'humanoit_character_morphs', 'humanoit_character_rig_humanoid', 'humanoit_character_alive',
]

test('kernel commands are exposed through the automation protocol and MCP tool catalog', () => {
  for (const name of KERNEL_COMMANDS) {
    assert.ok(Object.hasOwn(commands, name), 'command registered: ' + name)
    assert.equal(commands[name].readOnly, true)
    assert.equal(commands[name].handler, 'kernel')
    assert.equal(permission(name, {}), 'inspect')
  }
  const catalog = toolCatalog()
  for (const name of KERNEL_COMMANDS) {
    const tool = catalog.find(item => item.name === name)
    assert.ok(tool, 'tool catalog includes ' + name)
    assert.equal(tool.annotations.readOnlyHint, true)
    assert.equal(tool.annotations.destructiveHint, false)
    assert.equal(tool.inputSchema.type, 'object')
    assert.equal(tool.outputSchema.type, 'object')
  }
  assert.equal(permission('humanoit_save_project', {}), 'files')
  assert.equal(permission('humanoit_set_hair_color', {}), 'control')
})

test('runEditorCommand routes kernel commands through the operation registry', async t => {
  const original = globalThis.document
  globalThis.document = {querySelector: () => null}
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document })
  const ctx = {s: legacyGlbState(), tab: 'Body'}
  const inspect = await runEditorCommand(ctx, 'inspect', 'humanoit_character_inspect', {})
  assert.equal(inspect.schema, 'human.character/1')
  assert.equal(inspect.name, 'Liminara 01')
  assert.equal(inspect.providers.body, 'gltf')
  assert.equal(inspect.counts.morphs, 2)
  assert.match(inspect.hash, /^[0-9a-f]{64}$/)
  const providers = await runEditorCommand(ctx, 'inspect', 'humanoit_character_providers', {kind: 'look'})
  assert.equal(providers.total, 1)
  assert.equal(providers.providers[0].id, 'humanoit-studio')
  const all = await runEditorCommand(ctx, 'inspect', 'humanoit_character_providers', {capability: 'import.vrm'})
  assert.deepEqual(all.providers.map(provider => provider.id), ['vrm'])
  const capabilities = await runEditorCommand(ctx, 'inspect', 'humanoit_character_capabilities', {})
  assert.ok(capabilities.capabilities.includes('body.morphs'))
  assert.ok(capabilities.available['look.studio'].includes('humanoit-studio'))
  assert.throws(() => runEditorCommand(ctx, 'inspect', 'humanoit_character_providers', {kind: 'nope'}), /Invalid editor arguments/)
  assert.throws(() => runEditorCommand(ctx, 'inspect', 'humanoit_character_inspect', {extra: 1}), /Invalid editor arguments/)
  // A restricted legacy engine still projects: access is preserved and never upgraded.
  ctx.s = legacyEpicState()
  const epic = await runEditorCommand(ctx, 'inspect', 'humanoit_character_inspect', {})
  assert.equal(epic.access, 'local-only')
  assert.equal(epic.providers.identity, 'metahuman-local')
  assert.equal(epic.counts.garments, 1)
  // The commands stay read-only: inspect access is enough, never control.
  assert.equal((await runEditorCommand(ctx, 'inspect', 'humanoit_character_providers', {})).total, 21)
  const morphs = await runEditorCommand(ctx, 'inspect', 'humanoit_character_morphs', {variant: 'gnm-head'})
  assert.equal(morphs.variant, 'gnm-head')
  assert.equal(typeof morphs.count, 'number')
  const alive = await runEditorCommand(ctx, 'inspect', 'humanoit_character_alive', {time: 1.25})
  assert.equal(alive.time, 1.25)
  assert.ok(alive.breath >= -1.01 && alive.breath <= 1.01)
})

