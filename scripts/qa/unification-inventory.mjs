#!/usr/bin/env node
// U0 unification inventory: automated, read-only baseline metrics for the
// strangler refactor (engine literals, engine-keyed UI/state, automation and
// MCP surface, skills, tests). Usage: node scripts/qa/unification-inventory.mjs [--out file]
import {readFileSync,readdirSync,statSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {dirname,join,relative,resolve,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const rel=p=>relative(root,p).split(sep).join('/')
const walk=(dir,out=[])=>{
  if(!existsSync(dir))return out
  for(const name of readdirSync(dir)){
    if(name==='node_modules'||name==='.git'||name==='dist'||name==='output')continue
    const full=join(dir,name)
    const st=statSync(full)
    if(st.isDirectory())walk(full,out)
    else out.push({full,bytes:st.size})
  }
  return out
}
const lines=file=>readFileSync(file,'utf8').split(/\r?\n/).length
const git=args=>{try{return execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()}catch{return ''}}

const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'))
const src=join(root,'src')
const engines=['epic','momentum','genesis','daz','glb']
const literalRe=new RegExp("(['\"])(epic|momentum|genesis|daz|glb)\\1",'g')
const srcFiles=walk(src).filter(f=>/\.(js|mjs|jsx)$/.test(f.full))
const literalCounts={epic:{total:0,files:{}},momentum:{total:0,files:{}},genesis:{total:0,files:{}},daz:{total:0,files:{}},glb:{total:0,files:{}}}
for(const f of srcFiles){
  const text=readFileSync(f.full,'utf8')
  for(const m of text.matchAll(literalRe)){
    const id=m[2]
    literalCounts[id].total++
    literalCounts[id].files[rel(f.full)]=(literalCounts[id].files[rel(f.full)]||0)+1
  }
}
const topFiles=obj=>Object.fromEntries(Object.entries(obj).sort((a,b)=>b[1]-a[1]).slice(0,15))
const engineLiteralSummary=Object.fromEntries(engines.map(id=>{
  const n=Object.keys(literalCounts[id].files).length
  return [id,{occurrences:literalCounts[id].total,files:n,topFiles:topFiles(literalCounts[id].files)}]
}))
const engineDirSummary=Object.fromEntries(['epic','momentum','genesis','daz','glb','app','studio','automation','character','motion','rig','head','clothing','hair-studio'].map(dir=>{
  const dirPath=join(src,dir)
  if(!existsSync(dirPath))return [dir,{exists:false}]
  const files=walk(dirPath).filter(f=>/\.(js|mjs|jsx)$/.test(f.full))
  return [dir,{exists:true,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0),lines:files.reduce((n,f)=>n+lines(f.full),0)}]
}))

const providerFiles={
  engineModules:Object.fromEntries(engines.map(id=>[id,existsSync(join(src,id))?walk(join(src,id)).map(f=>rel(f.full)):[]])),
  services:walk(join(root,'services')).map(f=>rel(f.full)).filter(p=>/genesis|dax|daz|glb|package|companion/.test(p))
}

// Engine-keyed tabs from the editor source (regex; editor.js needs a browser to import).
const editorSrc=readFileSync(join(src,'app','editor.js'),'utf8')
const validTabMatch=editorSrc.match(/const validTab=([^\n]+)/)
const engineTabs={validTab:validTabMatch?validTabMatch[1]:null,lists:{}}
for(const [name,file] of [['epic','app/editor.js'],['genesis','genesis/controls.js'],['daz','daz/controls.js'],['glb','glb/controls.js']]){
  try{
    if(name==='epic'){
      const m=editorSrc.match(/\[('Body'[^\]]+)\]/g)
      engineTabs.lists.epic=m?m[0]:null
    }else{
      const mod=await import(pathToFileURL(join(src,file)).href)
      const key=name==='genesis'?'GENESIS_TABS':name==='daz'?'DAZ_TABS':'GLB_TABS'
      engineTabs.lists[name]=mod[key]??null
    }
  }catch(error){engineTabs.lists[name]='unavailable: '+error.message}
}
const modelsSrc=readFileSync(join(src,'app','models.js'),'utf8')
const storageSrc=readFileSync(join(src,'app','storage.js'),'utf8')
const quoteClass='['+String.fromCharCode(39)+String.fromCharCode(34)+']'
const engineCheckRe=id=>new RegExp('===\\s*'+quoteClass+id+quoteClass,'g')
const stateSubtrees={}
for(const id of engines){
  stateSubtrees[id]={
    stateRefs:(modelsSrc.match(new RegExp('state\\.'+id+'\\b','g'))||[]).length,
    engineChecks:(modelsSrc.match(engineCheckRe(id))||[]).length,
    storageChecks:(storageSrc.match(engineCheckRe(id))||[]).length
  }
}
const studioPresets=readFileSync(join(src,'app','studio-presets.js'),'utf8')
const enginesDecl=studioPresets.match(/export const engines=\{[^}]*\}/)

