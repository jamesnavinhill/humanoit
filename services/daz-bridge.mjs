// DAZ character bridge library. Characters exported from Daz Studio through
// the local bridge live under PrivateAssets/Bridge/Daz: inbox/ holds raw Daz
// Studio exports, characters/<id>/ holds the processed web character GLB and
// its bridge.json metadata. Nothing here is content shipped with Humanoit.
import {createHash} from 'node:crypto'
import {lstat,readFile,readdir,realpath} from 'node:fs/promises'
import {basename,join,resolve,sep} from 'node:path'
import {humanoitPaths} from './humanoit-home.mjs'

export const dazBridgeFolder='Bridge/Daz'
export const dazCharacterId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)?id:null
export const dazSlug=value=>String(value||'').normalize('NFKD').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase().slice(0,48)||'character'
export const dazBridgeEmpty='No characters in the DAZ character bridge yet. Export a character from Daz Studio, then refresh the bridge.'

export function dazBridgeRoot(){
  if(process.env.HUMANOIT_DAZ_ROOT)return resolve(process.env.HUMANOIT_DAZ_ROOT)
  return join(humanoitPaths().privateAssets,'Bridge','Daz')
}
export const dazInboxRoot=(root=dazBridgeRoot())=>join(root,'inbox')
export const dazCharactersRoot=(root=dazBridgeRoot())=>join(root,'characters')
export const dazCharacterDir=(id,root=dazBridgeRoot())=>join(dazCharactersRoot(root),dazCharacterId(id)||'')

// Files a processed character may serve to the editor.
const SERVED=new Set(['character.glb','thumb.png','notices.txt'])
export function dazType(rel){
  const ext=basename(rel).split('.').pop()?.toLowerCase()
  return ext==='json'?'application/json':ext==='glb'?'model/gltf-binary':ext==='png'?'image/png':ext==='jpg'||ext==='jpeg'?'image/jpeg':ext==='txt'?'text/plain; charset=utf-8':'application/octet-stream'
}

function validRecord(doc,id){
  if(!doc||typeof doc!=='object'||doc.bridge!==1||doc.version!==1)return false
  if(doc.id!==id||typeof doc.name!=='string'||!doc.name.trim()||doc.name.length>80)return false
  if(!doc.glb||doc.glb.file!=='character.glb'||typeof doc.glb.sha256!=='string'||!/^[0-9a-f]{64}$/.test(doc.glb.sha256))return false
  if(!Number.isSafeInteger(doc.glb.bytes)||doc.glb.bytes<=0)return false
  if(!Array.isArray(doc.morphs))return false
  return true
}

async function readCharacterRecord(id,root){
  const dir=dazCharacterDir(id,root)
  const path=join(dir,'bridge.json')
  const info=await lstat(path).catch(()=>null)
  if(!info||!info.isFile()||info.isSymbolicLink())return null
  try{
    const doc=JSON.parse(await readFile(path,'utf8'))
    return validRecord(doc,id)?doc:null
  }catch{return null}
}

export async function listDazCharacters(root=dazBridgeRoot()){
  let folders=[]
  try{folders=(await readdir(dazCharactersRoot(root),{withFileTypes:true})).filter(item=>item.isDirectory()&&!item.isSymbolicLink()).map(item=>item.name).filter(dazCharacterId).sort()}
  catch{return []}
  const rows=await Promise.all(folders.map(id=>readCharacterRecord(id,root)))
  return rows.filter(Boolean)
}

function summary(record){
  return {id:record.id,name:record.name,figure:record.figure||null,updatedAt:record.convertedAt||record.exportedAt||null,
    bones:record.stats?.bones||0,meshes:record.stats?.meshes?.length||0,triangles:record.stats?.triangles||0,
    morphs:record.morphs.length,hasThumb:!!record.thumb}
}

export async function dazBridgeStatus(root=dazBridgeRoot()){
  const characters=(await listDazCharacters(root)).map(summary)
    .sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
  return {available:characters.length,characters}
}

export async function readDazManifest(root=dazBridgeRoot()){
  const records=await listDazCharacters(root)
  records.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
  return {bridge:1,version:1,updatedAt:new Date().toISOString(),characters:records.map(record=>({...record,thumb:!!record.thumb?record.thumb:null}))}
}

export async function readDazCharacter(id,root=dazBridgeRoot()){
  const safe=dazCharacterId(id)
  if(!safe)throw Error('Unknown DAZ bridge character.')
  const record=await readCharacterRecord(safe,root)
  if(!record)throw Error('Unknown DAZ bridge character.')
  return record
}

export async function readDazFile(id,rel,root=dazBridgeRoot()){
  const safe=dazCharacterId(id)
  if(!safe)throw Error('Unknown DAZ bridge character.')
  if(!SERVED.has(rel))throw Error('Unknown DAZ bridge file.')
  const dir=await realpath(dazCharacterDir(safe,root)).catch(()=>null)
  if(!dir)throw Error('Unknown DAZ bridge character.')
  const path=join(dir,rel)
  const info=await lstat(path).catch(()=>null)
  if(!info||!info.isFile()||info.isSymbolicLink())throw Error('DAZ bridge file is unavailable.')
  const real=await realpath(path)
  if(real!==join(dir,rel.split('/').join(sep)))throw Error('Unexpected DAZ bridge link.')
  if(rel==='character.glb'){
    const record=await readCharacterRecord(safe,root)
    const data=await readFile(path)
    if(!record)throw Error('Unknown DAZ bridge character.')
    if(data.length!==record.glb.bytes||sha256(data)!==record.glb.sha256)throw Error('DAZ bridge character file failed verification.')
    return data
  }
  return readFile(path)
}

export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
export const dazFileUrlFor=(id,rel)=>'api/humanoit/daz/file/'+encodeURIComponent(id)+'/'+encodeURIComponent(rel)
