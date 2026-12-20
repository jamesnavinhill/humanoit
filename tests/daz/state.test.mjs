import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultDazState,normalizeDazState,resetDazPart} from '../../src/daz/state.js'
import {dazMorphInfo,DAZ_MORPH_RULES} from '../../src/daz/controls.js'

test('DAZ state defaults carry the character, no morphs and neutral skin',()=>{
  assert.deepEqual(defaultDazState('kat'),{
    version:1,character:'kat',morphs:{},
    look:{skin:{tone:0,warmth:0,saturation:1,gloss:1}},
  })
  assert.equal(defaultDazState(null).character,null)
  assert.equal(defaultDazState('BAD ID!').character,null)
})

test('DAZ state normalization keeps exported morph names within 0..1',()=>{
  const s=normalizeDazState({
    character:'matt',
    morphs:{
      body_bs_ProportionHeight:0.25,
      facs_bs_EyeBlinkLeft:2,
      'bad name':0.5,
      '<script>':1,
      facs_bs_MouthSmileLeft:0.0001,
      body_bs_ProportionLarger:0.6666,
    },
    look:{skin:{tone:9,warmth:-9,saturation:9,gloss:0.1}},
  },'matt')
  assert.equal(s.character,'matt')
  assert.deepEqual(s.morphs,{body_bs_ProportionHeight:0.25,facs_bs_EyeBlinkLeft:1,body_bs_ProportionLarger:0.667})
  assert.deepEqual(s.look.skin,{tone:0.5,warmth:-0.2,saturation:1.5,gloss:0.5})
})

test('DAZ normalization forces the preset character when given',()=>{
  const s=normalizeDazState({character:'kat',morphs:{body_bs_ProportionHeight:0.4}},'matt')
  assert.equal(s.character,'matt')
  assert.equal(s.morphs.body_bs_ProportionHeight,0.4)
  assert.equal(normalizeDazState(null,'Not A Valid Id').character,null)
})

test('Resetting Body or Face clears only its own morph group',()=>{
  const base={daz:defaultDazState('kat')}
  const current={daz:normalizeDazState({
    character:'kat',
    morphs:{body_bs_ProportionHeight:0.4,body_bs_ProportionLarger:0.3,facs_bs_EyeBlinkLeft:0.5,facs_bs_MouthSmileLeft:0.7},
    look:{skin:{tone:0.2,warmth:0.1,saturation:1.1,gloss:1.2}},
  },'kat')}
  const body=resetDazPart(current,base,'Body')
  assert.deepEqual(Object.keys(body.daz.morphs).sort(),['facs_bs_EyeBlinkLeft','facs_bs_MouthSmileLeft'])
  assert.equal(body.daz.look.skin.tone,0.2)
  const face=resetDazPart(current,base,'Face')
  assert.deepEqual(Object.keys(face.daz.morphs).sort(),['body_bs_ProportionHeight','body_bs_ProportionLarger'])
  const style=resetDazPart(current,base,'Style')
  assert.deepEqual(style.daz.morphs,current.daz.morphs)
  assert.deepEqual(style.daz.look.skin,base.daz.look.skin)
  assert.equal(current.daz.morphs.body_bs_ProportionHeight,0.4)
})

test('DAZ morph catalog groups and labels exported Daz parameters',()=>{
  assert.deepEqual(dazMorphInfo('body_bs_ProportionHeight'),{key:'body_bs_ProportionHeight',group:'Proportion',label:'Height'})
  assert.deepEqual(dazMorphInfo('body_bs_ProportionSmallerBO'),{key:'body_bs_ProportionSmallerBO',group:'Proportion',label:'Smaller bust'})
  assert.deepEqual(dazMorphInfo('BaseFeminine_body_bs_Body'),{key:'BaseFeminine_body_bs_Body',group:'Body shape',label:'Feminine'})
  assert.deepEqual(dazMorphInfo('facs_bs_EyeBlinkLeft'),{key:'facs_bs_EyeBlinkLeft',group:'Expression',label:'Eye blink L'})
  assert.equal(dazMorphInfo('facs_bs_MouthSmileLeft').label,'Mouth smile L')
  assert.equal(dazMorphInfo('facs_bs_JawOpenWide').group,'Expression')
  assert.ok(DAZ_MORPH_RULES.includes('body_bs_Proportion'))
  assert.ok(DAZ_MORPH_RULES.includes('facs_bs_MouthSmileLeft'))
  assert.ok(DAZ_MORPH_RULES.length>=25)
})
