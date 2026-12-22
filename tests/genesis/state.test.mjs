import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultGenesisState,normalizeGenesisState,resetGenesisPart} from '../../src/genesis/state.js'
import {GENESIS_ORDER,HAIR_COLORS,BODY_KEYS} from '../../src/genesis/controls.js'

test('genesis default state per character',()=>{
  const river=defaultGenesisState('river')
  assert.equal(river.version,1)
  assert.equal(river.character,'river')
  assert.equal(river.eyes,'Brown')
  assert.equal(river.hair.style,'Ponytail')
  assert.equal(river.hair.on,true)
  assert.equal(river.clothing.on,true)
  assert.equal(river.clothing.color,'White')
  assert.deepEqual(Object.keys(river.clothing.accessories),['Necklace','Earrings','Stockings','Shoes'])
  assert.deepEqual(Object.keys(river.body),BODY_KEYS)
  assert.equal(Object.values(river.body).every(v=>v===0),true)
  assert.equal(river.motion.clip,'Idle')
  assert.equal(river.motion.playing,false)
  assert.deepEqual(river.motion.customClips,[])
  const dylan=defaultGenesisState('dylan')
  assert.deepEqual(Object.keys(dylan.clothing.accessories),['Necklace','Earrings','Boots'])
  assert.equal(dylan.eyes,'Brown')
  for(const id of GENESIS_ORDER)assert.equal(defaultGenesisState(id).character,id)
  assert.equal(defaultGenesisState('unknown').character,'river')
})

test('genesis state normalization clamps and sanitizes',()=>{
  const s=normalizeGenesisState({
    version:9,character:'Dylan',
    body:{Body_Height:99,Body_Larger:-5,Body_Feminine:0.5,bogus:1},
    face:{identity:{'GNM_Identity_head_000':9,'bad':1},expression:{'GNM_smile':0.5,'GNM_Identity_x':1},tongue:{GNM_tongue_out:5},expressionChip:'Smile',gaze:{yaw:99,pitch:-99},
      shape:{jawWidth:9,cheekVolume:-0.444},sculpt:{jawScale:9,cheekLift:0.2},transform:{yaw:99,pitch:-99,roll:0.4,shiftX:9,shiftY:-9},features:{teethWhiten:9},blend:-1,apply:false},
    eyes:'Blue',hair:{style:'Pixie',on:false,lashes:false,color:'0x4a2110',browTone:9},
    clothing:{on:false,color:'Red',accessories:{Necklace:false,Boots:false,Hat:false}},
    motion:{clip:'Run',speed:9,playing:true},
    bodyFit:{blend:9,apply:false,sculpt:{shoulders:9,waist:-0.334}},
    hands:{scale:9,pose:-4},feet:{scale:0.1,pose:9},dynamics:{clothSway:9},
    look:{skin:{tone:9,warmth:-9,saturation:9,gloss:0},eye:{hue:999,pupil:9,wetness:-2,lash:'Blonde'},dye:{color:'nope',strength:9,target:'bad target!',roughness:9},hair:{sway:9,length:9,thickness:9}},
  })
  assert.equal(s.character,'dylan')
  assert.equal(s.body.Body_Height,2)
  assert.equal(s.body.Body_Larger,0)
  assert.equal(s.body.Body_Feminine,0.5)
  assert.equal(s.body.bogus,undefined)
  assert.deepEqual(s.face.identity,{'GNM_Identity_head_000':3})
  assert.deepEqual(s.face.expression,{'GNM_smile':0.5})
  assert.deepEqual(s.face.tongue,{GNM_tongue_out:1.5})
  assert.equal(s.face.expressionChip,'Smile')
  assert.deepEqual(s.face.gaze,{yaw:35,pitch:-30})
  assert.equal(s.eyes,'Blue')
  assert.deepEqual(s.hair,{style:'Pixie',on:false,color:'#4a2110',lashes:false,browTone:1})
  assert.equal(s.clothing.on,false)
  assert.equal(s.clothing.color,'Red')
  assert.deepEqual(s.clothing.accessories,{Necklace:false,Earrings:true,Boots:false})
  assert.deepEqual(s.motion,{clip:'Run',speed:1.5,playing:true,customClips:[]})
  const custom=normalizeGenesisState({motion:{clip:'Custom 1',playing:true,customClips:[
    {name:'Custom 1',template:'wave',duration:99,amplitude:9,loop:false},
    {name:'Custom 1',template:'nod',duration:2,amplitude:0.5},
    {name:'Bad!',template:'wave',duration:2,amplitude:0.5},
    {name:'Bad Template',template:'dance',duration:2,amplitude:0.5},
    {name:'Custom 2',template:'march',duration:0.1,amplitude:0.01},
  ]}})
  assert.equal(custom.motion.clip,'Custom 1')
  assert.deepEqual(custom.motion.customClips,[
    {name:'Custom 1',template:'wave',duration:12,amplitude:1,loop:false},
    {name:'Custom 2',template:'march',duration:1,amplitude:0.05,loop:true},
  ])
  assert.equal(normalizeGenesisState({motion:{clip:'Not a clip'}}).motion.clip,'Idle')
  assert.deepEqual(s.look.skin,{tone:0.5,warmth:-0.2,saturation:1.5,gloss:0.5})
  assert.deepEqual(s.look.eye,{hue:180,pupil:2,wetness:0,lash:'Blonde'})
  assert.equal(s.look.dye.color,'#ffffff')
  assert.equal(s.look.dye.strength,1)
  assert.equal(s.look.dye.target,'all')
  assert.equal(s.look.dye.roughness,1.4)
  assert.deepEqual(s.look.hair,{sway:0.08,length:1,thickness:1.6})
  assert.equal(s.bodyFit.blend,1)
  assert.equal(s.bodyFit.apply,false)
  assert.equal(s.bodyFit.sculpt.shoulders,1)
  assert.equal(s.bodyFit.sculpt.waist,-0.33)
  assert.equal(s.face.shape.jawWidth,1)
  assert.equal(s.face.shape.cheekVolume,-0.44)
  assert.equal(s.face.sculpt.jawScale,1)
  assert.equal(s.face.transform.yaw,60)
  assert.equal(s.face.transform.pitch,-35)
  assert.equal(s.face.transform.shiftX,0.08)
  assert.equal(s.face.features.teethWhiten,1)
  assert.equal(s.face.blend,0)
  assert.equal(s.face.apply,false)
  assert.deepEqual(s.hands,{scale:1.5,pose:0})
  assert.deepEqual(s.feet,{scale:0.5,pose:1})
  assert.deepEqual(s.dynamics,{clothSway:1})
})

