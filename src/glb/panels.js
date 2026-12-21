// Local GLB character panels in Humanoit's native tool-panel components:
// manifest-driven morph controls, skin grade, studio scene controls and
// embedded clip playback.
import {button,button as btn,div,info,section,select,slider,span,titleRow,toggle,pressed,attr} from '../app/ui.js'
import {glbCharacter} from './library.js'

const chip=(label,active,action,extra='')=>pressed(btn(label,action,'','chip',extra),active)
const chipRow=(label,buttons)=>attr(div('chip-grid',...buttons),{role:'group','aria-label':label})
const row=(label,field)=>div('line',span('line-label',label),field)
const groupBy=(items,key='group')=>{const out={};for(const item of items)(out[item[key]]??=[]).push(item);return out}

function morphSpecs(ctx,group){
  const record=glbCharacter(ctx.s.glb?.character)
  const list=Array.isArray(record?.morphs)?record.morphs:[]
  return list.filter(item=>item.group===group)
}
function identityGroup(name){
  const match=name.match(/^GNM_Identity_(head|teeth|eyes)_/)
  return match?match[1][0].toUpperCase()+match[1].slice(1):'Other'
}
const pretty=(name,label)=>label||name.replace(/^GNM_Identity_/,'').replace(/^GNM_tongue_/,'').replace(/^GNM_/,'').replaceAll('_',' ')

function bodyPanel(ctx){
  const specs=morphSpecs(ctx,'Body')
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Morphs',button('Reset body',()=>ctx.edit(s=>{
    delete s.glb.morphs
  },'commit',{panel:true}),'RotateCcw','link'))))
  if(!specs.length){
    panel.append(div('pad',info('This character has no body morphs exported.')))
    return panel
  }
  const g=()=>ctx.s.glb
  const rows=specs.map(spec=>slider(ctx,{id:'glb-morph-'+spec.name,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
    ()=>Number(g().morphs[spec.name])||0,(value,phase)=>ctx.edit(s=>{
      const number=Number(value)||0
      if(Math.abs(number)<0.0005)delete s.glb.morphs[spec.name]
      else s.glb.morphs[spec.name]=number
    },phase),{places:2}))
  panel.append(section(ctx,'Body',rows,true))
  return panel
}

function identityPanel(ctx){
  const specs=morphSpecs(ctx,'Identity')
  const ui=ctx.glbUi??={}
  const names=specs.map(item=>item.name)
  if(!ui.identity||!names.includes(ui.identity))ui.identity=names[0]||''
  const groups=[...new Set(names.map(identityGroup))]
  if(!ui.identityGroup||!groups.includes(ui.identityGroup))ui.identityGroup=identityGroup(ui.identity)||groups[0]||'Head'
  const panel=div('param-body')
  const g=()=>ctx.s.glb
  const active=()=>Object.entries(g().morphs).filter(([name,value])=>specs.some(spec=>spec.name===name)&&Math.abs(value)>1e-6)
  panel.append(div('pad stack',titleRow('Identity',button('Reset identity',()=>ctx.edit(s=>{
    for(const spec of specs)delete s.glb.morphs[spec.name]
  },'commit',{panel:true}),'RotateCcw','link'))))
  if(!specs.length){
    panel.append(div('pad',info('This character has no identity morphs.')))
    return panel
  }
  panel.append(chipRow('Identity group',groups.map(group=>chip(group,ui.identityGroup===group,()=>{
    ui.identityGroup=group
    const first=specs.find(spec=>identityGroup(spec.name)===group)
    if(first)ui.identity=first.name
    ctx.panel(true)
  }))))
  const inGroup=specs.filter(spec=>identityGroup(spec.name)===ui.identityGroup)
  panel.append(div('pad',select('Identity parameter',inGroup.map(spec=>[spec.name,pretty(spec.name,spec.label)]),ui.identity,value=>{ui.identity=value;ctx.panel(true)},'fill')))
  const current=specs.find(spec=>spec.name===ui.identity)||inGroup[0]
  if(current){
    panel.append(section(ctx,'Strength',[
      slider(ctx,{id:'glb-identity',label:pretty(current.name,current.label),unit:'',step:current.step,min:current.min,max:current.max},
        ()=>Number(g().morphs[current.name])||0,(value,phase)=>ctx.edit(s=>{
          const map=s.glb.morphs
          if(Math.abs(value)<1e-6)delete map[current.name];else map[current.name]=value
        },phase),{places:2}),
    ],true))
  }
  const rows=active().map(([name,value])=>chip(pretty(name)+' '+Number(value).toFixed(2),ui.identity===name,()=>{ui.identity=name;ctx.panel(true)}))
  panel.append(section(ctx,'Active identity ('+active().length+')',[
    rows.length?chipRow('Active identity',rows):info('No identity parameters are set.'),
  ],true))
  return panel
}

