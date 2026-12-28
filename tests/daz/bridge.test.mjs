import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {
  dazBridgeRoot,dazBridgeStatus,readDazManifest,readDazFile,dazSlug,sha256,
} from '../../services/daz-bridge.mjs'

const digest=value=>createHash('sha256').update(value).digest('hex')

test('Empty bridge reports no characters',async()=>{
  const root=await mkdtemp(join(tmpdir(),'daz-bridge-empty-'))
  try{
    assert.deepEqual(await dazBridgeStatus(root),{available:0,characters:[]})
    const manifest=await readDazManifest(root)
    assert.equal(manifest.bridge,1)
    assert.deepEqual(manifest.characters,[])
  }finally{await rm(root,{recursive:true,force:true})}
})

test('Character records are validated, listed and verified when served',async()=>{
  const root=await mkdtemp(join(tmpdir(),'daz-bridge-'))
  try{
    const glb=Buffer.from('glTF-test-character-bytes')
    const make=async(id,name,bones)=>{
      const dir=join(root,'characters',id)
      await mkdir(dir,{recursive:true})
      await writeFile(join(dir,'character.glb'),glb)
      const record={bridge:1,version:1,id,name,figure:'Genesis9',preset:name+'.duf',
        glb:{file:'character.glb',bytes:glb.length,sha256:sha256(glb)},thumb:null,
        stats:{bones,triangles:100,meshes:[{name:'Body',vertices:10,triangles:100,materials:['Body'],morphs:[]}]},
        morphs:[{name:'body_bs_ProportionHeight',meshes:['Body']}]}
      await writeFile(join(dir,'bridge.json'),JSON.stringify(record))
    }
    await make('kat','Kat',143)
    await make('matt','Matt',143)
    await mkdir(join(root,'characters','broken'),{recursive:true})
    await writeFile(join(root,'characters','broken','bridge.json'),JSON.stringify({bridge:1,version:1,id:'other'}))
    const status=await dazBridgeStatus(root)
    assert.equal(status.available,2)
    assert.deepEqual(status.characters.map(item=>item.id),['kat','matt'])
    assert.equal(status.characters[0].bones,143)
    const manifest=await readDazManifest(root)
    assert.deepEqual(manifest.characters.map(item=>item.name),['Kat','Matt'])
    assert.equal(manifest.characters[0].morphs.length,1)
    assert.deepEqual(Buffer.from(await readDazFile('kat','character.glb',root)),glb)
    await assert.rejects(()=>readDazFile('kat','bridge.json',root),/Unknown DAZ bridge file/)
    await assert.rejects(()=>readDazFile('kat','../matt/character.glb',root),/Unknown DAZ bridge file/)
    await assert.rejects(()=>readDazFile('nope','character.glb',root),/Unknown DAZ bridge character/)
    // Tampering with the GLB fails the size/SHA check.
    await writeFile(join(root,'characters','kat','character.glb'),Buffer.from('glTF-tampered!!'))
    await assert.rejects(()=>readDazFile('kat','character.glb',root),/failed verification/)
  }finally{await rm(root,{recursive:true,force:true})}
})

test('Slugging keeps safe character ids',()=>{
  assert.equal(dazSlug('Kat Dressed'),'kat-dressed')
  assert.equal(dazSlug('  M3D Dylan HD  '),'m3d-dylan-hd')
  assert.equal(dazSlug('!!!'),'character')
  assert.equal(digest('x'),sha256(Buffer.from('x')))
})

test('HUMANOIT_DAZ_ROOT overrides the bridge root',()=>{
  const previous=process.env.HUMANOIT_DAZ_ROOT
  process.env.HUMANOIT_DAZ_ROOT='C:/tmp/custom-daz-root'
  try{assert.equal(dazBridgeRoot(),'C:\\tmp\\custom-daz-root')}
  finally{if(previous===undefined)delete process.env.HUMANOIT_DAZ_ROOT;else process.env.HUMANOIT_DAZ_ROOT=previous}
})
