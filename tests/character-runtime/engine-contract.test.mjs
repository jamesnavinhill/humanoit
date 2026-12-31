import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHARACTER_ENGINE_OPERATIONS, CHARACTER_ENGINE_SUPPORT,
  createCharacterEngineRegistry, characterEngine, characterEngineCopy, characterEngineSupport,
  characterEngineRequirements, describeCharacterEngines, characterEngineIds,
} from '../../src/character/engine-contract.js';
import {engines} from '../../src/app/studio-presets.js';
import {MHR_FACE_EXPRESSIONS, aliveMhrTarget} from '../../src/kernel/standards/alive-mhr.js';

test('every editor engine is registered through the common CharacterEngine contract', () => {
  assert.deepEqual(characterEngineIds(), ['epic', 'momentum', 'genesis', 'daz', 'glb']);
  assert.deepEqual(Object.keys(engines), characterEngineIds());
  for (const id of characterEngineIds()) {
    const engine = characterEngine(id);
    assert.ok(engine.label && engine.copy, id);
    for (const operation of CHARACTER_ENGINE_OPERATIONS) {
      const answer = characterEngineSupport(id, operation);
      assert.ok(CHARACTER_ENGINE_SUPPORT.includes(answer.support), id + ' / ' + operation);
      assert.equal(typeof answer, 'object');
    }
    // copy used by the Change body engine dialog comes from the registry
    const [copy, icon] = characterEngineCopy(id);
    assert.equal(copy, engine.copy);
    assert.ok(icon);
  }
  const described = describeCharacterEngines();
  assert.equal(described.length, 5);
  assert.equal(described.find((e) => e.id === 'momentum').bySupport.available.length > 0, true);
});

test('Momentum advertises the native MHR stack wired in Phase 2 and marks unresolved studio maps', () => {
  const momentum = characterEngine('momentum');
  for (const operation of ['body.parametric', 'body.pose', 'body.correctives', 'face.expressions', 'rig.canon', 'rig.handcraft', 'alive.mhr']) {
    assert.equal(momentum.operations[operation].support, 'available', operation);
  }
  const skin = momentum.operations['studio.skin'];
  assert.equal(skin.support, 'requires-package');
  assert.match(skin.reason, /momentum\.skin/);
  const requirements = characterEngineRequirements('momentum', 'studio.skin');
  assert.deepEqual(requirements.map((r) => r.package), ['Addons/studio/momentum.skin', 'Addons/studio/momentum.ao']);
  assert.ok(requirements.every((r) => r.optional === true));
  assert.equal(momentum.operations.wardrobe.support, 'unsupported');
  assert.equal(momentum.operations.hair.support, 'unsupported');
  assert.deepEqual(characterEngineRequirements('momentum', 'body.parametric').map((r) => r.package), ['Addons/body/momentum.fmr']);
  // MetaHuman keeps its own rig: Canon v2 is MHR-only
  assert.equal(characterEngineSupport('epic', 'rig.canon').support, 'unsupported');
  assert.equal(characterEngineSupport('epic', 'wardrobe').support, 'available');
  // 72 native MHR blendshapes back the Momentum face.expressions claim
  assert.equal(MHR_FACE_EXPRESSIONS.length, 72);
  assert.equal(typeof aliveMhrTarget, 'function');
});

test('registry answers unknown engines and operations as incompatible instead of throwing', () => {
  assert.equal(characterEngine('nope'), null);
  assert.equal(characterEngineSupport('nope', 'body.pose').support, 'incompatible');
  assert.equal(characterEngineSupport('momentum', 'nope.op').support, 'incompatible');
  assert.deepEqual(characterEngineCopy('nope'), ['', 'PersonStanding']);
  assert.deepEqual(characterEngineRequirements('nope', 'body.pose'), []);
  const registry = createCharacterEngineRegistry([]);
  assert.throws(() => registry.register({id: 'x'}), /label/);
  assert.throws(() => registry.register({id: 'x', label: 'X', operations: {nope: {support: 'available'}}}), /Unknown character engine operation/);
  registry.register({id: 'x', label: 'X', operations: {'body.pose': {support: 'available'}}});
  assert.throws(() => registry.register({id: 'x', label: 'X again'}), /already registered/);
  assert.equal(registry.support('x', 'body.pose').support, 'available');
  assert.equal(registry.support('x', 'wardrobe').support, 'unsupported');
  assert.equal(registry.support('x', 'wardrobe').reason, 'Not described for this engine yet.');
});
