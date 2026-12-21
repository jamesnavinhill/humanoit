// Local GLB character panels in Humanoit's native tool-panel components:
// manifest-driven morphs, GNM identity/expression presets, iris/gaze, hair and
// brows/lashes, hands/feet shape and pose, skin/scene, garments and fabric dye,
// clip transport, secondary sway and animation library pages.
import {button,button as btn,colorPicker,div,h,info,section,select,slider,span,titleRow,toggle,pressed,attr} from '../app/ui.js'
import {glbCharacter} from './library.js'
import {
  GLB_EXPRESSION_PRESETS,GLB_CLOTHING_PALETTE,GLB_LIGHTS,GLB_SKIN_PRESETS,
} from './controls.js'
import {GLB_HAIR_COLORS,GLB_BROW_COLORS,LASH_TINTS} from './state.js'

const chip=(label,active,action,extra='')=>pressed(btn(label,action,'','chip',extra),active)
const chipRow=(label,buttons)=>attr(div('chip-grid',...buttons),{role:'group','aria-label':label})
const row=(label,field)=>div('line',span('line-label',label),field)
const groupBy=(items,key='group')=>{const out={};for(const item of items)(out[item[key]]??=[]).push(item);return out}
const prettyName=name=>String(name||'').replace(/^Cloth_/,'').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())

function recordOf(ctx){
  return glbCharacter(ctx.s.glb?.character)||ctx.stage?.figure?.characterInfo||null
}
function morphSpecs(ctx,group){
  const record=recordOf(ctx)
  const list=Array.isArray(record?.morphs)?record.morphs:[]
  return list.filter(item=>item.group===group)
}
function identityGroup(name){
  const match=name.match(/^GNM_Identity_(head|teeth|eyes)_/)
  return match?match[1][0].toUpperCase()+match[1].slice(1):'Other'
}
const pretty=(name,label)=>label||name.replace(/^GNM_Identity_/,'').replace(/^GNM_tongue_/,'').replace(/^GNM_/,'').replaceAll('_',' ')

// --- Body ------------------------------------------------------------------
function bodyPanel(ctx){
  const specs=morphSpecs(ctx,'Body')
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Morphs',button('Reset body',()=>ctx.edit(s=>{
    for(const spec of specs)delete s.glb.morphs[spec.name]
  },'commit',{panel:true}),'RotateCcw','link'))))
  if(!specs.length){
    panel.append(div('pad',info('This character carries no body morph targets. Its authored body, skeleton and weights are used as exported.')))
    return panel
  }
  const g=()=>ctx.s.glb
  const rows=specs.map(spec=>slider(ctx,{id:'glb-morph-'+spec.name,label:spec.label||pretty(spec.name),unit:'',step:spec.step,min:spec.min,max:spec.max},
    ()=>Number(g().morphs[spec.name])||0,(value,phase)=>ctx.edit(s=>{
      const number=Number(value)||0
      if(Math.abs(number)<0.0005)delete s.glb.morphs[spec.name]
      else s.glb.morphs[spec.name]=number
    },phase),{places:2}))
  panel.append(section(ctx,'Body',rows,true))
  return panel
}

