#!/usr/bin/env node
// Unification bake-off harness (U0/U1) — same fixtures, same capture rig,
// one weighted scorecard per layer. See _ops/roadmaps/human-unification-buildout.md §3.4.
//
//   node scripts/qa/unification-bakeoff.mjs --template <scorecard.json>
//   node scripts/qa/unification-bakeoff.mjs --captures [--only body_face] [--out <proofRoot>]
//   node scripts/qa/unification-bakeoff.mjs --scorecard <scorecard.json> --report <prefix>
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'

const here=dirname(fileURLToPath(import.meta.url))
const args=process.argv.slice(2)
const opt=(name,fallback)=>{const i=args.indexOf('--'+name);return i>=0?(args[i+1]??true):fallback}
const flag=name=>args.includes('--'+name)
const tasks=JSON.parse(await readFile(resolve(opt('tasks',join(here,'unification-bakeoff-tasks.json'))),'utf8'))
const captureScript=join(here,'unification-capture.mjs')
const sha=text=>text?String(text):''

function template(){
  return {schema:'humanoit.bakeoff-scorecard/1',date:new Date().toISOString().slice(0,10),tasks:tasks.schema,
    criteria:tasks.criteria,killCriteria:tasks.killCriteria,
    layers:tasks.layers.map(layer=>({id:layer.id,title:layer.title,candidates:layer.candidates.map(c=>({
      id:c.id,name:c.name,licence:c.licence,source:c.source??null,
      scores:Object.fromEntries(tasks.criteria.map(k=>[k.id,null])),
      kill:false,killReason:'',notes:'',evidence:'',captures:[]
    }))}))}
}
function weighted(scores){
  const values=tasks.criteria.map(k=>scores?.[k.id])
  if(values.some(v=>typeof v!=='number'||v<0||v>5))return null
  return +(values.reduce((sum,v,i)=>sum+v*tasks.criteria[i].weight,0)/5).toFixed(2)
}
function render(scorecard){
  const lines=['# Stack bake-off scorecard','',
    '**Criteria (weights):** '+tasks.criteria.map(c=>c.label+' '+c.weight+'%').join(', ')+'.',
    '**Scale:** 0–5 per criterion. **Kill criteria:** '+tasks.killCriteria.join('; ')+'.','']
  for(const layer of scorecard.layers){
    lines.push('## '+layer.title+' ('+layer.id+')','',
      '| Candidate | Licence | '+tasks.criteria.map(c=>c.id).join(' | ')+' | Weighted | Kill | Evidence |',
      '| --- | --- | '+tasks.criteria.map(()=>'---:').join(' | ')+' | ---: | --- | --- |')
    const ranked=[...layer.candidates].map(c=>({c,total:c.kill?-1:weighted(c.scores)})).sort((a,b)=>(b.total??-1)-(a.total??-1))
    for(const {c,total} of ranked){
      lines.push('| '+c.name+' | '+c.licence+' | '+tasks.criteria.map(k=>c.scores?.[k.id]??'·').join(' | ')+' | '+(total===null?'·':total<0?'killed':total)+' | '+(c.kill?'**killed** '+(c.killReason||''):'no')+' | '+sha(c.evidence||c.captures?.join(', '))+' |')
    }
    const scored=ranked.filter(r=>r.total!==null&&r.total>=0)
    if(scored.length){lines.push('','**Ranking:** '+scored.map((r,i)=>(i+1)+'. '+r.c.name+' ('+r.total+')').join(' · '))}
    lines.push('')
  }
  return lines.join('\n')
}

if(flag('template')||flag('init')){
  const out=resolve(String(opt('template',opt('init','bakeoff-scorecard.json'))))
  await writeFile(out,JSON.stringify(template(),null,2)+'\n')
  console.log('wrote template',out)
  process.exit(0)
}
if(flag('captures')){
  const only=opt('only',null)
  const outRoot=opt('out',undefined)
  const results=[]
  for(const layer of tasks.layers){
    if(only&&layer.id!==only)continue
    for(const c of layer.candidates){
      if(!c.capture)continue
      const tag='bakeoff-'+layer.id+'-'+c.id
      const argv=[captureScript,'--tag',tag,'--engine',c.capture.engine,'--preset',c.capture.preset,'--sizes','1k','--views',(c.capture.views??['full','threeQuarter','head','eyes','mouth']).join(','),'--access',c.capture.access??'open','--licence',c.capture.licence??c.licence]
      if(outRoot)argv.push('--out',String(outRoot))
      try{
        const log=execFileSync(process.execPath,argv,{encoding:'utf8',timeout:900000})
        results.push({layer:layer.id,candidate:c.id,ok:true,log:log.trim().split(/\r?\n/).slice(-2)})
        console.log('captured',tag)
      }catch(error){
        results.push({layer:layer.id,candidate:c.id,ok:false,error:String(error.message).slice(0,500)})
        console.error('failed',tag,String(error.message).slice(0,300))
      }
    }
  }
  if(opt('out-json',false))await writeFile(resolve(String(opt('out-json'))),JSON.stringify({schema:'humanoit.bakeoff-captures/1',results},null,2)+'\n')
  console.log(JSON.stringify({captured:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length}))
  process.exit(results.some(r=>!r.ok)?1:0)
}
if(flag('scorecard')){
  const scorecard=JSON.parse(await readFile(resolve(String(opt('scorecard'))),'utf8'))
  const md=render(scorecard)
  console.log(md)
  if(opt('report',false)){
    const prefix=resolve(String(opt('report')))
    await mkdir(dirname(prefix),{recursive:true})
    await writeFile(prefix+'.md',md+'\n')
    await writeFile(prefix+'.json',JSON.stringify(scorecard,null,2)+'\n')
  }
  process.exit(0)
}
console.log('usage: --template <json> | --captures [--only layer] | --scorecard <json> [--report prefix]')
