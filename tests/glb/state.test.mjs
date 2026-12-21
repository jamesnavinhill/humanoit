import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultGlbState,normalizeGlbState,resetGlbPart} from '../../src/glb/state.js'
import {
  GLB_BODY_DIALS,GLB_BODY_VOLUME,GLB_BODY_SCULPT,GLB_FACE_SHAPE,GLB_FACE_SCULPT,GLB_FACE_TRANSFORM,
} from '../../src/glb/controls.js'

const zeros=list=>Object.fromEntries(list.map(item=>[item.id,0]))

test('Local GLB v3 state defaults carry body, face, hair, clothing, motion and grades',()=>{
  const d=defaultGlbState('base_female_1k')
  assert.equal(d.version,3)
  assert.equal(d.character,'base_female_1k')
  assert.deepEqual(d.morphs,{})
  assert.deepEqual(d.body,{dials:zeros(GLB_BODY_DIALS),volume:zeros(GLB_BODY_VOLUME),sculpt:zeros(GLB_BODY_SCULPT),blend:1,apply:true})
  assert.deepEqual(d.face.gaze,{yaw:0,pitch:0})
  assert.equal(d.face.expressionChip,'Neutral')
  assert.deepEqual(d.face.shape,zeros(GLB_FACE_SHAPE))
  assert.deepEqual(d.face.sculpt,zeros(GLB_FACE_SCULPT))
  assert.deepEqual(d.face.transform,zeros(GLB_FACE_TRANSFORM))
  assert.deepEqual(d.face.features,{teethWhiten:0,lipTint:0,lipColor:'#b64f5b'})
  assert.equal(d.face.blend,1)
  assert.equal(d.face.apply,true)
  assert.deepEqual(d.hair,{on:true,parts:{},lashes:true,brows:true,color:'#ffffff',browColor:'#000000',gloss:1})
  assert.deepEqual(d.clothing,{on:true,garments:{},colors:{}})
  assert.deepEqual(d.motion,{clip:'',playing:false,speed:1,loop:true,time:0,customClips:[]})
  assert.deepEqual(d.shape,{hands:1,feet:1})
  assert.deepEqual(d.pose,{fingers:0,toes:0})
  assert.deepEqual(d.dynamics,{hairSway:0,clothSway:0})
  assert.deepEqual(d.look,{
    skin:{tone:0,warmth:0,saturation:1,gloss:1},
    eye:{hue:0,pupil:1,wetness:0.5,lash:'Black'},
    dye:{color:'#ffffff',strength:0,target:'all',roughness:1},
  })
  assert.equal(defaultGlbState(null).character,null)
  assert.equal(defaultGlbState('BAD ID!').character,null)
})