function expressionPanel(ctx){
  const exprList=morphSpecs(ctx,'Expression')
  const tongueList=morphSpecs(ctx,'Tongue')
  const ui=ctx.glbUi??={}
  const names=exprList.map(item=>item.name)
  if(!ui.expression||!names.includes(ui.expression))ui.expression=names[0]||''
  const panel=div('param-body')
  const g=()=>ctx.s.glb
  panel.append(div('pad stack',titleRow('Expressions',button('Reset expression',()=>ctx.edit(s=>{
    for(const spec of [...exprList,...tongueList])delete s.glb.morphs[spec.name]
  },'commit',{panel:true}),'RotateCcw','link'))))
  if(!exprList.length&&!tongueList.length){
    panel.append(div('pad',info('This character has no expression morphs.')))
    return panel
  }
  if(exprList.length){
    panel.append(section(ctx,'Expression',[
      select('Expression parameter',exprList.map(spec=>[spec.name,pretty(spec.name,spec.label)]),ui.expression,value=>{ui.expression=value;ctx.panel(true)},'fill'),
      slider(ctx,{id:'glb-expression',label:pretty(ui.expression,exprList.find(spec=>spec.name===ui.expression)?.label),unit:'',step:0.05,min:-3,max:3},
        ()=>Number(g().morphs[ui.expression])||0,(value,phase)=>ctx.edit(s=>{
          const map=s.glb.morphs
          if(Math.abs(value)<1e-6)delete map[ui.expression];else map[ui.expression]=value
        },phase),{places:2}),
    ],true))
  }
  const active=Object.entries(g().morphs).filter(([name,value])=>exprList.some(spec=>spec.name===name)&&Math.abs(value)>1e-6)
  if(exprList.length)panel.append(section(ctx,'Active expressions ('+active.length+')',[
    active.length?chipRow('Active expressions',active.map(([name,value])=>chip(pretty(name)+' '+Number(value).toFixed(2),ui.expression===name,()=>{ui.expression=name;ctx.panel(true)}))):info('No expressions are set.'),
  ],true))
  if(tongueList.length)panel.append(section(ctx,'Tongue',tongueList.map(spec=>slider(ctx,{id:'glb-'+spec.name,label:pretty(spec.name,spec.label),unit:'',step:spec.step,min:spec.min,max:spec.max},
    ()=>Number(g().morphs[spec.name])||0,(value,phase)=>ctx.edit(s=>{
      const map=s.glb.morphs
      if(value<1e-6)delete map[spec.name];else map[spec.name]=value
    },phase),{places:2})),true))
  return panel
}

