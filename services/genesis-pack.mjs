// Local Genesis 9 character pack (DAZ licensed content, never committed).
// The pack folder holds manifest.json + NOTICE.txt + characters/models/rig/
// hair/textures/thumbs. Every file is verified against the pack manifest
// before it is served or imported.
import {createHash} from 'node:crypto'
import {constants} from 'node:fs'
import {lstat,mkdtemp,open,readFile,realpath,rename,rm,writeFile,mkdir} from 'node:fs/promises'
import {basename,dirname,join,resolve,sep} from 'node:path'
import {epicRoot} from './epic-paths.mjs'

export const genesisGroup='genesis9'
export const genesisPackFolder='Addons/genesis'
export const genesisMissing='Genesis 9 pack is not installed. Build it with body-lab/scripts/package_genesis_pack.py and run node scripts/packages.mjs import-genesis <pack-dir>.'
export const genesisPackPath=()=>process.env.HUMANOIT_GENESIS_ROOT?
  resolve(process.env.HUMANOIT_GENESIS_ROOT):join(epicRoot,genesisPackFolder)

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
const safePath=rel=>typeof rel==='string'&&rel.length>0&&rel.length<240&&!rel.startsWith('/')&&!rel.includes('\\')&&
  rel.split('/').every(part=>part&&part!=='.'&&part!=='..')
let cached=null

function validManifest(doc){
  if(!doc||typeof doc!=='object'||doc.pack!=='genesis9'||doc.version!==1||!Array.isArray(doc.files))return false
  if(!Array.isArray(doc.characters)||!doc.characters.length)return false
  return doc.files.every(record=>record&&safePath(record.path)&&
    (record.path==='manifest.json'?'':Number.isSafeInteger(record.bytes)&&record.bytes>=0&&
      typeof record.sha256==='string'&&/^[0-9a-f]{64}$/.test(record.sha256)))
}

export async function readGenesisManifest(root=genesisPackPath()){
  try{
    const info=await lstat(join(root,'manifest.json'))
    if(!info.isFile()||info.isSymbolicLink())return null
    if(cached&&cached.root===root&&cached.mtime===info.mtimeMs&&cached.size===info.size)return cached.doc
    const doc=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'))
    if(!validManifest(doc))return null
    cached={root,mtime:info.mtimeMs,size:info.size,doc}
    return doc
  }catch{return null}
}

async function fileAt(root,rel){
  const path=join(root,rel)
  if(!safePath(rel))throw Error('Invalid pack path.')
  const info=await lstat(path)
  if(!info.isFile()||info.isSymbolicLink())throw Error('Unexpected pack file type.')
  const real=await realpath(path),realRoot=await realpath(root)
  if(real!==join(realRoot,rel.split('/').join(sep))&&!real.startsWith(realRoot+sep))throw Error('Unexpected pack link.')
  return path
}

export async function verifyGenesisPack(root=genesisPackPath(),{hash=true}={}){
  const manifest=await readGenesisManifest(root)
  if(!manifest)return {installed:false,errors:['Missing or invalid manifest.json.'],files:0,bytes:0}
  const errors=[]
  let bytes=0
  for(const record of manifest.files){
    try{
      const path=await fileAt(root,record.path)
      const info=await lstat(path)
      if(info.size!==record.bytes){errors.push(record.path+': size differs');continue}
      if(hash){
        const data=await readFile(path)
        if(sha256(data)!==record.sha256){errors.push(record.path+': sha256 differs');continue}
      }
      bytes+=record.bytes
    }catch(error){errors.push(record.path+': '+error.message)}
  }
  return {installed:errors.length===0,errors,files:manifest.files.length,bytes,
    characters:manifest.characters,created:manifest.created,version:manifest.version}
}

export async function readGenesisFile(rel,root=genesisPackPath()){
  const manifest=await readGenesisManifest(root)
  if(!manifest)throw Error(genesisMissing)
  const record=manifest.files.find(item=>item.path===rel)
  if(!record)throw Error('Unknown Genesis 9 pack file.')
  const path=await fileAt(root,rel)
  const data=await readFile(path)
  if(data.length!==record.bytes||sha256(data)!==record.sha256)throw Error('Genesis 9 pack file failed verification.')
  return data
}

export async function hasGenesisPack(root=genesisPackPath()){
  return (await verifyGenesisPack(root,{hash:false})).installed
}

// Import a verified pack into the private package folder. Refuse to replace
// an existing installation; copy to a sibling temp folder and rename.
export async function importGenesisPack(source,target=genesisPackPath()){
  const resolved=await realpath(source)
  const manifest=await readGenesisManifest(resolved)
  if(!manifest)throw Error('Not a Genesis 9 pack: manifest.json is missing or invalid.')
  const result=await verifyGenesisPack(resolved,{hash:true})
  if(!result.installed)throw Error('Genesis 9 pack failed verification: '+result.errors.slice(0,3).join('; '))
  if(await lstat(target).catch(error=>{if(error.code!=='ENOENT')throw error}))
    throw Error('Genesis 9 pack is already installed. Remove '+target+' before importing a new pack.')
  await mkdir(dirname(target),{recursive:true,mode:0o700})
  const temp=await mkdtemp(join(dirname(target),'.genesis-'))
  try{
    for(const record of manifest.files){
      const data=await readGenesisFile(record.path,resolved)
      const path=join(temp,record.path.split('/').join(sep))
      await mkdir(dirname(path),{recursive:true,mode:0o700})
      await writeFile(path,data,{mode:0o600,flag:'wx'})
    }
    await writeFile(join(temp,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'})
    await rename(temp,target)
  }finally{await rm(temp,{force:true,recursive:true})}
  return {...result,path:target}
}

export function genesisType(rel){
  const ext=basename(rel).split('.').pop()?.toLowerCase()
  return ext==='json'?'application/json':ext==='jpg'||ext==='jpeg'?'image/jpeg':ext==='png'?'image/png':
    ext==='glb'?'model/gltf-binary':'application/octet-stream'
}
export {constants}