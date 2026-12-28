// Local GLB character library. Foreign GLB characters live under
// PrivateAssets/Bridge/Glb/characters/<id>/ as character.glb + record.json
// (+ optional thumb.png). The library is read-only for the editor; files are
// installed with scripts/glb-library.mjs and verified on every read.
import {createHash} from 'node:crypto'
import {lstat,readFile,readdir,realpath} from 'node:fs/promises'
import {basename,join,resolve,sep} from 'node:path'
import {humanoitPaths} from './humanoit-home.mjs'

export const glbFolder='Bridge/Glb'
export const glbCharacterId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)?id:null
export const glbSlug=value=>String(value||'').normalize('NFKD').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase().slice(0,48)||'character'
export const glbLibraryEmpty='No characters in the Local GLB library yet. Install a character pack with scripts/glb-library.mjs.'

export function glbLibraryRoot(){
  if(process.env.HUMANOIT_GLB_ROOT)return resolve(process.env.HUMANOIT_GLB_ROOT)
  return join(humanoitPaths().privateAssets,'Bridge','Glb')
}
export const glbCharactersRoot=(root=glbLibraryRoot())=>join(root,'characters')
export const glbCharacterDir=(id,root=glbLibraryRoot())=>join(glbCharactersRoot(root),glbCharacterId(id)||'')

const SERVED=new Set(['character.glb','thumb.png'])
export function glbType(rel){
  const ext=basename(rel).split('.').pop()?.toLowerCase()
  return ext==='glb'?'model/gltf-binary':ext==='png'?'image/png':'application/octet-stream'
}
const isSha=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value)
const MORPH_NAME=/^[A-Za-z0-9_]{1,90}$/
const finite=value=>typeof value==='number'&&Number.isFinite(value)
function validMorph(item){
  if(!item||typeof item!=='object')return false
  if(typeof item.name!=='string'||!MORPH_NAME.test(item.name))return false
  if(typeof item.group!=='string'||!item.group||item.group.length>40)return false
  if(typeof item.label!=='string'||!item.label||item.label.length>90)return false
  if(!finite(item.min)||!finite(item.max)||!finite(item.step)||item.min>=item.max||item.step<=0)return false
  return true
}
function validClip(item){
  if(!item||typeof item!=='object'||typeof item.name!=='string'||!item.name.trim()||item.name.length>80)return false
  if(item.duration!=null&&(!finite(item.duration)||item.duration<0))return false
  return true
}
export function validGlbRecord(doc,id){
  if(!doc||typeof doc!=='object'||doc.version!==1)return false
  if(doc.id!==id||typeof doc.name!=='string'||!doc.name.trim()||doc.name.length>80)return false
  if(!doc.glb||doc.glb.file!=='character.glb'||!isSha(doc.glb.sha256))return false
  if(!Number.isSafeInteger(doc.glb.bytes)||doc.glb.bytes<=0)return false
  if(!Array.isArray(doc.morphs)||doc.morphs.length>1024||!doc.morphs.every(validMorph))return false
  if(doc.clips!=null&&(!Array.isArray(doc.clips)||doc.clips.length>64||!doc.clips.every(validClip)))return false
  if(doc.description!=null&&(typeof doc.description!=='string'||doc.description.length>600))return false
  if(doc.stats!=null&&(typeof doc.stats!=='object'||Array.isArray(doc.stats)))return false
  return true
}
async function fileExists(path){
  const info=await lstat(path).catch(()=>null)
  return !!info&&info.isFile()&&!info.isSymbolicLink()
}
async function readCharacterRecord(id,root){
  const dir=glbCharacterDir(id,root)
  const path=join(dir,'record.json')
  const info=await lstat(path).catch(()=>null)
  if(!info||!info.isFile()||info.isSymbolicLink())return null
  try{
    const doc=JSON.parse(await readFile(path,'utf8'))
    if(!validGlbRecord(doc,id))return null
    doc.thumb=await fileExists(join(dir,'thumb.png'))
    return doc
  }catch{return null}
}

export async function listGlbCharacters(root=glbLibraryRoot()){
  let folders=[]
  try{folders=(await readdir(glbCharactersRoot(root),{withFileTypes:true})).filter(item=>item.isDirectory()&&!item.isSymbolicLink()).map(item=>item.name).filter(glbCharacterId).sort()}
  catch{return []}
  const rows=await Promise.all(folders.map(id=>readCharacterRecord(id,root)))
  return rows.filter(Boolean)
}
function summary(record){
  return {id:record.id,name:record.name,variant:record.variant||null,
    description:record.description||'',credits:record.credits||null,
    stats:record.stats||{},morphs:record.morphs.length,clips:record.clips||[],hasThumb:!!record.thumb}
}
export async function glbLibraryStatus(root=glbLibraryRoot()){
  const characters=(await listGlbCharacters(root)).map(summary)
    .sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
  return {available:characters.length,characters}
}
export async function readGlbManifest(root=glbLibraryRoot()){
  const records=await listGlbCharacters(root)
  records.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
  return {format:1,version:1,updatedAt:new Date().toISOString(),characters:records}
}
export async function readGlbCharacter(id,root=glbLibraryRoot()){
  const safe=glbCharacterId(id)
  if(!safe)throw Error('Unknown Local GLB character.')
  const record=await readCharacterRecord(safe,root)
  if(!record)throw Error('Unknown Local GLB character.')
  return record
}
export async function readGlbFile(id,rel,root=glbLibraryRoot()){
  const safe=glbCharacterId(id)
  if(!safe)throw Error('Unknown Local GLB character.')
  if(!SERVED.has(rel))throw Error('Unknown Local GLB file.')
  const dir=await realpath(glbCharacterDir(safe,root)).catch(()=>null)
  if(!dir)throw Error('Unknown Local GLB character.')
  const path=join(dir,rel)
  const info=await lstat(path).catch(()=>null)
  if(!info||!info.isFile()||info.isSymbolicLink())throw Error('Local GLB character file is unavailable.')
  const real=await realpath(path)
  if(real!==join(dir,rel.split('/').join(sep)))throw Error('Unexpected Local GLB library link.')
  if(rel==='character.glb'){
    const record=await readCharacterRecord(safe,root)
    const data=await readFile(path)
    if(!record)throw Error('Unknown Local GLB character.')
    if(data.length!==record.glb.bytes||sha256(data)!==record.glb.sha256)throw Error('Local GLB character file failed verification.')
    return data
  }
  return readFile(path)
}

export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
export const glbFileUrlFor=(id,rel)=>'api/humanoit/glb/file/'+encodeURIComponent(id)+'/'+encodeURIComponent(rel)