const SKIN_PRESETS=[
  {label:'Neutral',tone:0,warmth:0,saturation:1},
  {label:'Fair',tone:-0.14,warmth:0.05,saturation:1},
  {label:'Warm',tone:-0.04,warmth:0.10,saturation:1.08},
  {label:'Tan',tone:0.14,warmth:0.08,saturation:1.05},
  {label:'Deep',tone:0.32,warmth:0.06,saturation:1.05},
]
function skinPanel(ctx){
  const g=()=>ctx.s.glb
  const look=()=>g().look.skin
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Skin',button('Reset skin',()=>ctx.edit(s=>{s.glb.look.skin={tone:0,warmth:0,saturation:1,gloss:1}},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Tone presets',[
    chipRow('Skin tone',SKIN_PRESETS.map(preset=>chip(preset.label,
      Math.abs(look().tone-preset.tone)<1e-6&&Math.abs(look().warmth-preset.warmth)<1e-6&&Math.abs(look().saturation-preset.saturation)<1e-6,
      ()=>ctx.edit(s=>{Object.assign(s.glb.look.skin,{tone:preset.tone,warmth:preset.warmth,saturation:preset.saturation})},'commit',{panel:true})))),
  ],true))
  panel.append(section(ctx,'Skin grade',[
    slider(ctx,{id:'glb-skin-tone',label:'Tone',unit:'',step:0.01,min:-0.4,max:0.5},()=>look().tone,(value,phase)=>ctx.edit(s=>{s.glb.look.skin.tone=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'glb-skin-warmth',label:'Warmth',unit:'',step:0.01,min:-0.2,max:0.25},()=>look().warmth,(value,phase)=>ctx.edit(s=>{s.glb.look.skin.warmth=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'glb-skin-sat',label:'Saturation',unit:'',step:0.01,min:0.5,max:1.5},()=>look().saturation,(value,phase)=>ctx.edit(s=>{s.glb.look.skin.saturation=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'glb-skin-gloss',label:'Gloss',unit:'x',step:0.01,min:0.5,max:1.6},()=>look().gloss,(value,phase)=>ctx.edit(s=>{s.glb.look.skin.gloss=Number(value)||1},phase),{places:2}),
  ],true))
  return panel
}
const LIGHTS=[['nocturne','Nocturne'],['daylight','Daylight'],['sand','Sienna'],['graphite','Carbon'],['softbox','Softbox']]
function scenePanel(ctx){
  const look=()=>ctx.s.look
  const panel=div('param-body')
  panel.append(section(ctx,'Studio',[
    select('Light',LIGHTS,LIGHTS.some(([id])=>id===look().light)?look().light:'nocturne',value=>ctx.edit(s=>{s.look.light=value},'commit',{panel:true}),'fill'),
    row('Wireframe',toggle('Wireframe',look().shade==='wire',on=>ctx.edit(s=>{s.look.shade=on?'wire':'studio'},'commit',{panel:true}))),
    row('Floor shadow',toggle('Floor shadow',look().floor!==false,on=>ctx.edit(s=>{s.look.floor=on},'commit',{panel:true}))),
  ],true))
  return panel
}

function motionPanel(ctx){
  const record=glbCharacter(ctx.s.glb?.character)
  const clips=(record?.clips?.length?record.clips.map(item=>item.name):(ctx.stage?.figure?.clips||[]))
  const panel=div('param-body')
  const g=()=>ctx.s.glb
  const currentClip=()=>g().motion.clip||ctx.stage?.figure?.currentClip||clips[0]||''
  if(!clips.length){
    panel.append(div('pad',info('This character carries no embedded animation clips.')))
    return panel
  }
  const playing=!!g().motion.playing
  panel.append(div('pad stack',titleRow('Motion',button('Rest pose',()=>ctx.edit(s=>{
    s.glb.motion.playing=false
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Embedded clip',[
    select('Animation clip',clips.map(name=>[name,name]),currentClip(),value=>ctx.edit(s=>{s.glb.motion.clip=value},'commit',{panel:true}),'fill'),
    chipRow('Clip playback',[
      chip('Play',playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=clips[0];s.glb.motion.playing=true},'commit',{panel:true})),
      chip('Pause',!playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=clips[0];s.glb.motion.playing=false},'commit',{panel:true})),
    ]),
  ],true))
  return panel
}

export function glbPanel(ctx){
  if(ctx.tab==='Body')return bodyPanel(ctx)
  if(ctx.tab==='Face')return ctx.sub==='Expression'?expressionPanel(ctx):identityPanel(ctx)
  if(ctx.tab==='Style')return ctx.sub==='Scene'?scenePanel(ctx):skinPanel(ctx)
  if(ctx.tab==='Pose')return motionPanel(ctx)
  return div('pad',info(''))
}
