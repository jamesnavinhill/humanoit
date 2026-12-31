import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createCanonMhrRig} from '../../src/rig/canon-mhr.js';
import {CANON_MHR_ADAPTERS} from '../../src/rig/canon-mhr-adapters.js';

const SAMPLE = new URL('../../public/body/mhr/handcraft_sample.json', import.meta.url);

test('Canon Lab Handcraft sample resolves onto native MHR hands with the locked thumb map', () => {
  const sample = JSON.parse(readFileSync(SAMPLE, 'utf8'));
  assert.equal(sample.schema, 'canon-handcraft-mhr-sample/1');
  assert.equal(sample.take, 'Line');
  assert.equal(sample.fps, 60);
  assert.ok(sample.frames > 60);
  assert.ok(sample.duration > 1);
  const rig = createCanonMhrRig();
  const handcraft = CANON_MHR_ADAPTERS.handcraft;
  for (const side of ['l', 'r']) {
    const hand = sample.hands[side];
    assert.equal(hand.tracks.length, 16, side + ' tracks: 15 fingers + wrist');
    const natives = hand.tracks.map((t) => t.native);
    assert.equal(new Set(natives).size, 16);
    for (const track of hand.tracks) {
      assert.equal(track.times.length, sample.frames);
      assert.equal(track.values.length, track.times.length * 4);
      for (const v of track.values) assert.ok(Number.isFinite(v));
      // every track targets a real native MHR bone
      const hit = rig.controls.resolve(track.native);
      assert.ok(hit?.bone, 'track ' + track.native);
      assert.ok(Object.values(handcraft.externalToNative).includes(track.native), track.native + ' is in the handcraft adapter map');
    }
    // locked thumb map: thumb1..3 driven, thumb0 at rest; pinky0 at rest
    assert.ok(natives.includes(side + '_thumb1') && natives.includes(side + '_thumb2') && natives.includes(side + '_thumb3'));
    assert.ok(!natives.includes(side + '_thumb0'));
    assert.ok(!natives.includes(side + '_pinky0'));
    assert.ok(natives.includes(side + '_wrist'));
  }
});
