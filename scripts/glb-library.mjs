#!/usr/bin/env node
// Local GLB character library installer.
//   node scripts/glb-library.mjs list
//   node scripts/glb-library.mjs install <character-dir> [--replace]
// <character-dir> holds record.json, character.glb and optional thumb.png.
import {createHash} from 'node:crypto'
import {copyFile,mkdir,mkdtemp,lstat,readFile,readdir,rename,rm,stat} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {glbCharacterId,glbCharactersRoot,glbLibraryRoot,validGlbRecord} from '../services/glb-library.mjs'

const [command='list',...rest]=process.argv.slice(2)
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
const isFile=async path=>{const info=await lstat(path).catch(()=>null);return !!info&&info.isFile()&&!info.isSymbolicLink()}

async function list(){
  const root=glbLibraryRoot()
  let ids=[]
  try{ids=(await readdir(glbCharactersRoot(root),{withFileTypes:true})).filter(d=>d.isDirectory()&&!d.isSymbolicLink()).map(d=>d.name).filter(glbCharacterId).sort()}
  catch{}
  console.log('Local GLB library:',root)
  if(!ids.length){console.log('  (empty)');return}
  for(const id of ids){
    let record=null
    try{record=JSON.parse(await readFile(join(glbCharactersRoot(root),id,'record.json'),'utf8'))}catch{}
    console.log(' ',id.padEnd(24),record?.name||'(invalid record)')
  }
}

async function install(){
  const source=resolve(rest.find(arg=>!arg.startsWith('--'))||'')
  const replace=rest.includes('--replace')
  if(!source||!rest.find(arg=>!arg.startsWith('--')))throw Error('Usage: node scripts/glb-library.mjs install <character-dir> [--replace]')
  const recordPath=join(source,'record.json')
  if(!await isFile(recordPath))throw Error('Missing record.json in '+source)
  const record=JSON.parse(await readFile(recordPath,'utf8'))
  const id=glbCharacterId(record.id)
  if(!id||!validGlbRecord(record,id))throw Error('Invalid record.json: '+recordPath)
  const glbPath=join(source,'character.glb')
  if(!await isFile(glbPath))throw Error('Missing character.glb in '+source)
  const bytes=await readFile(glbPath)
  if(bytes.length!==record.glb.bytes||sha256(bytes)!==record.glb.sha256)throw Error('character.glb does not match record.json bytes/sha256')
  const root=glbLibraryRoot()
  const target=join(glbCharactersRoot(root),id)
  if(!replace&&await stat(target).catch(()=>null))throw Error('Character already installed: '+id+' (pass --replace)')
  await mkdir(glbCharactersRoot(root),{recursive:true})
  const stage=await mkdtemp(join(glbCharactersRoot(root),'.install-'))
  try{
    await copyFile(glbPath,join(stage,'character.glb'))
    await copyFile(recordPath,join(stage,'record.json'))
    if(await isFile(join(source,'thumb.png')))await copyFile(join(source,'thumb.png'),join(stage,'thumb.png'))
    await rm(target,{recursive:true,force:true})
    await rename(stage,target)
  }catch(error){await rm(stage,{recursive:true,force:true});throw error}
  console.log('installed',id,'('+record.name+') ->',target)
}

try{
  if(command==='list')await list()
  else if(command==='install')await install()
  else throw Error('Unknown command: '+command+' (use list or install)')
}catch(error){console.error(error.message);process.exitCode=1}
