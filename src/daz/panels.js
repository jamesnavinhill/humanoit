// DAZ Studio bridge panels in Humanoit's native tool-panel components:
// exported morph targets (body proportions/shapes and FACS units), skin grade
// and studio scene controls.
import {button,button as btn,div,info,section,select,slider,span,titleRow,toggle,pressed,attr} from '../app/ui.js'
import {dazMorphInfo} from './controls.js'
import {dazCharacter} from './library.js'

const chip=(label,active,action,extra='')=>pressed(btn(label,action,'','chip',extra),active)
const chipRow=(label,buttons)=>attr(div('chip-grid',...buttons),{role:'group','aria-label':label})
const row=(label,field)=>div('line',span('line-label',label),field)
const groupBy=(items,key='group')=>{const out={};for(const item of items)(out[item[key]]??=[]).push(item);return out}

function availableMorphs(ctx){
  const info=dazCharacter(ctx.s.daz?.character)
  if(Array.isArray(info?.morphs)&&info.morphs.length)return info.morphs.map(item=>item.name||item).filter(name=>typeof name==='string')
  return (ctx.stage?.figure?.morphNames||[]).slice()
}
const infos=ctx=>availableMorphs(ctx).map(dazMorphInfo)
const BODY_GROUPS=['Proportion','Body shape','Head','Other']

function bodyPanel(ctx){
  const panel=div('param-body')
  const g=()=>ctx.s.daz
  const specs=infos(ctx).filter(spec=>spec.group!=='Expression')
  panel.append(div('pad stack',titleRow('Morphs',button('Reset body',()=>ctx.edit(s=>{
    for(const name of Object.keys(s.daz.morphs))if(dazMorphInfo(name).group!=='Expression')delete s.daz.morphs[name]
  },'commit',{panel:true}),'RotateCcw','link'))))
  if(!specs.length){
    panel.append(div('pad',info(g().character?'This character has no body morphs exported.':'No DAZ bridge character is selected.')))
    return panel
  }
  const grouped=groupBy(specs)
  for(const group of BODY_GROUPS){
    if(!grouped[group])continue
    const rows=grouped[group].map(spec=>{
      const control={id:'daz-morph-'+spec.key,label:spec.label,unit:'',step:0.05,min:0,max:1}
      return slider(ctx,control,()=>Number(g().morphs[spec.key])||0,(value,phase)=>ctx.edit(s=>{
        const number=Number(value)||0
        if(number<0.0005)delete s.daz.morphs[spec.key]
        else s.daz.morphs[spec.key]=number
      },phase),{places:2})
    })
    panel.append(section(ctx,group,rows,true))
  }
  return panel
}

function facePanel(ctx){
  const specs=infos(ctx).filter(spec=>spec.group==='Expression')
  const ui=ctx.dazUi??={}
  if(!ui.face||!specs.some(spec=>spec.key===ui.face))ui.face=specs[0]?.key||''
  const panel=div('param-body')
  const g=()=>ctx.s.daz
  panel.append(div('pad stack',titleRow('Expression',button('Reset expression',()=>ctx.edit(s=>{
    for(const name of Object.keys(s.daz.morphs))if(dazMorphInfo(name).group==='Expression')delete s.daz.morphs[name]
  },'commit',{panel:true}),'RotateCcw','link'))))
  if(!specs.length){
    panel.append(div('pad',info(g().character?'This character has no expression morphs exported.':'No DAZ bridge character is selected.')))
    return panel
  }
  panel.append(div('pad stack',select('Expression parameter',specs.map(spec=>[spec.key,spec.label]),ui.face,value=>{
    ui.face=value;ctx.panel(true)
  },'fill')))
  const current=specs.find(spec=>spec.key===ui.face)||specs[0]
  panel.append(section(ctx,'Strength',[
    slider(ctx,{id:'daz-expression',label:current.label,unit:'',step:0.05,min:0,max:1},
      ()=>Number(g().morphs[current.key])||0,(value,phase)=>ctx.edit(s=>{
        const number=Number(value)||0
        if(number<0.0005)delete s.daz.morphs[current.key]
        else s.daz.morphs[current.key]=number
      },phase),{places:2}),
  ],true))
  const active=Object.entries(g().morphs).filter(([name,value])=>dazMorphInfo(name).group==='Expression'&&Number(value)>1e-4)
  panel.append(section(ctx,'Active expressions ('+active.length+')',[
    active.length?chipRow('Active expressions',active.map(([name,value])=>chip(dazMorphInfo(name).label+' '+Number(value).toFixed(2),ui.face===name,()=>{ui.face=name;ctx.panel(true)}))):info('No expression parameters are set.'),
  ],true))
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
  const g=()=>ctx.s.daz
  const look=()=>g().look.skin
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Skin',button('Reset skin',()=>ctx.edit(s=>{s.daz.look.skin={tone:0,warmth:0,saturation:1,gloss:1}},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Tone presets',[
    chipRow('Skin tone',SKIN_PRESETS.map(preset=>chip(preset.label,
      Math.abs(look().tone-preset.tone)<1e-6&&Math.abs(look().warmth-preset.warmth)<1e-6&&Math.abs(look().saturation-preset.saturation)<1e-6,
      ()=>ctx.edit(s=>{Object.assign(s.daz.look.skin,{tone:preset.tone,warmth:preset.warmth,saturation:preset.saturation})},'commit',{panel:true})))),
  ],true))
  panel.append(section(ctx,'Skin grade',[
    slider(ctx,{id:'daz-skin-tone',label:'Tone',unit:'',step:0.01,min:-0.4,max:0.5},()=>look().tone,(value,phase)=>ctx.edit(s=>{s.daz.look.skin.tone=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'daz-skin-warmth',label:'Warmth',unit:'',step:0.01,min:-0.2,max:0.25},()=>look().warmth,(value,phase)=>ctx.edit(s=>{s.daz.look.skin.warmth=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'daz-skin-sat',label:'Saturation',unit:'',step:0.01,min:0.5,max:1.5},()=>look().saturation,(value,phase)=>ctx.edit(s=>{s.daz.look.skin.saturation=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'daz-skin-gloss',label:'Gloss',unit:'x',step:0.01,min:0.5,max:1.6},()=>look().gloss,(value,phase)=>ctx.edit(s=>{s.daz.look.skin.gloss=Number(value)||1},phase),{places:2}),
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

export function dazPanel(ctx){
  if(ctx.tab==='Body')return bodyPanel(ctx)
  if(ctx.tab==='Face')return facePanel(ctx)
  if(ctx.tab==='Style')return ctx.sub==='Scene'?scenePanel(ctx):skinPanel(ctx)
  return div('pad',info(''))
}
