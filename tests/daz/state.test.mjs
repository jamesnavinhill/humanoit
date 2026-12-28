import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultDazState,normalizeDazState,resetDazPart} from '../../src/daz/state.js'
import {dazMorphInfo,DAZ_MORPH_RULES} from '../../src/daz/controls.js'

test('DAZ state defaults carry the character, no morphs and full native parity fields',()=>{
  const s=defaultDazState('kat')
  assert.equal(s.version,2);assert.equal(s.character,'kat');assert.deepEqual(s.morphs,{})
  assert.deepEqual(s.look.skin,{tone:0,warmth:0,saturation:1,gloss:1})
  assert.deepEqual(s.look.eye,{hue:0,pupil:1,wetness:0.5,lash:'#000000'})
  assert.equal(s.bodyBlend,1);assert.equal(s.face.shape.jawWidth,0);assert.equal(s.face.sculpt.jawScale,0)
  assert.deepEqual(s.face.transform,{yaw:0,pitch:0,roll:0,shiftX:0,shiftY:0})
  assert.equal(s.face.apply,true);assert.deepEqual(s.face.features,{teethWhiten:0,lipTint:0})
  assert.deepEqual(s.hair,{brows:true,lashes:true,color:'#2a160c'})
  assert.deepEqual(s.hands,{scale:1,pose:0,spread:0});assert.deepEqual(s.feet,{scale:1,pose:0,spread:0})
  assert.deepEqual(s.clothing,{on:true});assert.deepEqual(s.dynamics,{hairSway:0,clothSway:0})
  assert.deepEqual(s.motion,{clip:'',playing:false,speed:1,loop:true,time:0,customClips:[]})
  assert.deepEqual(s.meshSculpt,{points:[]});assert.deepEqual(s.voice,{on:true,volume:1,offset:0,loop:false})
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

test('DAZ normalization clamps native parity controls and custom clips',()=>{
  const s=normalizeDazState({character:'kat',bodyBlend:9,
    face:{gaze:{yaw:99,pitch:-99},transform:{yaw:99,pitch:-99,roll:99,shiftX:9,shiftY:-9},
      shape:{jawWidth:9,faceWidth:-9},sculpt:{jawScale:0.5,cheekLift:-9},blend:2,apply:false,features:{teethWhiten:2,lipTint:-1}},
    look:{skin:{},eye:{hue:999,pupil:9,wetness:-2,lash:'#ABCDEF'}},
    hair:{brows:false,lashes:false,color:'#123456'},
    hands:{scale:9,pose:-1,spread:9},feet:{scale:0.1,pose:2,spread:-9},
    clothing:{on:false},dynamics:{hairSway:2,clothSway:-1},
    motion:{clip:'Wave',playing:true,speed:9,loop:false,time:-5,customClips:[{name:'Custom 1',template:'wave',duration:99,amplitude:9,loop:false},{name:'bad name!',template:'wave'},{name:'Custom 2',template:'nope'}]},
    meshSculpt:{points:[[5,0.01,0,0],[5,0.02,0,0],[6,0.2,0,0]]},voice:{on:false,volume:9,offset:-2,loop:true},
  },'kat')
  assert.equal(s.bodyBlend,1);assert.deepEqual(s.face.gaze,{yaw:35,pitch:-30})
  assert.equal(s.face.transform.yaw,60);assert.equal(s.face.transform.pitch,-35);assert.equal(s.face.transform.shiftX,0.08)
  assert.equal(s.face.shape.jawWidth,1);assert.equal(s.face.shape.faceWidth,-1);assert.equal(s.face.sculpt.cheekLift,-1)
  assert.equal(s.face.blend,1);assert.equal(s.face.apply,false);assert.deepEqual(s.face.features,{teethWhiten:1,lipTint:0})
  assert.deepEqual(s.look.eye,{hue:180,pupil:2,wetness:0,lash:'#abcdef'})
  assert.deepEqual(s.hair,{brows:false,lashes:false,color:'#123456'})
  assert.deepEqual(s.hands,{scale:1.5,pose:0,spread:1});assert.deepEqual(s.feet,{scale:0.5,pose:1,spread:-0.5})
  assert.deepEqual(s.dynamics,{hairSway:1,clothSway:0})
  assert.equal(s.motion.clip,'wave');assert.equal(s.motion.playing,true);assert.equal(s.motion.speed,1.5);assert.equal(s.motion.loop,false);assert.equal(s.motion.time,0)
  assert.equal(s.motion.customClips.length,1);assert.equal(s.motion.customClips[0].duration,12);assert.equal(s.motion.customClips[0].amplitude,1)
  assert.equal(s.meshSculpt.points.length,2);assert.deepEqual(s.voice,{on:false,volume:1,offset:0,loop:true})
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