// --- Face ------------------------------------------------------------------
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
    panel.append(div('pad',info('This character has no GNM identity morph targets. Choose a GNM variant for fitted face controls.')))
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
  const available=new Set(names)
  const panel=div('param-body')
  const g=()=>ctx.s.glb
  const resetExpression=()=>ctx.edit(s=>{
    for(const spec of [...exprList,...tongueList])delete s.glb.morphs[spec.name]
    s.glb.face.expressionChip='Neutral'
  },'commit',{panel:true})
  panel.append(div('pad stack',titleRow('Expressions',button('Reset expression',resetExpression,'RotateCcw','link'))))
  if(!exprList.length&&!tongueList.length){
    panel.append(div('pad',info('This character has no expression morph targets.')))
    return panel
  }
  if(exprList.length){
    panel.append(section(ctx,'Expression presets',[
      chipRow('Expression presets',Object.keys(GLB_EXPRESSION_PRESETS).map(name=>chip(name,g().face.expressionChip===name,()=>ctx.edit(s=>{
        for(const key of names)delete s.glb.morphs[key]
        const preset=GLB_EXPRESSION_PRESETS[name]||{}
        for(const [key,value] of Object.entries(preset))if(available.has(key))s.glb.morphs[key]=value
        s.glb.face.expressionChip=name
      },'commit',{panel:true})))),
    ],true))
    panel.append(section(ctx,'GNM expression',[
      select('Expression parameter',exprList.map(spec=>[spec.name,pretty(spec.name,spec.label)]),ui.expression,value=>{ui.expression=value;ctx.panel(true)},'fill'),
      slider(ctx,{id:'glb-expression',label:pretty(ui.expression,exprList.find(spec=>spec.name===ui.expression)?.label),unit:'',step:0.05,min:-3,max:3},
        ()=>Number(g().morphs[ui.expression])||0,(value,phase)=>ctx.edit(s=>{
          const map=s.glb.morphs
          if(Math.abs(value)<1e-6)delete map[ui.expression];else map[ui.expression]=value
        },phase),{places:2}),
    ],true))
  }
  const active=Object.entries(g().morphs).filter(([name,value])=>available.has(name)&&Math.abs(value)>1e-6)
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

// --- Eyes ------------------------------------------------------------------
function eyesPanel(ctx){
  const g=()=>ctx.s.glb
  const look=()=>g().look.eye
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Iris',button('Reset eyes',()=>ctx.edit(s=>{
    s.glb.look.eye={hue:0,pupil:1,wetness:0.5,lash:'Black'}
    s.glb.face.gaze={yaw:0,pitch:0}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Authored iris map',[
    info('The character keeps its authored iris albedo, emissive cornea and wetness shells; the controls below grade them at runtime.'),
  ],true))
  panel.append(section(ctx,'Eye look',[
    slider(ctx,{id:'glb-iris-hue',label:'Iris hue',unit:'deg',step:5,min:-180,max:180},()=>look().hue,(value,phase)=>ctx.edit(s=>{s.glb.look.eye.hue=Number(value)||0},phase),{places:0}),
    slider(ctx,{id:'glb-pupil',label:'Pupil',unit:'x',step:0.05,min:1,max:2},()=>look().pupil,(value,phase)=>ctx.edit(s=>{s.glb.look.eye.pupil=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'glb-wetness',label:'Wetness',unit:'',step:0.05,min:0,max:1},()=>look().wetness,(value,phase)=>ctx.edit(s=>{s.glb.look.eye.wetness=Number(value)||0},phase),{places:2}),
    chipRow('Lash tint',LASH_TINTS.map(name=>chip(name,look().lash===name,()=>ctx.edit(s=>{s.glb.look.eye.lash=name},'commit',{panel:true})))),
  ],true))
  return panel
}
function gazePanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Gaze',button('Center gaze',()=>ctx.edit(s=>{s.glb.face.gaze={yaw:0,pitch:0}},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Eye direction',[
    slider(ctx,{id:'glb-gaze-yaw',label:'Gaze H',unit:'deg',step:1,min:-35,max:35},()=>g().face.gaze.yaw,(value,phase)=>ctx.edit(s=>{s.glb.face.gaze.yaw=Number(value)||0},phase),{places:0}),
    slider(ctx,{id:'glb-gaze-pitch',label:'Gaze V',unit:'deg',step:1,min:-30,max:30},()=>g().face.gaze.pitch,(value,phase)=>ctx.edit(s=>{s.glb.face.gaze.pitch=Number(value)||0},phase),{places:0}),
  ],true))
  return panel
}

