import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {createBodyRig} from '../../src/genesis/bodyrig.js'

function syntheticRig(){
  const data={
    version:2,morphOrder:['Body_Height'],figureRoot:'Genesis9',rootBone:'hip',inheritsScale:['Genesis9','hip'],
    controllers:[{id:'pos',min:0,max:2,terms:{Body_Height:1}}],
    nodes:{
      Genesis9:{scale:{'@pos':0.25}},
      hip:{center:{y:{Body_Height:0.1}}},
      head:{center:{y:{Body_Height:0.05}}},
    },
    characters:{River:{offsets:{Body_Height:-0.1},nodes:{}}},
  }
  const model=new THREE.Group()
  const rigRoot=new THREE.Object3D();rigRoot.name='Genesis9';model.add(rigRoot)
  const hip=new THREE.Bone();hip.name='hip';hip.position.set(0,0.9,0);rigRoot.add(hip)
  const head=new THREE.Bone();head.name='head';head.position.set(0,0.6,0);hip.add(head)
  model.updateMatrixWorld(true)
  return {data,model}
}

test('genesis body rig evaluates official formula graph and character offsets',()=>{
  const {data,model}=syntheticRig()
  const rig=createBodyRig(model,data,'River')
  assert.deepEqual(rig.boneNames,['hip','head'])
  rig.update({Body_Height:0})
  assert.ok(Math.abs(rig.rootScale()-1)<1e-9,'negative base offset clamps the positive scale controller')
  assert.ok(Math.abs(rig.boneInfo('hip').restWorldPos[1]-0.89)<1e-9)
  assert.ok(Math.abs(rig.boneInfo('head').restWorldPos[1]-1.495)<1e-9)
  assert.equal(rig.restError().maxInverseError,0)
  rig.update({Body_Height:0.5})
  assert.ok(Math.abs(rig.rootScale()-1.1)<1e-9)
  assert.ok(Math.abs(rig.boneInfo('hip').restWorldPos[1]-0.94)<1e-9)
  assert.ok(Math.abs(rig.boneInfo('head').restWorldPos[1]-1.52)<1e-9)
  assert.ok(Number.isFinite(rig.groundY()))
  assert.equal(rig.sampleCount,0)
  assert.deepEqual(rig.controllerValues(),{pos:0.4})
  assert.deepEqual(rig.quantizationFor(null),{matrix:new THREE.Matrix4(),quantized:false})
})