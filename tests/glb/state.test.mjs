import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultGlbState,normalizeGlbState,resetGlbPart} from '../../src/glb/state.js'

test('Local GLB state defaults carry the character, no morphs and neutral skin',()=>{
  assert.deepEqual(defaultGlbState('base_female_1k'),{
    version:1,character:'base_female_1k',morphs:{},motion:{clip:'',playing:false},
    look:{skin:{tone:0,warmth:0,saturation:1,gloss:1}},
  })
  assert.equal(defaultGlbState(null).character,null)
  assert.equal(defaultGlbState('BAD ID!').character,null)
})

test('Local GLB state normalization validates morph names, values, motion and skin',()=>{
  const s=normalizeGlbState({
    character:'base_female_1k_gnm',
    morphs:{
      GNM_Identity_head_007:1.5,
      GNM_jaw_drop:-9,
      'bad name':0.5,
      '<script>':1,
      GNM_tongue_out:0.0001,
      GNM_Identity_teeth_003:0.6666,
    },
    motion:{clip:'Sexy Poses',playing:true},
    look:{skin:{tone:9,warmth:-9,saturation:9,gloss:0.1}},
  },'base_female_1k_gnm')
  assert.equal(s.character,'base_female_1k_gnm')
  assert.deepEqual(s.morphs,{GNM_Identity_head_007:1.5,GNM_jaw_drop:-3,GNM_Identity_teeth_003:0.667})
  assert.deepEqual(s.motion,{clip:'Sexy Poses',playing:true})
  assert.deepEqual(s.look.skin,{tone:0.5,warmth:-0.2,saturation:1.5,gloss:0.5})
  assert.equal(normalizeGlbState({motion:{clip:'bad\nclip',playing:true}}).motion.clip,'')
})

test('Local GLB normalization forces the preset character when given',()=>{
  const s=normalizeGlbState({character:'base_female_1k',morphs:{GNM_Identity_head_001:0.4}},'base_female_1k_gnm')
  assert.equal(s.character,'base_female_1k_gnm')
  assert.equal(s.morphs.GNM_Identity_head_001,0.4)
  assert.equal(normalizeGlbState(null,'Not A Valid Id').character,null)
})

test('Resetting Face, Pose or Style restores only its own slice',()=>{
  const base={glb:defaultGlbState('base_female_1k_gnm')}
  const current={glb:normalizeGlbState({
    character:'base_female_1k_gnm',
    morphs:{GNM_Identity_head_001:0.4,GNM_jaw_drop:0.5},
    motion:{clip:'Sexy Poses',playing:true},
    look:{skin:{tone:0.2,warmth:0.1,saturation:1.1,gloss:1.2}},
  },'base_female_1k_gnm')}
  const face=resetGlbPart(current,base,'Face')
  assert.deepEqual(face.glb.morphs,{})
  assert.equal(face.glb.motion.playing,true)
  assert.equal(face.glb.look.skin.tone,0.2)
  const pose=resetGlbPart(current,base,'Pose')
  assert.deepEqual(pose.glb.morphs,current.glb.morphs)
  assert.equal(pose.glb.motion.playing,false)
  const style=resetGlbPart(current,base,'Style')
  assert.deepEqual(style.glb.morphs,current.glb.morphs)
  assert.deepEqual(style.glb.look.skin,base.glb.look.skin)
  assert.equal(current.glb.morphs.GNM_Identity_head_001,0.4)
})