// --- Hair ------------------------------------------------------------------
function hairParts(ctx){
  const live=ctx.stage?.figure?.hairPartNames
  const names=Array.isArray(live)&&live.length?live.filter(name=>/^Hair/i.test(name)):[]
  if(names.length)return names
  return []
}
function hairPanel(ctx){
  const g=()=>ctx.s.glb
  const parts=hairParts(ctx)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Hair',button('Reset hair',()=>ctx.edit(s=>{
    s.glb.hair={on:true,parts:{},lashes:true,brows:true,color:'#ffffff',browColor:'#000000',gloss:1}
  },'commit',{panel:true}),'RotateCcw','link'))))
  const visibility=[
    chip('On',g().hair.on,()=>ctx.edit(s=>{s.glb.hair.on=true},'commit',{panel:true})),
    chip('Off',!g().hair.on,()=>ctx.edit(s=>{s.glb.hair.on=false},'commit',{panel:true})),
  ]
  const hairRows=[chipRow('Hair visibility',visibility)]
  if(parts.length){
    hairRows.push(chipRow('Hair parts',parts.map(name=>chip(prettyName(name.replace(/^Hair_?/i,'')),g().hair.parts?.[name]!==false,()=>ctx.edit(s=>{
      if(s.glb.hair.parts?.[name]===false)delete s.glb.hair.parts[name]
      else s.glb.hair.parts[name]=false
    },'commit',{panel:true})))))
  }else hairRows.push(info('Hair meshes are detected when the character loads.'))
  hairRows.push(colorPicker(ctx,'Hair colour',GLB_HAIR_COLORS.map(item=>item.hex),()=>g().hair.color,(hex,phase)=>ctx.edit(s=>{s.glb.hair.color=String(hex).toLowerCase()},phase)))
  panel.append(section(ctx,'Hairstyle',hairRows,true))
  panel.append(section(ctx,'Strand look',[
    slider(ctx,{id:'glb-hair-gloss',label:'Gloss',unit:'x',step:0.05,min:0.3,max:2},()=>g().hair.gloss,(value,phase)=>ctx.edit(s=>{s.glb.hair.gloss=Number(value)||1},phase),{places:2}),
  ],true))
  return panel
}
function browsLashesPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Brows & lashes',button('Reset brows & lashes',()=>ctx.edit(s=>{
    s.glb.hair.lashes=true;s.glb.hair.brows=true;s.glb.hair.browColor='#000000';s.glb.look.eye.lash='Black'
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Visibility',[
    row('Brows',toggle('Show brows',g().hair.brows!==false,on=>ctx.edit(s=>{s.glb.hair.brows=on},'commit',{panel:true}))),
    row('Lashes',toggle('Show lashes',g().hair.lashes!==false,on=>ctx.edit(s=>{s.glb.hair.lashes=on},'commit',{panel:true}))),
  ],true))
  panel.append(section(ctx,'Brow colour',[
    colorPicker(ctx,'Brow colour',GLB_BROW_COLORS.map(item=>item.hex),()=>g().hair.browColor,(hex,phase)=>ctx.edit(s=>{s.glb.hair.browColor=String(hex).toLowerCase()},phase)),
  ],true))
  panel.append(section(ctx,'Lash tint',[
    chipRow('Lash tint',LASH_TINTS.map(name=>chip(name,g().look.eye.lash===name,()=>ctx.edit(s=>{s.glb.look.eye.lash=name},'commit',{panel:true})))),
  ],true))
  return panel
}

