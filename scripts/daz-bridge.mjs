#!/usr/bin/env node
// Humanoit DAZ character bridge CLI.
// Drives Daz Studio headlessly through scripts/daz-bridge/export_character.dsa,
// converts the FBX export with Blender (convert.py) into a web GLB and installs
// the result in the local bridge library read by the editor's DAZ Studio engine.
import {spawnSync} from 'node:child_process'
import {existsSync,readdirSync} from 'node:fs'
import {mkdir,mkdtemp,readFile,readdir,rename,rm,stat,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {DAZ_MORPH_RULES} from '../src/daz/controls.js'
import {
  dazBridgeRoot,dazBridgeStatus,dazCharacterId,dazCharactersRoot,dazInboxRoot,dazSlug,sha256,
} from '../services/daz-bridge.mjs'

const ROOT=dirname(dirname(fileURLToPath(import.meta.url)))
const DSA=join(ROOT,'scripts','daz-bridge','export_character.dsa')
const CONVERT=join(ROOT,'scripts','daz-bridge','convert.py')
const KEEP=['help','--help','-h']
const argv=process.argv.slice(2)
const command=argv[0]&&!argv[0].startsWith('--')?argv[0]:'help'
const rest=command==='help'?argv:argv.slice(1)

function option(name,fallback=null){
  const index=rest.indexOf('--'+name)
  if(index<0)return fallback
  const value=rest[index+1]
  return value===undefined||value.startsWith('--')?true:value
}
const options=name=>{
  const values=[]
  for(let i=0;i<rest.length-1;i++)if(rest[i]==='--'+name&&!rest[i+1].startsWith('--'))values.push(rest[i+1])
  return values
}
const flag=name=>rest.includes('--'+name)

function findDazStudio(){
  if(process.env.HUMANOIT_DAZ_STUDIO&&existsSync(process.env.HUMANOIT_DAZ_STUDIO))return resolve(process.env.HUMANOIT_DAZ_STUDIO)
  const candidates=[]
  if(process.platform==='win32'){
    const bases=[process.env['ProgramFiles'],process.env['ProgramFiles(x86)']].filter(Boolean)
    for(const base of bases){
      const family=join(base,'DAZ 3D')
      if(!existsSync(family))continue
      try{
        for(const entry of requireDirSync(family))if(/^DAZStudio/i.test(entry))candidates.push(entry)
      }catch{}
    }
    candidates.sort().reverse()
    candidates.unshift('DAZStudio6','DAZStudio4','DAZStudio4 Public Build')
    const exes=candidates.map(name=>join(process.env['ProgramFiles']||'C:/Program Files','DAZ 3D',name,'DAZStudio.exe'))
    for(const exe of exes)if(existsSync(exe))return exe
  }else if(process.platform==='darwin'){
    const exe='/Applications/DAZ 3D/DAZStudio4/DAZStudio.app/Contents/MacOS/DAZStudio'
    if(existsSync(exe))return exe
  }
  return null
}
function requireDirSync(path){return readdirSync(path,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name)}

function findBlender(){
  if(process.env.HUMANOIT_BLENDER&&existsSync(process.env.HUMANOIT_BLENDER))return resolve(process.env.HUMANOIT_BLENDER)
  const home=homedir()
  const candidates=[
    join(home,'.local','apps','blender-4.4.3-windows-x64','blender.exe'),
    ...listDirs(join(home,'.local','apps')).filter(name=>/^blender/i.test(name)).sort().reverse().map(name=>join(home,'.local','apps',name,process.platform==='win32'?'blender.exe':'blender')),
  ]
  if(process.platform==='win32'){
    const bases=[process.env['ProgramFiles'],process.env['ProgramFiles(x86)']].filter(Boolean)
    for(const base of bases){
      const family=join(base,'Blender Foundation')
      for(const dir of listDirs(family))candidates.push(join(family,dir,'blender.exe'))
    }
  }
  for(const exe of candidates)if(existsSync(exe))return exe
  const lookup=spawnSync(process.platform==='win32'?'where':'which',['blender'],{encoding:'utf8'})
  if(lookup.status===0){const first=lookup.stdout.split(/\r?\n/).find(Boolean);if(first&&existsSync(first.trim()))return first.trim()}
  return null
}
function listDirs(path){
  try{return requireDirSync(path)}catch{return []}
}

function dazLibraryPath(){
  if(process.env.HUMANOIT_DAZ_LIBRARY)return resolve(process.env.HUMANOIT_DAZ_LIBRARY)
  if(process.platform==='win32'){
    const publicDocs=process.env.PUBLIC?join(process.env.PUBLIC,'Documents'):null
    const path=publicDocs?join(publicDocs,'My DAZ 3D Library'):null
    if(path&&existsSync(path))return path
    return join(homedir(),'Documents','DAZ 3D','Studio','My Library')
  }
  return join(homedir(),'Documents','DAZ 3D','Studio','My Library')
}

function stamp(){return new Date().toISOString().replace(/[-:T]/g,'').replace(/\..*$/,'')}
const fmtBytes=n=>n>=1e6?(n/1e6).toFixed(1)+' MB':Math.round(n/1e3)+' KB'

async function writeRules(path,mode){
  if(mode===true||mode==='default'){
    await writeFile(path,DAZ_MORPH_RULES.join('\n')+'\n',{encoding:'utf8'})
    return path
  }
  if(mode==='none'||mode===false||mode==null){
    if(typeof mode==='string'&&existsSync(mode)){
      const text=await readFile(mode,'utf8')
      await writeFile(path,text,{encoding:'utf8'})
      return path
    }
    if(typeof mode==='string')throw Error('Morph rules file not found: '+mode)
    return null
  }
  throw Error('Unknown --morphs option: '+mode)
}

function run(exe,args,{timeout=300000,label}={}){
  const result=spawnSync(exe,args,{timeout,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024})
  if(result.error)throw Error((label||exe)+' failed to start: '+result.error.message)
  if(result.status!==0)throw Error((label||exe)+' exited with code '+result.status+'\n'+(result.stderr||result.stdout||'').slice(-2000))
  return result
}

async function convertInbox(outDir,{name,id,preset=null,figureName=null,keepSource=false}={}){
  await mkdir(dazCharactersRoot(),{recursive:true})
  const exportMeta=JSON.parse(await readFile(join(outDir,'export.json'),'utf8'))
  if(exportMeta.bridge!==1)throw Error('Not a DAZ bridge export folder: '+outDir)
  const fbx=join(outDir,'character.fbx')
  const info=await stat(fbx).catch(()=>null)
  if(!info?.isFile())throw Error('DAZ bridge export is missing character.fbx: '+outDir)
  const blender=findBlender()
  if(!blender)throw Error('Blender was not found. Set HUMANOIT_BLENDER to blender.exe (Blender 4.4+).')
  const work=await mkdtemp(join(outDir,'..','.convert-'))
  const glb=join(work,'character.glb')
  const statsPath=join(work,'stats.json')
  try{
    const result=run(blender,['-b','--factory-startup','--python',CONVERT,'--',fbx,glb,statsPath],{timeout:600000,label:'Blender'})
    const stats=JSON.parse(await readFile(statsPath,'utf8'))
    const glbBytes=await readFile(glb)
    if(!stats.meshes?.length||!stats.bones)throw Error('Converted character has no skinned meshes.')
    const displayName=String(name||exportMeta.name||'Untitled').trim().slice(0,80)||'Untitled'
    const targetId=dazCharacterId(id)||dazSlug(displayName)
    const now=new Date().toISOString()
    const morphs=(stats.morphs||[]).map(morphName=>({
      name:morphName,
      meshes:(stats.meshes||[]).filter(mesh=>mesh.morphs?.includes(morphName)).map(mesh=>mesh.name),
    }))
    const record={
      bridge:1,version:1,id:targetId,name:displayName,figure:figureName||exportMeta.figure||'figure',
      preset:preset?basename(preset):exportMeta.preset?basename(String(exportMeta.preset).replace(/\\/g,'/')):null,
      source:{app:exportMeta.app||'Daz Studio',appVersion:exportMeta.appVersion||null},
      exportedAt:exportMeta.exportedAt||now,convertedAt:now,
      glb:{file:'character.glb',bytes:glbBytes.length,sha256:sha256(glbBytes)},
      thumb:null,
      stats:{
        bones:stats.bones,triangles:stats.triangles,vertices:stats.vertices,images:stats.images,
        materials:stats.materials,morphs:morphs.length,bounds:stats.bounds,blender:stats.blender,
        meshes:(stats.meshes||[]).map(mesh=>({name:mesh.name,vertices:mesh.vertices,triangles:mesh.triangles,materials:mesh.materials,morphs:mesh.morphs})),
      },
      morphs,
    }
    const targetDir=join(dazCharactersRoot(),targetId)
    const staging=await mkdtemp(join(dazCharactersRoot(),'.'+targetId+'-'))
    await writeFile(join(staging,'character.glb'),glbBytes)
    await writeFile(join(staging,'bridge.json'),JSON.stringify(record,null,2)+'\n')
    await rm(targetDir,{recursive:true,force:true})
    await rename(staging,targetDir)
    if(!keepSource)await rm(outDir,{recursive:true,force:true})
    return {record,result:result.stdout}
  }catch(error){
    await rm(work,{recursive:true,force:true}).catch(()=>{})
    throw error
  }
}

async function commandExport(){
  const preset=option('preset')
  if(typeof preset!=='string'||!existsSync(preset))throw Error('Use --preset <character.duf> with a Daz Studio preset or scene file.')
  const name=option('name')||basename(preset).replace(/\.duf$/i,'').replace(/ for Genesis \d+$/i,'')
  const id=option('id')
  const figureName=option('figure')
  const keepSource=flag('keep-source')
  const timeout=Number(option('timeout'))||420000
  const withPresets=options('with').filter(value=>typeof value==='string').map(value=>resolve(value))
  for(const extra of withPresets)if(!existsSync(extra))throw Error('Extra preset not found: '+extra)
  const daz=findDazStudio()
  if(!daz)throw Error('Daz Studio was not found. Set HUMANOIT_DAZ_STUDIO to DAZStudio.exe.')
  const root=dazBridgeRoot()
  await mkdir(dazInboxRoot(root),{recursive:true})
  const inbox=await mkdtemp(join(dazInboxRoot(root),dazSlug(id||name)+'-'))
  const rulesFile=await writeRules(join(inbox,'morphs.txt'),option('morphs','default'))
  console.log('Exporting '+name+' from Daz Studio…')
  const scriptArgs=[String(inbox),String(name),resolve(preset),rulesFile||'-',typeof figureName==='string'?figureName:'-',...withPresets]
  const result=run(daz,['-headless','-noPrompt','-noDefaultScene',...scriptArgs.flatMap(v=>['-scriptArg',v]),DSA],{timeout,label:'Daz Studio'})
  const errorFile=join(inbox,'error.txt')
  if(existsSync(errorFile))throw Error('Daz Studio export failed: '+(await readFile(errorFile,'utf8')))
  if(!existsSync(join(inbox,'export.json')))throw Error('Daz Studio did not write an export. '+(result.stderr||result.stdout||'').slice(-800))
  const {record}=await convertInbox(inbox,{name,id:typeof id==='string'?id:null,preset:resolve(preset),figureName:typeof figureName==='string'?figureName:null,keepSource})
  console.log('Bridged '+record.name+' → '+join(dazCharactersRoot(root),record.id)+' ('+record.stats.meshes.length+' meshes, '+record.stats.bones+' bones, '+record.stats.morphs+' morphs, '+fmtBytes(record.glb.bytes)+')')
}

async function commandProcess(){
  const root=dazBridgeRoot()
  const inboxRoot=dazInboxRoot(root)
  let folders=[]
  try{folders=(await readdir(inboxRoot,{withFileTypes:true})).filter(item=>item.isDirectory()&&!item.name.startsWith('.')).map(item=>join(inboxRoot,item.name))}catch{}
  const id=option('id'),name=option('name')
  const selected=[]
  for(const dir of folders)if(existsSync(join(dir,'export.json'))&&existsSync(join(dir,'character.fbx')))selected.push(dir)
  if(!selected.length){console.log('No Daz Studio exports in '+inboxRoot);return}
  for(const dir of selected){
    const meta=JSON.parse(await readFile(join(dir,'export.json'),'utf8'))
    const {record}=await convertInbox(dir,{name:typeof name==='string'?name:meta.name,id:typeof id==='string'?id:null,keepSource:flag('keep-source')})
    console.log('Bridged '+record.name+' → '+join(dazCharactersRoot(root),record.id)+' ('+record.stats.meshes.length+' meshes, '+record.stats.bones+' bones, '+record.stats.morphs+' morphs, '+fmtBytes(record.glb.bytes)+')')
  }
}

async function commandList(){
  const status=await dazBridgeStatus()
  if(!status.available){console.log('No characters in the DAZ character bridge. Export one with: node scripts/daz-bridge.mjs export --preset <file.duf>');return}
  for(const item of status.characters)console.log(item.id+' · '+item.name+' · '+item.meshes+' meshes · '+item.bones+' bones · '+item.morphs+' morphs')
}

async function commandInstall(){
  const library=dazLibraryPath()
  const targetDir=join(library,'Scripts','Humanoit')
  await mkdir(targetDir,{recursive:true})
  const root=dazBridgeRoot()
  await mkdir(dazInboxRoot(root),{recursive:true})
  const source=await readFile(DSA,'utf8')
  const inbox=dazInboxRoot(root).replace(/\\/g,'/')
  await writeFile(join(targetDir,'Export Character to Humanoit.dsa'),source.replace('@@DAZ_BRIDGE_INBOX@@',inbox),'utf8')
  console.log('Installed Daz Studio script: '+join(targetDir,'Export Character to Humanoit.dsa'))
}

async function commandDoctor(){
  const root=dazBridgeRoot(),daz=findDazStudio(),blender=findBlender(),library=dazLibraryPath()
  const status=await dazBridgeStatus(root)
  console.log('Bridge root: '+root)
  console.log('Daz Studio: '+(daz||'not found'))
  console.log('Blender: '+(blender||'not found'))
  console.log('Daz library: '+join(library,'Scripts','Humanoit'))
  console.log('Characters: '+status.available+(status.available?' ('+status.characters.map(item=>item.name).join(', ')+')':''))
}

function usage(){
  console.log('Humanoit DAZ character bridge')
  console.log('  node scripts/daz-bridge.mjs export --preset <character.duf> [--with <extra.duf>]... [--name <Name>] [--id <slug>] [--figure <node>] [--morphs default|none|<file>] [--keep-source]')
  console.log('  node scripts/daz-bridge.mjs process [--id <slug>] [--name <Name>] [--keep-source]')
  console.log('  node scripts/daz-bridge.mjs list')
  console.log('  node scripts/daz-bridge.mjs install-script')
  console.log('  node scripts/daz-bridge.mjs doctor')
}

const commands={export:commandExport,process:commandProcess,list:commandList,'install-script':commandInstall,doctor:commandDoctor,help:()=>usage()}
try{
  await (commands[command]||usage)()
}catch(error){
  console.error(error.message)
  process.exitCode=1
}
