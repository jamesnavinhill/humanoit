import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultGlbState,normalizeGlbState,resetGlbPart} from '../../src/glb/state.js'

test('Local GLB v2 state defaults carry the character, morphs, rig controls and neutral grades',()=>{
  assert.deepEqual(defaultGlbState('base_female_1k'),{
    version:2,character:'base_female_1k',morphs:{},
    face:{gaze:{yaw:0,pitch:0},expressionChip:'Neutral'},
    hair:{on:true,parts:{},lashes:true,brows:true,color:'#ffffff',browColor:'#000000',gloss:1},
    clothing:{on:true,garments:{},colors:{}},
    motion:{clip:'',playing:false,speed:1,loop:true,time:0},
    shape:{hands:1,feet:1},
    pose:{fingers:0,toes:0},
    dynamics:{hairSway:0,clothSway:0},
    look:{
      skin:{tone:0,warmth:0,saturation:1,gloss:1},
      eye:{hue:0,pupil:1,wetness:0.5,lash:'Black'},
      dye:{color:'#ffffff',strength:0,target:'all',roughness:1},
    },
  })
  assert.equal(defaultGlbState(null).character,null)
  assert.equal(defaultGlbState('BAD ID!').character,null)
})

test('Local GLB state normalization validates morphs, face, hair, clothing, motion, limbs and grades',()=>{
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
    face:{gaze:{yaw:99,pitch:-99},expressionChip:'Smile'},
    hair:{on:false,parts:{Hair_Long:false,Hair_Mid:true,'bad key!':false},lashes:false,brows:false,color:'#AABBCC',browColor:'0x123456',gloss:9},
    clothing:{on:false,garments:{top:false,boots:true,'bad id!':false},colors:{Cloth_Top:'#FF00AA','bad name!':'#ffffff',Cloth_Shoes:'oops'}},
    motion:{clip:'Sexy Poses',playing:true,speed:9,loop:false,time:999},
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
  assert.deepEqual(s.face,{gaze:{yaw:35,pitch:-30},expressionChip:'Smile'})
  assert.deepEqual(s.hair,{on:false,parts:{Hair_Long:false,Hair_Mid:true},lashes:false,brows:false,color:'#aabbcc',browColor:'#123456',gloss:2})
  assert.deepEqual(s.clothing,{on:false,garments:{top:false,boots:true},colors:{Cloth_Top:'#ff00aa'}})
  assert.deepEqual(s.motion,{clip:'Sexy Poses',playing:true,speed:2.5,loop:false,time:600})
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
    face:{gaze:{yaw:12,pitch:-4},expressionChip:'Smile'},
    hair:{on:false,parts:{Hair_Long:false},color:'#aabbcc'},
    clothing:{on:false,garments:{top:false},colors:{Cloth_Top:'#ff00aa'}},
    motion:{clip:'Sexy Poses',playing:true,time:2,speed:1.5},
    shape:{hands:1.2,feet:0.8},
    pose:{fingers:0.6,toes:0.4},
    dynamics:{hairSway:0.5,clothSway:0.3},
    look:{
      skin:{tone:0.2,warmth:0.1,saturation:1.1,gloss:1.2},
      eye:{hue:20,pupil:1.5,wetness:0.9,lash:'Brown'},
      dye:{color:'#ff0000',strength:0.7,target:'top',roughness:1.1},
    },
  },'base_female_1k_gnm'),look:{light:'daylight',shade:'wire',floor:false}}

  const face=resetGlbPart(current,base,'Face')
  assert.deepEqual(face.glb.morphs,{})
  assert.equal(face.glb.face.expressionChip,'Neutral')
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
  assert.equal(current.glb.morphs.GNM_Identity_head_001,0.4)
})