// --- Hands & Feet ----------------------------------------------------------
function limbShapePanel(ctx,limb){
  const hands=limb==='hands'
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  const reset=()=>ctx.edit(s=>{
    s.glb.shape[limb]=1;s.glb.pose[hands?'fingers':'toes']=0
  },'commit',{panel:true})
  panel.append(div('pad stack',titleRow(hands?'Hands':'Feet',button('Reset '+(hands?'hands':'feet'),reset,'RotateCcw','link'))))
  panel.append(section(ctx,'Shape',[
    slider(ctx,{id:'glb-'+limb+'-size',label:(hands?'Hand':'Foot')+' size',unit:'x',step:0.01,min:0.5,max:1.5},
      ()=>g().shape[limb],(value,phase)=>ctx.edit(s=>{s.glb.shape[limb]=Number(value)||1},phase),{places:2}),
    info(hands?'Scales the hand and finger bones around the wrist.':'Scales the foot and toe bones around the ankle.'),
  ],true))
  return panel
}
function limbPosePanel(ctx,limb){
  const hands=limb==='hands'
  const key=hands?'fingers':'toes'
  const g=()=>ctx.s.glb
  const label=hands?'Fingers':'Toes'
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow(label+' pose',button('Reset '+label.toLowerCase(),()=>ctx.edit(s=>{
    s.glb.pose[key]=0
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,label+' curl',[
    chipRow('Quick curl',[
      chip('Relaxed',g().pose[key]===0,()=>ctx.edit(s=>{s.glb.pose[key]=0},'commit',{panel:true})),
      chip('Half',Math.abs(g().pose[key]-0.5)<1e-6,()=>ctx.edit(s=>{s.glb.pose[key]=0.5},'commit',{panel:true})),
      chip(hands?'Fist':'Curl',Math.abs(g().pose[key]-1)<1e-6,()=>ctx.edit(s=>{s.glb.pose[key]=1},'commit',{panel:true})),
    ]),
    slider(ctx,{id:'glb-'+key+'-curl',label:label+' curl',unit:'',step:0.01,min:0,max:1},
      ()=>g().pose[key],(value,phase)=>ctx.edit(s=>{s.glb.pose[key]=Number(value)||0},phase),{places:2}),
  ],true))
  return panel
}

// --- Style -----------------------------------------------------------------
function skinPanel(ctx){
  const g=()=>ctx.s.glb
  const look=()=>g().look.skin
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Skin',button('Reset skin',()=>ctx.edit(s=>{s.glb.look.skin={tone:0,warmth:0,saturation:1,gloss:1}},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Tone presets',[
    chipRow('Skin tone',GLB_SKIN_PRESETS.map(preset=>chip(preset.label,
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
function scenePanel(ctx){
  const look=()=>ctx.s.look
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Scene',button('Reset scene',()=>ctx.edit(s=>{s.look.light='nocturne';s.look.shade='studio';s.look.floor=true},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Studio',[
    select('Light',GLB_LIGHTS,GLB_LIGHTS.some(([id])=>id===look().light)?look().light:'nocturne',value=>ctx.edit(s=>{s.look.light=value},'commit',{panel:true}),'fill'),
    row('Wireframe',toggle('Wireframe',look().shade==='wire',on=>ctx.edit(s=>{s.look.shade=on?'wire':'studio'},'commit',{panel:true}))),
    row('Floor shadow',toggle('Floor shadow',look().floor!==false,on=>ctx.edit(s=>{s.look.floor=on},'commit',{panel:true}))),
  ],true))
  return panel
}

// --- Clothing --------------------------------------------------------------
function garmentDefs(ctx){
  const live=ctx.stage?.figure?.garments
  if(Array.isArray(live)&&live.length)return live
  const record=recordOf(ctx)
  return Array.isArray(record?.garments)?record.garments:[]
}
function clothingPanel(ctx){
  const g=()=>ctx.s.glb
  const defs=garmentDefs(ctx)
  const panel=div('param-body')
  const resetOutfit=()=>ctx.edit(s=>{
    s.glb.clothing={on:true,garments:{},colors:{}}
    s.glb.look.dye={color:'#ffffff',strength:0,target:'all',roughness:1}
  },'commit',{panel:true})
  panel.append(div('pad stack',titleRow('Outfit',button('Reset outfit',resetOutfit,'RotateCcw','link'))))
  panel.append(section(ctx,'Dress',[
    chipRow('Clothing',[
      chip('Dressed',g().clothing.on,()=>ctx.edit(s=>{s.glb.clothing.on=true},'commit',{panel:true})),
      chip('Base',!g().clothing.on,()=>ctx.edit(s=>{s.glb.clothing.on=false},'commit',{panel:true})),
    ]),
  ],true))
  if(!defs.length){
    panel.append(div('pad',info('This character carries no clothing meshes. Garments named Cloth_* are detected automatically when present.')))
    return panel
  }
  panel.append(section(ctx,'Garments',[
    chipRow('Garments',defs.map(def=>chip(def.name||def.id,g().clothing.garments?.[def.id]!==false,()=>ctx.edit(s=>{
      if(s.glb.clothing.garments?.[def.id]===false)delete s.glb.clothing.garments[def.id]
      else s.glb.clothing.garments[def.id]=false
    },'commit',{panel:true})))),
    info('Toggle any garment to dress or remove it; colors apply to its authored material slots.'),
  ],true))
  const palette=GLB_CLOTHING_PALETTE.map(item=>item.hex)
  const colorRows=[]
  for(const def of defs){
    for(const name of def.materials||[]){
      const read=()=>g().clothing.colors?.[name]||def.colors?.[name]||'#ffffff'
      colorRows.push(colorPicker(ctx,(def.name||def.id)+' '+prettyName(name)+' colour',palette,read,
        (hex,phase)=>ctx.edit(s=>{s.glb.clothing.colors[name]=String(hex).toLowerCase()},phase)))
    }
  }
  if(colorRows.length)panel.append(section(ctx,'Garment colour',colorRows,true))
  const dye=()=>g().look.dye
  const targets=[['all','All'],...defs.map(def=>[def.id,def.name||def.id])]
  panel.append(section(ctx,'Fabric',[
    select('Dye target',targets,dye().target,value=>ctx.edit(s=>{s.glb.look.dye.target=value},'commit',{panel:true}),'fill'),
    colorPicker(ctx,'Dye colour',palette,()=>dye().color,(hex,phase)=>ctx.edit(s=>{s.glb.look.dye.color=String(hex).toLowerCase()},phase)),
    slider(ctx,{id:'glb-dye-strength',label:'Dye strength',unit:'',step:0.05,min:0,max:1},()=>dye().strength,(value,phase)=>ctx.edit(s=>{s.glb.look.dye.strength=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'glb-fabric-rough',label:'Fabric roughness',unit:'x',step:0.05,min:0.45,max:1.4},()=>dye().roughness,(value,phase)=>ctx.edit(s=>{s.glb.look.dye.roughness=Number(value)||1},phase),{places:2}),
  ],true))
  return panel
}

// --- Pose / motion ---------------------------------------------------------
function clipInfos(ctx){
  const record=recordOf(ctx)
  const list=Array.isArray(record?.clips)&&record.clips.length?record.clips:[]
  if(list.length)return list
  const live=ctx.stage?.figure?.clips||[]
  return live.map(name=>({name,loop:true,duration:ctx.stage?.figure?.currentClip===name?ctx.stage?.figure?.clipDuration:0}))
}
function clipDuration(ctx,clip){
  const info=clipInfos(ctx).find(item=>item.name===clip)
  if(Number.isFinite(info?.duration)&&info.duration>0)return info.duration
  const figure=ctx.stage?.figure
  if(figure?.currentClip===clip&&Number.isFinite(figure?.clipDuration))return figure.clipDuration
  return 0
}
function currentClip(ctx){
  const clips=clipInfos(ctx).map(item=>item.name)
  const g=ctx.s.glb
  if(g.motion.clip&&clips.includes(g.motion.clip))return g.motion.clip
  const live=ctx.stage?.figure?.currentClip
  if(live&&clips.includes(live))return live
  return clips[0]||''
}
function posePreviewPanel(ctx){
  const g=()=>ctx.s.glb
  const clips=clipInfos(ctx)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Pose',button('Reset pose',()=>ctx.edit(s=>{
    s.glb.motion={clip:'',playing:false,speed:1,loop:true,time:0}
  },'commit',{panel:true}),'RotateCcw','link'))))
  if(!clips.length){
    panel.append(div('pad',info('This character carries no embedded animation clips.')))
    return panel
  }
  const active=currentClip(ctx)
  const playing=!!g().motion.playing
  panel.append(section(ctx,'Preview',[
    chipRow('Quick clips',clips.map(item=>chip(item.name,active===item.name&&(playing||g().motion.clip===item.name),()=>ctx.edit(s=>{s.glb.motion.clip=item.name;s.glb.motion.playing=true},'commit',{panel:true})))),
    chipRow('Playback',[
      chip('Play',playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=true},'commit',{panel:true})),
      chip('Pause',!playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=false},'commit',{panel:true})),
    ]),
    info(playing?'Playing '+active+'. Use Motion for speed, looping and scrubbing.':'Choose a clip or press Play. Use Motion for the full transport.'),
  ],true))
  return panel
}
function motionPanel(ctx){
  const g=()=>ctx.s.glb
  const clips=clipInfos(ctx)
  const panel=div('param-body')
  if(!clips.length){
    panel.append(div('pad',info('This character carries no embedded animation clips.')))
    return panel
  }
  const active=currentClip(ctx)
  const playing=!!g().motion.playing
  const duration=clipDuration(ctx,active)
  panel.append(div('pad stack',titleRow('Motion',button('Reset motion',()=>ctx.edit(s=>{
    s.glb.motion={clip:'',playing:false,speed:1,loop:true,time:0}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Clip',[
    select('Animation clip',clips.map(item=>[item.name,item.name]),active,value=>ctx.edit(s=>{s.glb.motion.clip=value;s.glb.motion.time=0},'commit',{panel:true}),'fill'),
    chipRow('Clip playback',[
      chip('Play',playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=true},'commit',{panel:true})),
      chip('Pause',!playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=false},'commit',{panel:true})),
      chip('Rest',!playing&&!g().motion.clip,()=>ctx.edit(s=>{s.glb.motion.clip='';s.glb.motion.playing=false;s.glb.motion.time=0},'commit',{panel:true})),
    ]),
    row('Loop',toggle('Loop clip',g().motion.loop!==false,on=>ctx.edit(s=>{s.glb.motion.loop=on},'commit',{panel:true}))),
  ],true))
  panel.append(section(ctx,'Transport',[
    slider(ctx,{id:'glb-motion-speed',label:'Speed',unit:'x',step:0.05,min:0.25,max:2.5},()=>g().motion.speed,(value,phase)=>ctx.edit(s=>{s.glb.motion.speed=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'glb-motion-time',label:'Time',unit:'s',step:0.01,min:0,max:Math.max(0.02,duration)},()=>g().motion.time,(value,phase)=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.time=Number(value)||0},phase),{places:2}),
    info(duration>0?(active+' - '+duration.toFixed(2)+' s'+(clips.find(item=>item.name===active)?.loop!==false?' - loop':' - one shot')):active),
  ],true))
  return panel
}
function skeletonPanel(ctx){
  const names=ctx.body?.jointNames||ctx.stage?.figure?.jointNames||[]
  const panel=div('param-body')
  const eyes=names.filter(name=>/eye/i.test(name)).slice(0,4)
  const roots=names.slice(0,1)
  panel.append(div('pad stack',titleRow('Skeleton',span('hint',names.length+' joints'))))
  panel.append(section(ctx,'Rig',[
    info('Authored skinned skeleton with '+names.length+' joints. Root: '+(roots[0]||'none')+(eyes.length?'. Eye bones: '+eyes.join(', ')+'.':'.')),
  ],true))
  if(names.length)panel.append(section(ctx,'Joints',[div('hint',names.join(', '))],false))
  return panel
}