test('Local GLB normalization validates morphs, body, face, hair, clothing, motion, limb and grade fields',()=>{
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
    body:{
      dials:{height:9,legs:-9,shoulders:0.234,torso:-0.5},
      volume:{bust:9,glutes:-4,thighs:0.333},
      sculpt:{posture:-9,taper:0.456},
      blend:9,apply:false,
    },
    face:{
      gaze:{yaw:99,pitch:-99},expressionChip:'Smile',
      shape:{jawWidth:9,chinLength:-0.444,cheekVolume:0.2},
      sculpt:{jawScale:9,cheekLift:-0.555},
      transform:{yaw:99,pitch:-99,roll:0.6,shiftX:9,shiftY:-9},
      features:{teethWhiten:9,lipTint:-4,lipColor:'#AABBCC'},
      blend:-2,apply:false,
    },
    hair:{on:false,parts:{Hair_Long:false,Hair_Mid:true,'bad key!':false},lashes:false,brows:false,color:'#AABBCC',browColor:'0x123456',gloss:9},
    clothing:{on:false,garments:{top:false,boots:true,'bad id!':false},colors:{Cloth_Top:'#FF00AA','bad name!':'#ffffff',Cloth_Shoes:'oops'}},
    motion:{clip:'Sexy Poses',playing:true,speed:9,loop:false,time:999,customClips:[
      {name:'Custom 1',template:'wave',duration:99,amplitude:9,loop:false},
      {name:'Custom 1',template:'nod',duration:2,amplitude:0.5},
      {name:'Bad Name!',template:'wave',duration:2,amplitude:0.5},
      {name:'Bad Template',template:'dance',duration:2,amplitude:0.5},
      {name:'Custom 2',template:'march',duration:0.1,amplitude:0.01,loop:true},
    ]},
    shape:{hands:9,feet:0.1},
    pose:{fingers:4,toes:-2},
    dynamics:{hairSway:4,clothSway:-2},
    look:{
      skin:{tone:9,warmth:-9,saturation:9,gloss:0.1},
      eye:{hue:999,pupil:9,wetness:9,lash:'Auburn'},
      dye:{color:'#00FF00',strength:9,target:'top',roughness:0.01},
    },
  },'base_female_1k_gnm')
  assert.equal(s.character,'base_female_1k_gnm')
  assert.deepEqual(s.morphs,{GNM_Identity_head_007:1.5,GNM_jaw_drop:-3,GNM_Identity_teeth_003:0.667})
  assert.deepEqual(s.body.dials.height,1)
  assert.deepEqual(s.body.dials.legs,-1)
  assert.equal(s.body.dials.shoulders,0.23)
  assert.equal(s.body.volume.bust,1)
  assert.equal(s.body.volume.glutes,0)
  assert.equal(s.body.volume.thighs,0.33)
  assert.equal(s.body.sculpt.posture,-1)
  assert.equal(s.body.sculpt.taper,0.46)
  assert.equal(s.body.blend,1)
  assert.equal(s.body.apply,false)
  assert.deepEqual(s.face.gaze,{yaw:35,pitch:-30})
  assert.equal(s.face.expressionChip,'Smile')
  assert.equal(s.face.shape.jawWidth,1)
  assert.equal(s.face.shape.chinLength,-0.44)
  assert.equal(s.face.sculpt.jawScale,1)
  assert.equal(s.face.sculpt.cheekLift,-0.56)
  assert.deepEqual(s.face.transform,{yaw:60,pitch:-35,roll:1,shiftX:0.08,shiftY:-0.08})
  assert.deepEqual(s.face.features,{teethWhiten:1,lipTint:0,lipColor:'#aabbcc'})
  assert.equal(s.face.blend,0)
  assert.equal(s.face.apply,false)
  assert.deepEqual(s.hair,{on:false,parts:{Hair_Long:false,Hair_Mid:true},lashes:false,brows:false,color:'#aabbcc',browColor:'#123456',gloss:2})
  assert.deepEqual(s.clothing,{on:false,garments:{top:false,boots:true},colors:{Cloth_Top:'#ff00aa'}})
  assert.deepEqual(s.motion,{clip:'Sexy Poses',playing:true,speed:2.5,loop:false,time:600,customClips:[
    {name:'Custom 1',template:'wave',duration:12,amplitude:1,loop:false},
    {name:'Custom 2',template:'march',duration:1,amplitude:0.05,loop:true},
  ]})
  assert.deepEqual(s.shape,{hands:1.5,feet:0.5})
  assert.deepEqual(s.pose,{fingers:1,toes:0})
  assert.deepEqual(s.dynamics,{hairSway:1,clothSway:0})
  assert.deepEqual(s.look.skin,{tone:0.5,warmth:-0.2,saturation:1.5,gloss:0.5})
  assert.deepEqual(s.look.eye,{hue:180,pupil:2,wetness:1,lash:'Auburn'})
  assert.deepEqual(s.look.dye,{color:'#00ff00',strength:1,target:'top',roughness:0.45})
  assert.equal(normalizeGlbState({motion:{clip:'bad\nclip',playing:true}}).motion.clip,'')
  assert.equal(normalizeGlbState({face:{expressionChip:'bad chip!'}}).face.expressionChip,'Neutral')
  assert.equal(normalizeGlbState({look:{eye:{lash:'Purple'}}}).look.eye.lash,'Black')
})

test('Local GLB normalization forces the preset character when given',()=>{
  const s=normalizeGlbState({character:'base_female_1k',morphs:{GNM_Identity_head_001:0.4}},'base_female_1k_gnm')
  assert.equal(s.character,'base_female_1k_gnm')
  assert.equal(s.morphs.GNM_Identity_head_001,0.4)
  assert.equal(normalizeGlbState(null,'Not A Valid Id').character,null)
})