// Automation protocol (pure zod ESM, importable in Node).
const protocol=await import(pathToFileURL(join(src,'automation','protocol.js')).href)
const commands=Object.entries(protocol.commands).map(([name,def])=>({
  name,handler:def.handler??null,readOnly:!!def.readOnly,
  description:def.description??'',inputKeys:Object.keys(def.inputSchema?.shape??{})
}))
const byGroup={}
for(const c of commands){const g=c.handler??'root';byGroup[g]=(byGroup[g]||0)+1}
const automation={total:commands.length,readOnly:commands.filter(c=>c.readOnly).length,byGroup,commands}

// MCP surface (tools are built from the same protocol + two pairing tools; scan source for prompts/resources).
const mcpDir=join(root,'mcp')
const mcpSource=readFileSync(join(mcpDir,'server.mjs'),'utf8')
const promptNames=[...mcpSource.matchAll(/name:\s*'([^']+)'/g)].map(m=>m[1])
const resourceNames=[...mcpSource.matchAll(/uri:\s*'([^']+)'/g)].map(m=>m[1])
const skillsDir=join(root,'skills')
const skills=readdirSync(skillsDir).filter(n=>statSync(join(skillsDir,n)).isDirectory()).map(name=>({
  name,files:walk(join(skillsDir,name)).map(f=>rel(f.full).slice(('skills/'+name+'/').length))
}))
const qaDir=join(root,'scripts','qa')
const qaScripts=readdirSync(qaDir).filter(n=>n.endsWith('.mjs')).sort()
const tests=walk(join(root,'tests')).filter(f=>f.full.endsWith('.test.mjs'))
const testsByDir={}
for(const t of tests){const top=rel(t.full).split('/')[1]??'root';testsByDir[top]=(testsByDir[top]||0)+1}

const report={
  schema:'humanoit.unification-inventory/1',
  generatedAt:new Date().toISOString(),
  repo:{branch:git(['rev-parse','--abbrev-ref','HEAD']),commit:git(['rev-parse','HEAD']),upstreamMain:git(['rev-parse','origin/main'])},
  versions:{humanoit:pkg.version,node:process.version,react:pkg.dependencies?.react,three:pkg.dependencies?.three,zod:pkg.dependencies?.zod,vite:pkg.devDependencies?.vite},
  enginesDeclared:enginesDecl?enginesDecl[0]:null,
  engineLiteralSummary,engineDirs:engineDirSummary,providerFiles,engineTabs,stateSubtrees,
  automation,mcp:{toolSources:['pair','catalog.tools'],promptNames:[...new Set(promptNames)],resourceNames:[...new Set(resourceNames)],serverLines:lines(join(mcpDir,'server.mjs'))},
  skills,qa:{count:qaScripts.length,scripts:qaScripts},tests:{total:tests.length,byDir:testsByDir}
}
const outIndex=process.argv.indexOf('--out')
if(outIndex>=0){
  const out=resolve(process.cwd(),process.argv[outIndex+1])
  mkdirSync(dirname(out),{recursive:true})
  writeFileSync(out,JSON.stringify(report,null,2)+'\n')
  console.log('wrote',out)
}else{
  console.log(JSON.stringify(report,null,2))
}