// --- Dynamics --------------------------------------------------------------
function dynamicsPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Secondary motion',button('Reset dynamics',()=>ctx.edit(s=>{s.glb.dynamics={hairSway:0,clothSway:0}},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Secondary',[
    slider(ctx,{id:'glb-hair-sway',label:'Hair sway',unit:'',step:0.01,min:0,max:1},()=>g().dynamics.hairSway,(value,phase)=>ctx.edit(s=>{s.glb.dynamics.hairSway=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'glb-cloth-sway',label:'Cloth sway',unit:'',step:0.01,min:0,max:1},()=>g().dynamics.clothSway,(value,phase)=>ctx.edit(s=>{s.glb.dynamics.clothSway=Number(value)||0},phase),{places:2}),
    info('Procedural wind sway runs over the authored hair and garment meshes while the viewport is live.'),
  ],true))
  return panel
}

// --- Animation -------------------------------------------------------------
function animationPanel(ctx,sub){
  const panel=div('param-body')
  if(sub==='Voice')return div('param-body',div('pad stack',titleRow('Voice')),div('pad',info('Voice performance audio is not embedded in Local GLB characters. Embedded skeletal clips are available in the Library page.')))
  if(sub==='Contacts')return div('param-body',div('pad stack',titleRow('Contacts')),div('pad',info('Embedded Local GLB clips are authored in place with their own foot timing; no external contact solver is required.')))
  if(sub==='Bake')return div('param-body',div('pad stack',titleRow('Bake & export')),section(ctx,'Export',[
    button('Download project (.zip)',()=>ctx.downloadProject?.(),'Download','secondary fill'),
    button('Capture PNG',()=>ctx.capture?.(),'Camera','secondary fill'),
    info('Project archives keep the Local GLB engine state including morphs, hair, garments, colors and clip transport.'),
  ],true))
  // Library
  const g=()=>ctx.s.glb
  const clips=clipInfos(ctx)
  const active=currentClip(ctx)
  const playing=!!g().motion.playing
  panel.append(div('pad stack',titleRow('Animation',span('hint',clips.length+' embedded clip'+(clips.length===1?'':'s')))))
  if(!clips.length){panel.append(div('pad',info('This character carries no embedded animation clips.')));return panel}
  panel.append(section(ctx,'Library',[
    chipRow('Embedded clips',clips.map(item=>chip(item.name,active===item.name,()=>ctx.edit(s=>{s.glb.motion.clip=item.name;s.glb.motion.time=0;s.glb.motion.playing=true},'commit',{panel:true})))),
    chipRow('Playback',[
      chip('Play',playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=true},'commit',{panel:true})),
      chip('Pause',!playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=false},'commit',{panel:true})),
    ]),
    info("Clips play on the character's own rig; choose a clip above to start it."),
  ],true))
  panel.append(section(ctx,'Clips',clips.map(item=>{
    const duration=Number.isFinite(item.duration)&&item.duration>0?item.duration:clipDuration(ctx,item.name)
    return row(item.name,span('hint',(duration>0?duration.toFixed(2)+' s':'embedded')+(item.loop===false?' - one shot':' - loop')))
  }),true))
  return panel
}

export function glbPanel(ctx){
  const tab=ctx.tab,sub=ctx.sub
  if(tab==='Body')return bodyPanel(ctx)
  if(tab==='Face')return sub==='Expression'?expressionPanel(ctx):identityPanel(ctx)
  if(tab==='Eyes')return sub==='Gaze'?gazePanel(ctx):eyesPanel(ctx)
  if(tab==='Hair')return sub==='Brows & lashes'?browsLashesPanel(ctx):hairPanel(ctx)
  if(tab==='Hands')return sub==='Pose'?limbPosePanel(ctx,'hands'):limbShapePanel(ctx,'hands')
  if(tab==='Feet')return sub==='Pose'?limbPosePanel(ctx,'feet'):limbShapePanel(ctx,'feet')
  if(tab==='Style')return sub==='Scene'?scenePanel(ctx):skinPanel(ctx)
  if(tab==='Clothing')return clothingPanel(ctx)
  if(tab==='Pose')return sub==='Motion'?motionPanel(ctx):sub==='Skeleton'?skeletonPanel(ctx):posePreviewPanel(ctx)
  if(tab==='Dynamics')return dynamicsPanel(ctx)
  if(tab==='Animation')return animationPanel(ctx,sub)
  return div('pad',info(''))
}