test('genesis state accepts the plan schema and forces the project preset character',()=>{
  const s=normalizeGenesisState({
    version:1,character:'River',body:{Body_Height:0.5},
    face:{identity:{},expression:{},tongue:{},expressionChip:'Neutral',gaze:{yaw:10,pitch:5}},
    eyes:'Green',hair:{style:'Ponytail',on:true,color:'0x2a160c'},
    clothing:{on:true,color:'White',accessories:{Necklace:true,Earrings:true,Stockings:true,Shoes:true}},
    motion:{clip:'Idle',speed:1,playing:false},
  },'soline')
  assert.equal(s.character,'soline')
  assert.equal(s.hair.color,'#2a160c')
  assert.equal(s.look.skin.tone,0)
  // Soline has no Green iris: the invalid preset falls back to the default.
  assert.equal(s.eyes,'Brown')
  // Legacy 0x colours and hex colours both work.
  assert.equal(normalizeGenesisState({hair:{color:'#AABBCC'}}).hair.color,'#aabbcc')
  assert.equal(HAIR_COLORS.length,4)
  assert.equal(normalizeGenesisState(null).character,'river')
})

test('genesis reset restores one tab only',()=>{
  const base=defaultGenesisState('river')
  const current=structuredClone(base)
  current.body.Body_Height=1
  current.face.identity['GNM_Identity_head_000']=1
  current.face.expressionChip='Smile'
  current.eyes='Green'
  current.hair.style='Pixie'
  current.clothing.color='Red'
  current.look.skin.tone=0.3
  current.motion.clip='Custom 1'
  current.motion.playing=true
  current.motion.customClips=[{name:'Custom 1',template:'wave',duration:2,amplitude:0.5,loop:true}]
  const baseProject={genesis:base},currentProject={genesis:current}
  const body=resetGenesisPart(currentProject,baseProject,'Body')
  assert.equal(body.genesis.body.Body_Height,0)
  assert.equal(body.genesis.hair.style,'Pixie')
  const face=resetGenesisPart(currentProject,baseProject,'Face')
  assert.deepEqual(face.genesis.face.identity,{})
  assert.equal(face.genesis.face.expressionChip,'Neutral')
  assert.equal(face.genesis.hair.style,'Pixie')
  const hair=resetGenesisPart(currentProject,baseProject,'Hair')
  assert.equal(hair.genesis.hair.style,'Ponytail')
  const cloth=resetGenesisPart(currentProject,baseProject,'Clothing')
  assert.equal(cloth.genesis.clothing.color,'White')
  const motion=resetGenesisPart(currentProject,baseProject,'Pose')
  assert.equal(motion.genesis.motion.clip,'Idle')
  assert.equal(motion.genesis.motion.playing,false)
  assert.equal(motion.genesis.motion.customClips.length,1)
  // The source snapshot is never mutated.
  assert.equal(currentProject.genesis.body.Body_Height,1)
})