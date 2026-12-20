import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtemp,mkdir,readFile,rm,writeFile,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {verifyGenesisPack,readGenesisManifest,readGenesisFile,importGenesisPack,hasGenesisPack,genesisMissing} from '../../services/genesis-pack.mjs'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')

async function makePack(root,{extra}={}){
  await mkdir(join(root,'models'),{recursive:true})
  const files={
    'models/river.txt':Buffer.from('mesh placeholder'),
    'characters/river.json':Buffer.from('{"character":"River"}'),
    'NOTICE.txt':Buffer.from('local use only'),
  }
  const records={}
  for(const [rel,data] of Object.entries(files)){
    await mkdir(join(root,rel.split('/').slice(0,-1).join('/')),{recursive:true})
    await writeFile(join(root,rel),data)
    records[rel]={path:rel,bytes:data.length,sha256:sha(data)}
  }
  if(extra)Object.assign(records,extra)
  const manifest={pack:'genesis9',version:1,characters:['river'],counts:{files:Object.keys(records).length,bytes:Object.values(records).reduce((n,r)=>n+r.bytes,0)},files:Object.values(records)}
  await writeFile(join(root,'manifest.json'),JSON.stringify(manifest))
  return manifest
}

test('genesis pack verification, serving and tamper detection',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'humanoit-genesis-pack-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  await makePack(dir)
  const ok=await verifyGenesisPack(dir)
  assert.equal(ok.installed,true)
  assert.deepEqual(ok.errors,[])
  assert.equal(ok.files,3)
  assert.equal(await hasGenesisPack(dir),true)
  const manifest=await readGenesisManifest(dir)
  assert.equal(manifest.pack,'genesis9')
  assert.equal((await readGenesisFile('NOTICE.txt',dir)).toString(),'local use only')
  await assert.rejects(readGenesisFile('missing.txt',dir),/Unknown Genesis 9 pack file/)
  await writeFile(join(dir,'models/river.txt'),'tampered!!')
  const bad=await verifyGenesisPack(dir)
  assert.equal(bad.installed,false)
  assert.match(bad.errors[0],/size differs|sha256 differs/)
  await assert.rejects(readGenesisFile('models/river.txt',dir),/failed verification/)
})

test('genesis pack import copies verified files and refuses to overwrite',async t=>{
  const root=await mkdtemp(join(tmpdir(),'humanoit-genesis-import-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const source=join(root,'pack'),target=join(root,'installed','Addons','genesis')
  await makePack(source)
  const result=await importGenesisPack(source,target)
  assert.equal(result.files,3)
  assert.equal((await stat(join(target,'NOTICE.txt'))).isFile(),true)
  assert.equal(JSON.parse(await readFile(join(target,'manifest.json'),'utf8')).pack,'genesis9')
  assert.equal(await hasGenesisPack(target),true)
  await assert.rejects(importGenesisPack(source,target),/already installed/)
  const empty=join(root,'empty')
  await assert.rejects(verifyGenesisPack(empty).then(r=>{if(!r.installed)throw Error('missing');}),/missing/)
  assert.match(genesisMissing,/Genesis 9 pack is not installed/)
})

test('genesis pack manifest rejects unsafe or malformed entries',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'humanoit-genesis-bad-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  await makePack(dir,{extra:{'../escape.txt':{path:'../escape.txt',bytes:1,sha256:'0'.repeat(64)}}})
  assert.equal(await readGenesisManifest(dir),null)
  assert.equal((await verifyGenesisPack(dir)).installed,false)
})