test('Resetting each Local GLB tab restores only its own slice',()=>{
  const base={glb:defaultGlbState('base_female_1k_gnm'),look:{light:'nocturne',shade:'studio',floor:true}}
  const current={glb:normalizeGlbState({
    character:'base_female_1k_gnm',
    morphs:{GNM_Identity_head_001:0.4,GNM_jaw_drop:0.5},
    body:{dials:{height:0.4,legs:0.2},volume:{bust:0.5},sculpt:{posture:0.3},blend:0.5,apply:false},
    face:{gaze:{yaw:12,pitch:-4},expressionChip:'Smile',shape:{jawWidth:0.5},sculpt:{jawScale:0.4},transform:{yaw:20},features:{teethWhiten:0.6,lipTint:0.3},blend:0.7,apply:false},
    hair:{on:false,parts:{Hair_Long:false},color:'#aabbcc'},
    clothing:{on:false,garments:{top:false},colors:{Cloth_Top:'#ff00aa'}},
    motion:{clip:'Sexy Poses',playing:true,time:2,speed:1.5,customClips:[{name:'Custom 1',template:'wave',duration:3,amplitude:0.7}]},
    shape:{hands:1.2,feet:0.8},
    pose:{fingers:0.6,toes:0.4},
    dynamics:{hairSway:0.5,clothSway:0.3},
    look:{
      skin:{tone:0.2,warmth:0.1,saturation:1.1,gloss:1.2},
      eye:{hue:20,pupil:1.5,wetness:0.9,lash:'Brown'},
      dye:{color:'#ff0000',strength:0.7,target:'top',roughness:1.1},
    },
  },'base_female_1k_gnm'),look:{light:'daylight',shade:'wire',floor:false}}

  const body=resetGlbPart(current,base,'Body')
  assert.deepEqual(body.glb.body,base.glb.body)
  assert.equal(body.glb.face.expressionChip,'Smile')
  const face=resetGlbPart(current,base,'Face')
  assert.deepEqual(face.glb.morphs,{})
  assert.deepEqual(face.glb.face,base.glb.face)
  assert.equal(face.glb.body.dials.height,0.4)
  assert.equal(face.glb.motion.playing,true)
  assert.equal(face.glb.look.skin.tone,0.2)
  const eyes=resetGlbPart(current,base,'Eyes')
  assert.deepEqual(eyes.glb.face.gaze,{yaw:0,pitch:0})
  assert.equal(eyes.glb.look.eye.lash,'Black')
  assert.equal(eyes.glb.hair.on,false)
  const hair=resetGlbPart(current,base,'Hair')
  assert.equal(hair.glb.hair.on,true)
  assert.deepEqual(hair.glb.hair.parts,{})
  assert.equal(hair.glb.look.eye.lash,'Brown')
  const hands=resetGlbPart(current,base,'Hands')
  assert.equal(hands.glb.shape.hands,1)
  assert.equal(hands.glb.pose.fingers,0)
  assert.equal(hands.glb.shape.feet,0.8)
  const feet=resetGlbPart(current,base,'Feet')
  assert.equal(feet.glb.shape.feet,1)
  assert.equal(feet.glb.pose.toes,0)
  const dynamics=resetGlbPart(current,base,'Dynamics')
  assert.deepEqual(dynamics.glb.dynamics,{hairSway:0,clothSway:0})
  const clothing=resetGlbPart(current,base,'Clothing')
  assert.equal(clothing.glb.clothing.on,true)
  assert.deepEqual(clothing.glb.clothing.colors,{})
  assert.equal(clothing.glb.look.dye.strength,0)
  const skin=resetGlbPart(current,base,'Style','Skin')
  assert.deepEqual(skin.glb.look.skin,base.glb.look.skin)
  assert.equal(skin.look.light,'daylight')
  const scene=resetGlbPart(current,base,'Style','Scene')
  assert.deepEqual(scene.look,{light:'nocturne',shade:'studio',floor:true})
  assert.equal(scene.glb.look.skin.tone,0.2)
  const pose=resetGlbPart(current,base,'Pose')
  assert.deepEqual(pose.glb.morphs,current.glb.morphs)
  assert.equal(pose.glb.motion.playing,false)
  assert.equal(pose.glb.motion.clip,'')
  assert.equal(pose.glb.motion.time,0)
  assert.equal(pose.glb.motion.customClips.length,0)
  assert.equal(current.glb.morphs.GNM_Identity_head_001,0.4)
})
