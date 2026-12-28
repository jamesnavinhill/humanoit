import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {
  glbLibraryRoot,glbLibraryStatus,readGlbManifest,readGlbFile,validGlbRecord,glbSlug,sha256,
} from '../../services/glb-library.mjs'

const morph={name:'GNM_Identity_head_000',group:'Identity',label:'Head 000',min:-3,max:3,step:0.05}

test('Empty Local GLB library reports no characters',async()=>{
  const root=await mkdtemp(join(tmpdir(),'glb-library-empty-'))
  try{
    assert.deepEqual(await glbLibraryStatus(root),{available:0,characters:[]})
    const manifest=await readGlbManifest(root)
    assert.equal(manifest.format,1)
    assert.deepEqual(manifest.characters,[])
  }finally{await rm(root,{recursive:true,force:true})}
})

test('GLB records are validated, listed, thumbnailed and verified when served',async()=>{
  const root=await mkdtemp(join(tmpdir(),'glb-library-'))
  try{
    const glb=Buffer.from('glTF-test-character-bytes')
    const make=async(id,name,morphs,thumb)=>{
      const dir=join(root,'characters',id)
      await mkdir(dir,{recursive:true})
      await writeFile(join(dir,'character.glb'),glb)
      const record={format:1,version:1,id,name,description:'test character',
        glb:{file:'character.glb',bytes:glb.length,sha256:sha256(glb)},
        morphs,clips:[{name:'Sexy Poses',duration:8,loop:true}],
        stats:{bones:188,meshes:20,triangles:223975,materials:19,textures:55}}
      await writeFile(join(dir,'record.json'),JSON.stringify(record))
      if(thumb)await writeFile(join(dir,'thumb.png'),Buffer.from('png'))
    }
    await make('base_female_1k','Base Female 1k',[],false)
    await make('base_female_1k_gnm','Base Female 1k GNM',[morph],true)
    await mkdir(join(root,'characters','broken'),{recursive:true})
    await writeFile(join(root,'characters','broken','record.json'),JSON.stringify({version:1,id:'other'}))
    const status=await glbLibraryStatus(root)
    assert.equal(status.available,2)
    assert.deepEqual(status.characters.map(item=>item.id),['base_female_1k','base_female_1k_gnm'])
    assert.equal(status.characters[1].morphs,1)
    assert.equal(status.characters[1].hasThumb,true)
    const manifest=await readGlbManifest(root)
    assert.deepEqual(manifest.characters.map(item=>item.name),['Base Female 1k','Base Female 1k GNM'])
    assert.equal(manifest.characters[1].morphs[0].name,morph.name)
    assert.equal(manifest.characters[1].thumb,true)
    assert.deepEqual(Buffer.from(await readGlbFile('base_female_1k','character.glb',root)),glb)
    await assert.rejects(()=>readGlbFile('base_female_1k','record.json',root),/Unknown Local GLB file/)
    await assert.rejects(()=>readGlbFile('base_female_1k','../base_female_1k_gnm/character.glb',root),/Unknown Local GLB file/)
    await assert.rejects(()=>readGlbFile('nope','character.glb',root),/Unknown Local GLB character/)
    // Tampering with the GLB fails the size/SHA check.
    await writeFile(join(root,'characters','base_female_1k','character.glb'),Buffer.from('glTF-tampered!!'))
    await assert.rejects(()=>readGlbFile('base_female_1k','character.glb',root),/failed verification/)
  }finally{await rm(root,{recursive:true,force:true})}
})

test('Local GLB record validation rejects unsafe morph metadata',()=>{
  const base={version:1,id:'a',name:'A',glb:{file:'character.glb',bytes:1,sha256:'0'.repeat(64)},morphs:[]}
  assert.equal(validGlbRecord(base,'a'),true)
  assert.equal(validGlbRecord({...base,morphs:[{...morph,name:'bad name'}]},'a'),false)
  assert.equal(validGlbRecord({...base,morphs:[{...morph,min:1,max:1}]},'a'),false)
  assert.equal(validGlbRecord({...base,morphs:new Array(2000).fill(morph)},'a'),false)
  assert.equal(validGlbRecord({...base,clips:[{name:'',duration:1}]},'a'),false)
})

test('Slugging keeps safe character ids',()=>{
  assert.equal(glbSlug('Base Female 1k'),'base-female-1k')
  assert.equal(glbSlug('  M3D Dylan HD  '),'m3d-dylan-hd')
  assert.equal(glbSlug('!!!'),'character')
})

test('HUMANOIT_GLB_ROOT overrides the library root',()=>{
  const previous=process.env.HUMANOIT_GLB_ROOT
  process.env.HUMANOIT_GLB_ROOT='C:/tmp/custom-glb-root'
  try{assert.equal(glbLibraryRoot(),'C:\\tmp\\custom-glb-root')}
  finally{if(previous===undefined)delete process.env.HUMANOIT_GLB_ROOT;else process.env.HUMANOIT_GLB_ROOT=previous}
})
