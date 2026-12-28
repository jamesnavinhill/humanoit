// Genesis 9 creator panels in Humanoit's native tool-panel components.
import {button,button as btn,colorPicker,div,h,info,icon,section,select,slider,span,titleRow,toggle,pressed,attr,download} from '../app/ui.js'
import {
  BODY_MORPHS,BODY_KEYS,G9_EXPRESSIONS,GENESIS_CLIPS,GENESIS_CLIP_TEMPLATES,HAIR_STYLES,HAIR_COLORS,CLOTHING_COLORS,characterConfig,
  GENESIS_BODY_SCULPT,GENESIS_BODY_PRESETS,GENESIS_BROW_SHAPE,GENESIS_FACE_SHAPE,GENESIS_FACE_SCULPT,GENESIS_FACE_TRANSFORM,GENESIS_FACE_BLEND_PRESETS,
} from './controls.js'
import {LASH_TINTS,defaultGenesisState} from './state.js'
import {voiceLibraryPanel} from '../app/recorded-voice.js'
import {meshSculptSection} from '../sculpt/brush-panel.js'

const groupBy=(items,key='group')=>{const out={};for(const item of items)(out[item[key]]??=[]).push(item);return out}
const chip=(label,active,action,extra='')=>pressed(btn(label,action,'','chip',extra),active)
const chipRow=(label,buttons)=>attr(div('chip-grid',...buttons),{role:'group','aria-label':label})
const colorInput=(value,onInput)=>{
  const el=h('input');el.type='color';el.value=value
  el.setAttribute('aria-label','Color');el.oninput=onInput
  return el
}
const colorLine=(label,value,onInput)=>h('label','line',span('line-label',label),colorInput(value,onInput))
const zeroMap=list=>Object.fromEntries(list.map(item=>[item.id,0]))
const textInput=(value,placeholder,onChange)=>{
  const el=h('input');el.type='text';el.value=value??'';el.placeholder=placeholder||'';el.setAttribute('aria-label',placeholder||'Text')
  el.onchange=()=>onChange(el.value);return el
}

function gnmMorphNames(ctx){
  const keys=new Set()
  const model=ctx.stage?.figure?.model
  if(model)model.traverse(node=>{if(node.morphTargetDictionary)for(const key of Object.keys(node.morphTargetDictionary))keys.add(key)})
  const all=[...keys]
  return {
    identity:all.filter(key=>key.startsWith('GNM_Identity_')),
    expression:all.filter(key=>key.startsWith('GNM_')&&!key.startsWith('GNM_Identity_')&&!key.startsWith('GNM_tongue_')),
    tongue:all.filter(key=>key.startsWith('GNM_tongue_')),
  }
}
function identityGroup(name){
  const match=name.match(/^GNM_Identity_(head|teeth|eyes)_/)
  return match?match[1][0].toUpperCase()+match[1].slice(1):'Other'
}
const pretty=name=>name.replace(/^GNM_Identity_/,'').replace(/^GNM_tongue_/,'').replace(/^GNM_/,'').replaceAll('_',' ')

// --- Body ------------------------------------------------------------------
function bodyPanel(ctx){
  const panel=div('param-body')
  const g=()=>ctx.s.genesis
  panel.append(div('pad stack',titleRow('Body morphs',button('Reset body',()=>ctx.edit(s=>{
    const d=defaultGenesisState(s.genesis.character)
    s.genesis.body=Object.fromEntries(BODY_KEYS.map(k=>[k,0]))
    s.genesis.bodyFit=structuredClone(d.bodyFit)
  },'commit',{panel:true}),'RotateCcw','link'))))
  for(const [group,specs] of Object.entries(groupBy(BODY_MORPHS))){
    const rows=specs.map(spec=>{
      const control={id:'genesis-'+spec.key,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max}
      return slider(ctx,control,()=>Number(g().body[spec.key])||0,(value,phase)=>ctx.edit(s=>{
        s.genesis.body[spec.key]=Number(value)||0
      },phase),{places:2})
    })
    panel.append(section(ctx,group,rows,true))
  }
  return panel
}

// --- Face ------------------------------------------------------------------
function identityPanel(ctx){
  const names=gnmMorphNames(ctx).identity
  const ui=ctx.genesisUi??={}
  if(!ui.identity||!names.includes(ui.identity))ui.identity=names[0]||''
  const groups=[...new Set(names.map(identityGroup))]
  if(!ui.identityGroup||!groups.includes(ui.identityGroup))ui.identityGroup=identityGroup(ui.identity)||groups[0]||'Head'
  const panel=div('param-body')
  const g=()=>ctx.s.genesis
  const active=()=>Object.entries(g().face.identity).filter(([,value])=>Math.abs(value)>1e-6)
  panel.append(div('pad stack',
    titleRow('GNM identity',button('Reset identity',()=>ctx.edit(s=>{s.genesis.face.identity={}},'commit',{panel:true}),'RotateCcw','link')),
    chipRow('Identity group',groups.map(group=>chip(group,ui.identityGroup===group,()=>{
      ui.identityGroup=group
      const first=names.find(name=>identityGroup(name)===group)
      if(first)ui.identity=first
      ctx.panel(true)
    }))),
    select('Identity parameter',names.filter(name=>identityGroup(name)===ui.identityGroup).map(name=>[name,pretty(name)]),ui.identity,value=>{ui.identity=value;ctx.panel(true)},'fill'),
  ))
  if(ui.identity){
    const spec={id:'genesis-identity',label:pretty(ui.identity),unit:'',step:0.05,min:-3,max:3}
    panel.append(section(ctx,'Strength',[
      slider(ctx,spec,()=>Number(g().face.identity[ui.identity])||0,(value,phase)=>ctx.edit(s=>{
        const map=s.genesis.face.identity
        if(Math.abs(value)<1e-6)delete map[ui.identity];else map[ui.identity]=value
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
  const gnm=gnmMorphNames(ctx)
  const ui=ctx.genesisUi??={}
  const exprList=gnm.expression
  if(!ui.expression||!exprList.includes(ui.expression))ui.expression=exprList[0]||''
  const tongueList=gnm.tongue.length?gnm.tongue:['GNM_tongue_out','GNM_tongue_left','GNM_tongue_right','GNM_tongue_up','GNM_tongue_down']
  const panel=div('param-body')
  const g=()=>ctx.s.genesis
  panel.append(div('pad stack',
    titleRow('Expressions',button('Reset expression',()=>ctx.edit(s=>{
      s.genesis.face.expression={};s.genesis.face.tongue={};s.genesis.face.expressionChip='Neutral'
    },'commit',{panel:true}),'RotateCcw','link')),
    chipRow('Expression presets',G9_EXPRESSIONS.map(name=>chip(name,g().face.expressionChip===name,()=>{
      ctx.edit(s=>{s.genesis.face.expressionChip=name},'commit',{panel:true})
    }))),
  ))
  if(exprList.length){
    panel.append(section(ctx,'GNM expression',[
      select('GNM expression',exprList.map(name=>[name,pretty(name)]),ui.expression,value=>{ui.expression=value;ctx.panel(true)},'fill'),
      slider(ctx,{id:'genesis-expression',label:pretty(ui.expression),unit:'',step:0.05,min:-3,max:3},
        ()=>Number(g().face.expression[ui.expression])||0,(value,phase)=>ctx.edit(s=>{
          const map=s.genesis.face.expression
          if(Math.abs(value)<1e-6)delete map[ui.expression];else map[ui.expression]=value
        },phase),{places:2}),
    ],true))
  }
  const active=Object.entries(g().face.expression).filter(([,value])=>Math.abs(value)>1e-6)
  panel.append(section(ctx,'Active expressions ('+active.length+')',[
    active.length?chipRow('Active expressions',active.map(([name,value])=>chip(pretty(name)+' '+Number(value).toFixed(2),ui.expression===name,()=>{ui.expression=name;ctx.panel(true)}))):info('No GNM expressions are set.'),
  ],true))
  panel.append(section(ctx,'Tongue',tongueList.map(name=>slider(ctx,{id:'genesis-'+name,label:pretty(name),unit:'',step:0.05,min:0,max:1.5},
    ()=>Number(g().face.tongue[name])||0,(value,phase)=>ctx.edit(s=>{
      const map=s.genesis.face.tongue
      if(value<1e-6)delete map[name];else map[name]=value
    },phase),{places:2})),true))
  return panel
}

// --- Eyes ------------------------------------------------------------------
function eyesPanel(ctx){
  const cfg=characterConfig(ctx.s.genesis.character)
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Iris',button('Reset eyes',()=>ctx.edit(s=>{
    s.genesis.eyes=characterConfig(s.genesis.character).defaultEye
    s.genesis.look.eye={...s.genesis.look.eye,hue:0,pupil:1,wetness:0.5,lash:'Black'}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Authored iris maps',[
    chipRow('Iris preset',cfg.eyes.map(item=>chip(item.label,g().eyes===item.label,()=>ctx.edit(s=>{s.genesis.eyes=item.label},'commit',{panel:true})))),
  ],true))
  const look=()=>g().look.eye
  panel.append(section(ctx,'Eye look',[
    slider(ctx,{id:'genesis-iris-hue',label:'Iris hue',unit:'°',step:5,min:-180,max:180},()=>look().hue,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.hue=Number(value)||0},phase),{places:0}),
    slider(ctx,{id:'genesis-pupil',label:'Pupil',unit:'×',step:0.05,min:1,max:2},()=>look().pupil,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.pupil=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'genesis-wetness',label:'Wetness',unit:'',step:0.05,min:0,max:1},()=>look().wetness,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.wetness=Number(value)||0},phase),{places:2}),
    chipRow('Lash tint',LASH_TINTS.map(name=>chip(name,look().lash===name,()=>ctx.edit(s=>{s.genesis.look.eye.lash=name},'commit',{panel:true})))),
  ],true))
  return panel
}
function gazePanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Gaze',button('Center gaze',()=>ctx.edit(s=>{s.genesis.face.gaze={yaw:0,pitch:0}},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Eye direction',[
    slider(ctx,{id:'genesis-gaze-yaw',label:'Gaze H',unit:'°',step:1,min:-35,max:35},()=>g().face.gaze.yaw,(value,phase)=>ctx.edit(s=>{s.genesis.face.gaze.yaw=Number(value)||0},phase),{places:0}),
    slider(ctx,{id:'genesis-gaze-pitch',label:'Gaze V',unit:'°',step:1,min:-30,max:30},()=>g().face.gaze.pitch,(value,phase)=>ctx.edit(s=>{s.genesis.face.gaze.pitch=Number(value)||0},phase),{places:0}),
  ],true))
  return panel
}

// --- Hair ------------------------------------------------------------------
function hairPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Hair',button('Reset hair',()=>ctx.edit(s=>{
    const cfg=characterConfig(s.genesis.character)
    s.genesis.hair={style:cfg.defaultHair,on:true,color:'#2a160c',lashes:true,browTone:0}
    s.genesis.look.hair={sway:0,length:1,thickness:1}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Hairstyle',[
    chipRow('Hairstyle',HAIR_STYLES.map(style=>chip(style,g().hair.style===style,()=>ctx.edit(s=>{s.genesis.hair.style=style},'commit',{panel:true})))),
    chipRow('Hair visibility',[
      chip('On',g().hair.on,()=>ctx.edit(s=>{s.genesis.hair.on=true},'commit',{panel:true})),
      chip('Off',!g().hair.on,()=>ctx.edit(s=>{s.genesis.hair.on=false},'commit',{panel:true})),
    ]),
    chipRow('Hair colour',HAIR_COLORS.map(item=>chip(item.label,g().hair.color.toLowerCase()===item.hex.toLowerCase(),()=>ctx.edit(s=>{s.genesis.hair.color=item.hex},'commit',{panel:true})))),
    div('pad',colorLine('Custom',g().hair.color,event=>ctx.edit(s=>{s.genesis.hair.color=String(event.target.value).toLowerCase()},'commit'))),
  ],true))
  const look=()=>g().look.hair
  panel.append(section(ctx,'Strand look',[
    slider(ctx,{id:'genesis-hair-sway',label:'Sway',unit:'',step:0.005,min:0,max:0.08},()=>look().sway,(value,phase)=>ctx.edit(s=>{s.genesis.look.hair.sway=Number(value)||0},phase),{places:3}),
    slider(ctx,{id:'genesis-hair-length',label:'Length',unit:'',step:0.01,min:0.35,max:1},()=>look().length,(value,phase)=>ctx.edit(s=>{s.genesis.look.hair.length=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'genesis-hair-thickness',label:'Thickness',unit:'×',step:0.05,min:0.5,max:1.6},()=>look().thickness,(value,phase)=>ctx.edit(s=>{s.genesis.look.hair.thickness=Number(value)||1},phase),{places:2}),
  ],true))
  return panel
}

// --- Style -----------------------------------------------------------------
const SKIN_PRESETS=[
  {label:'Neutral',tone:0,warmth:0,saturation:1},
  {label:'Fair',tone:-0.14,warmth:0.05,saturation:1},
  {label:'Warm',tone:-0.04,warmth:0.10,saturation:1.08},
  {label:'Tan',tone:0.14,warmth:0.08,saturation:1.05},
  {label:'Deep',tone:0.32,warmth:0.06,saturation:1.05},
]
function skinPanel(ctx){
  const g=()=>ctx.s.genesis
  const look=()=>g().look.skin
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Skin',button('Reset skin',()=>ctx.edit(s=>{s.genesis.look.skin={tone:0,warmth:0,saturation:1,gloss:1}},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Tone presets',[
    chipRow('Skin tone',SKIN_PRESETS.map(preset=>chip(preset.label,
      Math.abs(look().tone-preset.tone)<1e-6&&Math.abs(look().warmth-preset.warmth)<1e-6&&Math.abs(look().saturation-preset.saturation)<1e-6,
      ()=>ctx.edit(s=>{Object.assign(s.genesis.look.skin,{tone:preset.tone,warmth:preset.warmth,saturation:preset.saturation})},'commit',{panel:true})))),
  ],true))
  panel.append(section(ctx,'Skin grade',[
    slider(ctx,{id:'genesis-skin-tone',label:'Tone',unit:'',step:0.01,min:-0.4,max:0.5},()=>look().tone,(value,phase)=>ctx.edit(s=>{s.genesis.look.skin.tone=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'genesis-skin-warmth',label:'Warmth',unit:'',step:0.01,min:-0.2,max:0.25},()=>look().warmth,(value,phase)=>ctx.edit(s=>{s.genesis.look.skin.warmth=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'genesis-skin-sat',label:'Saturation',unit:'',step:0.01,min:0.5,max:1.5},()=>look().saturation,(value,phase)=>ctx.edit(s=>{s.genesis.look.skin.saturation=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'genesis-skin-gloss',label:'Gloss',unit:'',step:0.01,min:0.5,max:1.6},()=>look().gloss,(value,phase)=>ctx.edit(s=>{s.genesis.look.skin.gloss=Number(value)||1},phase),{places:2}),
  ],true))
  return panel
}
const LIGHTS=[['nocturne','Nocturne'],['daylight','Daylight'],['sand','Sienna'],['graphite','Carbon'],['softbox','Softbox']]
function scenePanel(ctx){
  const panel=div('param-body')
  goto(panel,ctx)
  function goto(panel,ctx){
    const look=()=>ctx.s.look
    panel.append(section(ctx,'Studio',[
      select('Light',LIGHTS,LIGHTS.some(([id])=>id===look().light)?look().light:'nocturne',value=>ctx.edit(s=>{s.look.light=value},'commit',{panel:true}),'fill'),
      row('Wireframe',toggle('Wireframe',look().shade==='wire',on=>ctx.edit(s=>{s.look.shade=on?'wire':'studio'},'commit',{panel:true}))),
      row('Floor shadow',toggle('Floor shadow',look().floor!==false,on=>ctx.edit(s=>{s.look.floor=on},'commit',{panel:true}))),
    ],true))
  }
  return panel
}
function row(label,field){return div('line',span('line-label',label),field)}

// --- Clothing --------------------------------------------------------------
function clothingPanel(ctx){
  const g=()=>ctx.s.genesis
  const cfg=characterConfig(g().character)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Outfit',button('Reset outfit',()=>ctx.edit(s=>{
    const config=characterConfig(s.genesis.character)
    s.genesis.clothing={on:true,color:'White',accessories:Object.fromEntries(['Necklace','Earrings',...config.clothingExtras].map(name=>[name,true]))}
    s.genesis.look.dye={color:'#ffffff',strength:0,target:'all',roughness:1}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Dress',[
    chipRow('Clothing',[
      chip('Dressed',g().clothing.on,()=>ctx.edit(s=>{s.genesis.clothing.on=true},'commit',{panel:true})),
      chip('Base',!g().clothing.on,()=>ctx.edit(s=>{s.genesis.clothing.on=false},'commit',{panel:true})),
    ]),
  ],true))
  if(cfg.hasClothingColors){
    panel.append(section(ctx,'Garment colour',[
      chipRow('Garment colour',CLOTHING_COLORS.map(label=>chip(label,g().clothing.color===label,()=>ctx.edit(s=>{s.genesis.clothing.color=label},'commit',{panel:true})))),
    ],true))
  }
  const accessories=Object.keys(g().clothing.accessories)
  panel.append(section(ctx,'Accessories',[
    chipRow('Accessories',accessories.map(name=>chip(name,g().clothing.accessories[name]!==false,()=>ctx.edit(s=>{
      s.genesis.clothing.accessories[name]=s.genesis.clothing.accessories[name]===false
    },'commit',{panel:true})))),
  ],true))
  const dye=()=>g().look.dye
  const targets=[['all','All'],...[...new Set([...cfg.clothingNames,...cfg.clothingExtras])].map(name=>[name,name])]
  panel.append(section(ctx,'Fabric',[
    select('Dye target',targets,dye().target,value=>ctx.edit(s=>{s.genesis.look.dye.target=value},'commit',{panel:true}),'fill'),
    div('pad',colorLine('Dye colour',dye().color,event=>ctx.edit(s=>{s.genesis.look.dye.color=String(event.target.value).toLowerCase()},'commit'))),
    slider(ctx,{id:'genesis-dye-strength',label:'Dye strength',unit:'',step:0.05,min:0,max:1},()=>dye().strength,(value,phase)=>ctx.edit(s=>{s.genesis.look.dye.strength=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'genesis-fabric-rough',label:'Fabric roughness',unit:'×',step:0.05,min:0.45,max:1.4},()=>dye().roughness,(value,phase)=>ctx.edit(s=>{s.genesis.look.dye.roughness=Number(value)||1},phase),{places:2}),
  ],true))
  return panel
}

function genesisClipNames(ctx){
  const custom=(ctx.s.genesis?.motion?.customClips||[]).map(item=>item.name)
  const live=Object.keys(ctx.stage?.figure?.clipInfo||{}).filter(name=>!custom.includes(name))
  const embedded=live.length?live.slice():GENESIS_CLIPS.slice()
  return [...embedded,...custom]
}

// --- Pose / motion ---------------------------------------------------------
function motionPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  const custom=()=>g().motion.customClips||[]
  panel.append(div('pad stack',titleRow('Motion',button('Reset motion',()=>ctx.edit(s=>{
    s.genesis.motion={clip:'Idle',speed:1,playing:false,customClips:s.genesis.motion.customClips||[]}
  },'commit',{panel:true}),'RotateCcw','link'))))
  const embeddedNames=()=>{const customNames=custom().map(item=>item.name);const live=Object.keys(ctx.stage?.figure?.clipInfo||{}).filter(name=>!customNames.includes(name));return live.length?live:GENESIS_CLIPS}
  const allNames=()=>[...embeddedNames(),...custom().map(item=>item.name)]
  const taken=name=>allNames().some(n=>n.toLowerCase()===String(name||'').toLowerCase())
  panel.append(section(ctx,'Clip',[
    chipRow('Clip',embeddedNames().map(name=>chip(name,g().motion.clip===name,()=>ctx.edit(s=>{s.genesis.motion.clip=name;s.genesis.motion.playing=true},'commit',{panel:true})))),
    ...(custom().length?[chipRow('Authored clips',custom().map(item=>chip(item.name,g().motion.clip===item.name,()=>ctx.edit(s=>{
      s.genesis.motion.clip=item.name;s.genesis.motion.playing=true
    },'commit',{panel:true}))))]:[]),
    chipRow('Playback',[
      chip('Play',g().motion.playing,()=>ctx.edit(s=>{s.genesis.motion.playing=true},'commit',{panel:true})),
      chip('Pause',!g().motion.playing,()=>ctx.edit(s=>{s.genesis.motion.playing=false},'commit',{panel:true})),
    ]),
    slider(ctx,{id:'genesis-motion-speed',label:'Speed',unit:'x',step:0.05,min:0.5,max:1.5},()=>g().motion.speed,(value,phase)=>ctx.edit(s=>{s.genesis.motion.speed=Number(value)||1},phase),{places:2}),
  ],true))
  const ui=ctx.genesisUi??={}
  const draft=ui.clipDraft??={template:'wave',name:'',duration:2,amplitude:0.6,loop:true}
  if(!draft.name||taken(draft.name)){
    draft.name='Custom 1'
    for(let i=1;i<9;i++){const name='Custom '+i;if(!taken(name)){draft.name=name;break}}
  }
  ui.clipDraft=draft
  panel.append(section(ctx,'Author clip',[
    select('Clip template',GENESIS_CLIP_TEMPLATES.map(item=>[item.id,item.label]),draft.template,value=>{draft.template=value;ctx.panel(true)},'fill'),
    row('Clip name',textInput(draft.name,'Clip name',value=>{draft.name=String(value||'').trim().slice(0,60)||'Custom 1'})),
    slider(ctx,{id:'genesis-clip-duration',label:'Duration',unit:'s',step:0.1,min:1,max:12},()=>draft.duration,(value)=>draft.duration=Number(value)||2,{places:1}),
    slider(ctx,{id:'genesis-clip-amplitude',label:'Amplitude',unit:'',step:0.05,min:0.05,max:1},()=>draft.amplitude,(value)=>draft.amplitude=Number(value)||0.5,{places:2}),
    row('Loop clip',toggle('Loop authored clip',draft.loop!==false,on=>{draft.loop=on})),
    button('Add authored clip',()=>{
      const name=String(draft.name||'').trim()
      if(!/^[A-Za-z0-9 ._-]{1,60}$/.test(name)){ctx.notify?.('Choose a clip name with letters, numbers, spaces or ._-');return}
      if(taken(name)){ctx.notify?.('That clip name is already in the library.');return}
      const item={name,template:draft.template,duration:Number(draft.duration)||2,amplitude:Number(draft.amplitude)||0.5,loop:draft.loop!==false}
      const template=draft.template
      ui.clipDraft={template,name:'',duration:item.duration,amplitude:item.amplitude,loop:item.loop}
      ctx.edit(s=>{s.genesis.motion.customClips.push(item);s.genesis.motion.clip=name;s.genesis.motion.playing=false},'commit',{panel:true})
    },'Plus','secondary fill'),
    info('Authored clips are generated on the G9 skeleton from the chosen template, duration and amplitude and are saved with the project.'),
  ],true))
  if(custom().length)panel.append(section(ctx,'Authored clips ('+custom().length+')',custom().map(item=>row(item.name,
    div('line-actions',
      chip('Select',g().motion.clip===item.name,()=>ctx.edit(s=>{s.genesis.motion.clip=item.name;s.genesis.motion.playing=true},'commit',{panel:true})),
      span('hint',item.template+' - '+Number(item.duration).toFixed(1)+' s - '+Number(item.amplitude).toFixed(2)),
      button('Remove',()=>ctx.edit(s=>{
        s.genesis.motion.customClips=s.genesis.motion.customClips.filter(c=>c.name!==item.name)
        if(s.genesis.motion.clip===item.name){s.genesis.motion.clip='Idle';s.genesis.motion.playing=false}
      },'commit',{panel:true}),'Trash2','link')))),true))
  return panel
}

// --- Extended native pages --------------------------------------------------
function bodySculptPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Sculpt',button('Reset sculpt',()=>ctx.edit(s=>{
    s.genesis.bodyFit.sculpt=zeroMap(GENESIS_BODY_SCULPT);s.genesis.bodyFit.apply=true
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(div('pad',row('Apply Humanoit sculpt',toggle('Apply sculpt',g().bodyFit.apply!==false,on=>ctx.edit(s=>{s.genesis.bodyFit.apply=on},'commit',{panel:true})))))
  for(const [group,specs] of Object.entries(groupBy(GENESIS_BODY_SCULPT))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'genesis-body-sculpt-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().bodyFit.sculpt[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.genesis.bodyFit.sculpt[spec.id]=Number(value)||0},phase),{places:2})),true))
  }
  panel.append(div('pad',info('Regional sculpt dials drive 8 authored Body_Sculpt_* morph targets baked into the G9 pack, alongside the 16 official body morphs and body blend.')))
  return panel
}
function bodyBlendPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Blend',button('Reset blend',()=>ctx.edit(s=>{
    const d=defaultGenesisState(s.genesis.character)
    s.genesis.body=Object.fromEntries(BODY_KEYS.map(k=>[k,0]))
    s.genesis.bodyFit=structuredClone(d.bodyFit)
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Blend',[
    row('Apply body',toggle('Apply body blend',g().bodyFit.apply!==false,on=>ctx.edit(s=>{s.genesis.bodyFit.apply=on},'commit',{panel:true}))),
    slider(ctx,{id:'genesis-body-blend',label:'Blend amount',unit:'x',step:0.01,min:0,max:1},()=>g().bodyFit.blend,(value,phase)=>ctx.edit(s=>{s.genesis.bodyFit.blend=Number(value)||0},phase),{places:2}),
    info('Blend interpolates the official G9 body morphs and body sculpt between the baseline body (0%) and the shaped body (100%).'),
  ],true))
  const matchesValues=preset=>BODY_KEYS.every(k=>Math.abs((Number(g().body[k])||0)-(Number(preset[k])||0))<1e-6)
  panel.append(section(ctx,'Body presets',[
    chipRow('Body presets',Object.entries(GENESIS_BODY_PRESETS).map(([id,preset])=>chip(id==='Neutral'?'Neutral':preset.label||id,matchesValues(preset)&&Math.abs(g().bodyFit.blend-1)<1e-6,()=>ctx.edit(s=>{
      for(const key of BODY_KEYS)s.genesis.body[key]=Number(preset[key])||0
      s.genesis.bodyFit.blend=1;s.genesis.bodyFit.apply=true
    },'commit',{panel:true})))),
  ],true))
  return panel
}
function measureTable(ctx,getter,empty){
  const table=div('read-table')
  ctx.watch(()=>{
    const list=getter()||[]
    if(!list.length){table.replaceChildren(info(empty));return}
    table.replaceChildren(...list.map(r=>div('read-row',span('metric-name',r.label),span('number',(r.unit==='x'?Number(r.value).toFixed(2):Number(r.value).toFixed(1))+' '+r.unit))))
  })
  return table
}
function bodyMeasurePanel(ctx){
  return div('param-body',
    div('pad stack',titleRow('Measure')),
    section(ctx,'Standing measurements',[
      measureTable(ctx,()=>ctx.stage?.figure?.bodyMeasurements?.(),'Body measurements are available when a Genesis 9 character is loaded.'),
      info('Values follow the effective G9 body morphs, blend and sculpt.'),
    ],true))
}
function faceShapePanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Shape',button('Reset shape',()=>ctx.edit(s=>{s.genesis.face.shape=zeroMap(GENESIS_FACE_SHAPE);s.genesis.face.apply=true},'commit',{panel:true}),'RotateCcw','link'))))
  for(const [group,specs] of Object.entries(groupBy(GENESIS_FACE_SHAPE))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'genesis-face-shape-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().face.shape[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.genesis.face.shape[spec.id]=Number(value)||0},phase),{places:2})),true))
  }
  panel.append(div('pad',info('Shape dials are resolved into region-matched combinations of the G9 GNM identity head morphs; the authored facial rig adds local sculpt below.')))
  return panel
}
function precisionPanel(ctx){
  const ui=ctx.genesisUi??={}
  const morphs=gnmMorphNames(ctx)
  const groups=[['Identity','identity',morphs.identity],['Expression','expression',morphs.expression],['Tongue','tongue',morphs.tongue]].filter(row=>row[2].length)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Precision')))
  if(!groups.length){panel.append(div('pad',info('No GNM facial morph parameters are available on this character.')));return panel}
  if(!ui.precisionGroup||!groups.some(row=>row[1]===ui.precisionGroup))ui.precisionGroup=groups[0][1]
  const activeGroup=groups.find(row=>row[1]===ui.precisionGroup)||groups[0]
  const names=activeGroup[2]
  const key='precisionName_'+ui.precisionGroup
  if(!ui[key]||!names.includes(ui[key]))ui[key]=names[0]
  const current=ui[key]
  const g=()=>ctx.s.genesis
  const range=ui.precisionGroup==='tongue'?[0,1.5]:[-3,3]
  const read=()=>Number(g().face[ui.precisionGroup]?.[current])||0
  const write=(value,phase)=>ctx.edit(s=>{
    const map=s.genesis.face[ui.precisionGroup]
    if(Math.abs(value)<1e-6)delete map[current];else map[current]=value
  },phase)
  panel.append(section(ctx,'Parameter',[
    select('Precision group',groups.map(row=>[row[1],row[0]]),ui.precisionGroup,value=>{ui.precisionGroup=value;ctx.panel(true)},'fill'),
    select('Precision parameter',names.map(name=>[name,pretty(name)]),current,value=>{ui[key]=value;ctx.panel(true)},'fill'),
    slider(ctx,{id:'genesis-precision',label:pretty(current),unit:'',step:0.01,min:range[0],max:range[1]},read,write,{places:3}),
  ],true))
  let pair=null
  if(current.endsWith('_l'))pair=current.slice(0,-2)+'_r'
  else if(current.endsWith('_r'))pair=current.slice(0,-2)+'_l'
  const tools=[button('Zero parameter',()=>ctx.edit(s=>{delete s.genesis.face[ui.precisionGroup][current]},'commit',{panel:true}),'RotateCcw','secondary fill')]
  if(pair&&names.includes(pair))tools.push(button('Match opposite side',()=>ctx.edit(s=>{
    const map=s.genesis.face[ui.precisionGroup],value=Number(map[current])||0
    if(Math.abs(value)<1e-6)delete map[pair];else map[pair]=value
  },'commit',{panel:true}),'ArrowRightLeft','secondary fill'))
  panel.append(section(ctx,'Refine',[
    ...tools,
    info(pair&&names.includes(pair)?'Fine 0.01 steps; the opposite side parameter is '+pretty(pair)+'.':'Fine 0.01 numeric steps with direct entry.'),
  ],true))
  const active=Object.entries(g().face[ui.precisionGroup]||{}).filter(([,value])=>Math.abs(value)>1e-6)
  panel.append(section(ctx,'Active ('+active.length+')',[active.length?div('hint',active.map(([name,value])=>pretty(name)+' '+Number(value).toFixed(3)).join(', ')):info('No parameters are set in this group.')],true))
  return panel
}
function transformPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Transform',button('Reset transform',()=>ctx.edit(s=>{s.genesis.face.transform=zeroMap(GENESIS_FACE_TRANSFORM)},'commit',{panel:true}),'RotateCcw','link'))))
  const presets={Front:{yaw:0,pitch:0,roll:0},'Turn left':{yaw:35},'Turn right':{yaw:-35},Tilt:{roll:15},Nod:{pitch:15},'Look up':{pitch:-15}}
  panel.append(section(ctx,'Head pose',[
    chipRow('Pose presets',Object.entries(presets).map(([label,value])=>chip(label,false,()=>ctx.edit(s=>{
      s.genesis.face.transform={...zeroMap(GENESIS_FACE_TRANSFORM),shiftX:s.genesis.face.transform.shiftX,shiftY:s.genesis.face.transform.shiftY,...value}
    },'commit',{panel:true})))),
    ...GENESIS_FACE_TRANSFORM.map(spec=>slider(ctx,{id:'genesis-face-transform-'+spec.id,label:spec.label,unit:spec.unit,step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().face.transform[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.genesis.face.transform[spec.id]=Number(value)||0},phase),{places:spec.unit==='m'?3:0})),
  ],true))
  return panel
}
function faceSculptPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Sculpt',button('Reset sculpt',()=>ctx.edit(s=>{s.genesis.face.sculpt=zeroMap(GENESIS_FACE_SCULPT);s.genesis.face.apply=true},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(div('pad',row('Apply sculpt',toggle('Apply face sculpt',g().face.apply!==false,on=>ctx.edit(s=>{s.genesis.face.apply=on},'commit',{panel:true})))))
  for(const [group,specs] of Object.entries(groupBy(GENESIS_FACE_SCULPT))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'genesis-face-sculpt-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().face.sculpt[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.genesis.face.sculpt[spec.id]=Number(value)||0},phase),{places:2})),true))
  }
  panel.append(div('pad',info('Regional facial sculpting moves and scales the authored G9 face rig bones.')))
  panel.append(meshSculptSection(ctx,'genesis'))
  return panel
}
function faceBlendPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Blend',button('Reset blend',()=>ctx.edit(s=>{s.genesis.face.shape=zeroMap(GENESIS_FACE_SHAPE);s.genesis.face.blend=1;s.genesis.face.apply=true},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Blend',[
    row('Apply face',toggle('Apply face blend',g().face.apply!==false,on=>ctx.edit(s=>{s.genesis.face.apply=on},'commit',{panel:true}))),
    slider(ctx,{id:'genesis-face-blend',label:'Blend amount',unit:'x',step:0.01,min:0,max:1},()=>g().face.blend,(value,phase)=>ctx.edit(s=>{s.genesis.face.blend=Number(value)||0},phase),{places:2}),
    info('Blend fades facial shape and sculpt between the authored G9 face (0%) and the full face shape (100%).'),
  ],true))
  panel.append(section(ctx,'Shape presets',[
    chipRow('Shape presets',Object.entries(GENESIS_FACE_BLEND_PRESETS).map(([label,preset])=>chip(label,false,()=>ctx.edit(s=>{
      const shape=zeroMap(GENESIS_FACE_SHAPE);Object.assign(shape,preset);s.genesis.face.shape=shape;s.genesis.face.blend=1;s.genesis.face.apply=true
    },'commit',{panel:true})))),
  ],true))
  return panel
}
function featuresPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Features',button('Reset features',()=>ctx.edit(s=>{
    s.genesis.hair.lashes=true;s.genesis.hair.browTone=0;s.genesis.look.eye={...s.genesis.look.eye,hue:0,pupil:1,wetness:0.5,lash:'Black'}
    s.genesis.face.browShape={arch:0,length:0,spacing:0,lift:0}
    s.genesis.face.features={teethWhiten:0}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Brows & lashes',[
    row('Lashes',toggle('Show lashes',g().hair.lashes!==false,on=>ctx.edit(s=>{s.genesis.hair.lashes=on},'commit',{panel:true}))),
    chipRow('Lash tint',LASH_TINTS.map(name=>chip(name,g().look.eye.lash===name,()=>ctx.edit(s=>{s.genesis.look.eye.lash=name},'commit',{panel:true})))),
    slider(ctx,{id:'genesis-brow-tone',label:'Brow tone',unit:'',step:0.05,min:-1,max:1},()=>Number(g().hair.browTone)||0,(value,phase)=>ctx.edit(s=>{s.genesis.hair.browTone=Number(value)||0},phase),{places:2}),
    ...GENESIS_BROW_SHAPE.map(spec=>slider(ctx,{id:'genesis-brow-shape-'+spec.id,label:spec.label,unit:'',step:0.05,min:-1,max:1},()=>Number(g().face.browShape?.[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.genesis.face.browShape[spec.id]=Number(value)||0},phase),{places:2})),
    info('Brow tone grades the authored brow strokes live in the head shader; brow arch, length, spacing and lift drive authored Brow_Shape_* morph targets.'),
  ],true))
  panel.append(section(ctx,'Eyes',[
    slider(ctx,{id:'genesis-feature-iris-hue',label:'Iris hue',unit:'deg',step:5,min:-180,max:180},()=>g().look.eye.hue,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.hue=Number(value)||0},phase),{places:0}),
    slider(ctx,{id:'genesis-feature-pupil',label:'Pupil',unit:'x',step:0.05,min:1,max:2},()=>g().look.eye.pupil,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.pupil=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'genesis-feature-wetness',label:'Wetness',unit:'',step:0.05,min:0,max:1},()=>g().look.eye.wetness,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.wetness=Number(value)||0},phase),{places:2}),
  ],true))
  panel.append(section(ctx,'Teeth',[
    slider(ctx,{id:'genesis-teeth-whiten',label:'Teeth whiten',unit:'',step:0.05,min:0,max:1},()=>Number(g().face.features?.teethWhiten)||0,(value,phase)=>ctx.edit(s=>{s.genesis.face.features.teethWhiten=Number(value)||0},phase),{places:2}),
    info('Teeth whitening grades the authored G9 teeth material.'),
  ],true))
  return panel
}
function faceMeasurePanel(ctx){
  return div('param-body',
    div('pad stack',titleRow('Measure')),
    section(ctx,'Face measurements',[
      measureTable(ctx,()=>ctx.stage?.figure?.faceMeasurements?.(),'Face measurements are available when a Genesis 9 character is loaded.'),
      info('Facial landmarks follow the current identity, shape, sculpt and head pose.'),
    ],true))
}
function browsLashesPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Brows & lashes',button('Reset brows & lashes',()=>ctx.edit(s=>{
    s.genesis.hair.lashes=true;s.genesis.hair.browTone=0;s.genesis.look.eye={...s.genesis.look.eye,hue:0,pupil:1,wetness:0.5,lash:'Black'}
    s.genesis.face.browShape={arch:0,length:0,spacing:0,lift:0}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Visibility',[
    row('Lashes',toggle('Show lashes',g().hair.lashes!==false,on=>ctx.edit(s=>{s.genesis.hair.lashes=on},'commit',{panel:true}))),
  ],true))
  panel.append(section(ctx,'Brow shape',GENESIS_BROW_SHAPE.map(spec=>slider(ctx,{id:'genesis-brow-shape2-'+spec.id,label:spec.label,unit:'',step:0.05,min:-1,max:1},()=>Number(g().face.browShape?.[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.genesis.face.browShape[spec.id]=Number(value)||0},phase),{places:2})),true))
  panel.append(section(ctx,'Lash tint',[
    chipRow('Lash tint',LASH_TINTS.map(name=>chip(name,g().look.eye.lash===name,()=>ctx.edit(s=>{s.genesis.look.eye.lash=name},'commit',{panel:true})))),
  ],true))
  const look=()=>g().look.eye
  panel.append(section(ctx,'Eye look',[
    slider(ctx,{id:'genesis-brow-iris-hue',label:'Iris hue',unit:'deg',step:5,min:-180,max:180},()=>look().hue,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.hue=Number(value)||0},phase),{places:0}),
    slider(ctx,{id:'genesis-brow-pupil',label:'Pupil',unit:'x',step:0.05,min:1,max:2},()=>look().pupil,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.pupil=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'genesis-brow-wetness',label:'Wetness',unit:'',step:0.05,min:0,max:1},()=>look().wetness,(value,phase)=>ctx.edit(s=>{s.genesis.look.eye.wetness=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'genesis-brow-tone-2',label:'Brow tone',unit:'',step:0.05,min:-1,max:1},()=>Number(g().hair.browTone)||0,(value,phase)=>ctx.edit(s=>{s.genesis.hair.browTone=Number(value)||0},phase),{places:2}),
    info('Brows are graded live in the head shader; the lashes mesh and eye surfaces are graded live too.'),
  ],true))
  return panel
}
function limbShapePanel(ctx,kind){
  const g=()=>ctx.s.genesis
  const hands=kind==='hands'
  const panel=div('param-body')
  const resetNames=hands?['scale','pose']:['scale','pose']
  panel.append(div('pad stack',titleRow(hands?'Hands':'Feet',button('Reset '+(hands?'hands':'feet'),()=>ctx.edit(s=>{
    s.genesis[kind]={scale:1,pose:0}
    for(const key of hands?['Body_FingersLength']:['Body_FootLength','Body_ToesLength'])s.genesis.body[key]=0
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Shape',[
    slider(ctx,{id:'genesis-'+kind+'-scale',label:(hands?'Hand':'Foot')+' size',unit:'x',step:0.01,min:0.5,max:1.5},
      ()=>g()[kind].scale,(value,phase)=>ctx.edit(s=>{s.genesis[kind].scale=Number(value)||1},phase),{places:2}),
    ...(hands?[
      slider(ctx,{id:'genesis-fingers-length',label:'Finger length',unit:'',step:0.05,min:-2,max:2},()=>Number(g().body.Body_FingersLength)||0,(value,phase)=>ctx.edit(s=>{s.genesis.body.Body_FingersLength=Number(value)||0},phase),{places:2}),
    ]:[
      slider(ctx,{id:'genesis-foot-length',label:'Foot length',unit:'',step:0.05,min:-2,max:2},()=>Number(g().body.Body_FootLength)||0,(value,phase)=>ctx.edit(s=>{s.genesis.body.Body_FootLength=Number(value)||0},phase),{places:2}),
      slider(ctx,{id:'genesis-toes-length',label:'Toes length',unit:'',step:0.05,min:-2,max:2},()=>Number(g().body.Body_ToesLength)||0,(value,phase)=>ctx.edit(s=>{s.genesis.body.Body_ToesLength=Number(value)||0},phase),{places:2}),
    ]),
    info(hands?'Hand size scales the G9 hand bones; finger length uses the official G9 body morph.':'Foot size scales the G9 foot bones; foot and toe length use the official G9 body morphs.'),
  ],true))
  return panel
}
function limbPosePanel(ctx,kind){
  const g=()=>ctx.s.genesis
  const hands=kind==='hands'
  const label=hands?'Fingers':'Toes'
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow(label+' pose',button('Reset '+label.toLowerCase(),()=>ctx.edit(s=>{s.genesis[kind].pose=0},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,label+' curl',[
    chipRow('Quick curl',[
      chip('Relaxed',g()[kind].pose===0,()=>ctx.edit(s=>{s.genesis[kind].pose=0},'commit',{panel:true})),
      chip('Half',Math.abs(g()[kind].pose-0.5)<1e-6,()=>ctx.edit(s=>{s.genesis[kind].pose=0.5},'commit',{panel:true})),
      chip(hands?'Fist':'Curl',Math.abs(g()[kind].pose-1)<1e-6,()=>ctx.edit(s=>{s.genesis[kind].pose=1},'commit',{panel:true})),
    ]),
    slider(ctx,{id:'genesis-'+kind+'-pose',label:label+' curl',unit:'',step:0.01,min:0,max:1},()=>g()[kind].pose,(value,phase)=>ctx.edit(s=>{s.genesis[kind].pose=Number(value)||0},phase),{places:2}),
  ],true))
  return panel
}
function limbMeasurePanel(ctx,kind){
  return div('param-body',
    div('pad stack',titleRow('Measure')),
    section(ctx,kind==='hands'?'Hand measurements':'Foot measurements',[
      measureTable(ctx,()=>ctx.stage?.figure?.limbMeasurements?.(kind),'Measurements are available when a Genesis 9 character is loaded.'),
      info('Live measurements follow the G9 skeleton, morphs and limb shape.'),
    ],true))
}
function posePreviewPanel(ctx){
  const g=()=>ctx.s.genesis
  const clips=genesisClipNames(ctx)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Pose',button('Reset pose',()=>ctx.edit(s=>{
    s.genesis.motion={clip:'Idle',speed:1,playing:false,customClips:s.genesis.motion.customClips||[]}
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Preview',[
    chipRow('Quick clips',clips.map(name=>chip(name,g().motion.clip===name&&g().motion.playing,()=>ctx.edit(s=>{s.genesis.motion.clip=name;s.genesis.motion.playing=true},'commit',{panel:true})))),
    chipRow('Playback',[
      chip('Play',g().motion.playing,()=>ctx.edit(s=>{s.genesis.motion.playing=true},'commit',{panel:true})),
      chip('Pause',!g().motion.playing,()=>ctx.edit(s=>{s.genesis.motion.playing=false},'commit',{panel:true})),
    ]),
    info('Choose a clip or press Play. Use Motion for speed, authored clips and playback controls.'),
  ],true))
  return panel
}
function skeletonPanel(ctx){
  const names=ctx.body?.jointNames||ctx.stage?.figure?.jointNames||[]
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Skeleton',span('hint',names.length+' joints'))))
  panel.append(section(ctx,'Rig',[info('Authored G9 skinned skeleton with '+names.length+' joints. Root: '+(names[0]||'Genesis9')+'.')],true))
  if(names.length)panel.append(section(ctx,'Joints',[div('hint',names.join(', '))],false))
  return panel
}
function dynamicsPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Secondary motion',button('Reset dynamics',()=>ctx.edit(s=>{
    s.genesis.dynamics.clothSway=0;s.genesis.look.hair.sway=0
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Secondary',[
    slider(ctx,{id:'genesis-dyn-hair',label:'Hair sway',unit:'',step:0.005,min:0,max:0.08},()=>g().look.hair.sway,(value,phase)=>ctx.edit(s=>{s.genesis.look.hair.sway=Number(value)||0},phase),{places:3}),
    slider(ctx,{id:'genesis-dyn-cloth',label:'Cloth sway',unit:'',step:0.01,min:0,max:1},()=>g().dynamics.clothSway,(value,phase)=>ctx.edit(s=>{s.genesis.dynamics.clothSway=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'genesis-dyn-length',label:'Hair length',unit:'',step:0.01,min:0.35,max:1},()=>g().look.hair.length,(value,phase)=>ctx.edit(s=>{s.genesis.look.hair.length=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'genesis-dyn-thickness',label:'Hair thickness',unit:'x',step:0.05,min:0.5,max:1.6},()=>g().look.hair.thickness,(value,phase)=>ctx.edit(s=>{s.genesis.look.hair.thickness=Number(value)||1},phase),{places:2}),
    info('Hair strand sway and procedural garment sway run over the authored G9 hair and clothing while the clip plays.'),
  ],true))
  return panel
}
function speakGenesis(ctx,draft){
  try{
    if(typeof window==='undefined'||!window.speechSynthesis){ctx.notify?.('Speech synthesis is unavailable in this browser.');return}
    window.speechSynthesis.cancel()
    const text=String(draft.text||'').trim()||'Hello, welcome to Humanoit.'
    const u=new SpeechSynthesisUtterance(text)
    u.rate=Math.min(2,Math.max(0.5,Number(draft.rate)||1))
    u.pitch=Math.min(2,Math.max(0,Number(draft.pitch)||1))
    window.speechSynthesis.speak(u)
  }catch(error){ctx.notify?.(error.message||'Voice preview failed',true)}
}
function voicePanel(ctx){
  const ui=ctx.genesisUi??={}
  const draft=ui.voice??={text:'Hello, welcome to Humanoit.',rate:1,pitch:1}
  ui.voice=draft
  const area=h('textarea','voice-line')
  area.rows=3;area.value=draft.text;area.setAttribute('aria-label','Voice line')
  area.oninput=()=>{draft.text=area.value}
  return div('param-body',
    div('pad stack',titleRow('Voice')),
    section(ctx,'Voice preview',[
      row('Line',area),
      slider(ctx,{id:'genesis-voice-rate',label:'Rate',unit:'x',step:0.05,min:0.5,max:2},()=>draft.rate,(value)=>draft.rate=Number(value)||1,{places:2}),
      slider(ctx,{id:'genesis-voice-pitch',label:'Pitch',unit:'x',step:0.05,min:0,max:2},()=>draft.pitch,(value)=>draft.pitch=Number(value)||1,{places:2}),
      div('line-actions',
        button('Speak with clip',()=>{
          ctx.edit(s=>{const g=s.genesis;if(!g.motion.clip)g.motion.clip='Idle';g.motion.playing=true},'commit',{panel:true})
          speakGenesis(ctx,draft)
        },'Play','secondary fill'),
        button('Stop voice',()=>{
          try{window.speechSynthesis?.cancel()}catch{}
          ctx.edit(s=>{s.genesis.motion.playing=false},'commit',{panel:true})
        },'Square','secondary fill')),
      info('Uses the browser speech synthesizer alongside the selected G9 skeletal clip.'),
    ],true))
}
function contactsPanel(ctx){
  const ui=ctx.genesisUi??={}
  const g=()=>ctx.s.genesis
  const figure=ctx.stage?.figure
  const clips=genesisClipNames(ctx)
  if(!ui.contactClip||!clips.includes(ui.contactClip))ui.contactClip=g().motion.clip||'Idle'
  const reports=ui.contacts??={}
  ui.contacts=reports
  const selected=ui.contactClip
  const report=reports[selected]
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Contacts')))
  panel.append(section(ctx,'Foot contact check',[
    select('Contact clip',clips.map(name=>[name,name]),selected,value=>{ui.contactClip=value;ctx.panel(true)},'fill'),
    button('Analyze clip contacts',()=>{
      const result=figure?.analyzeContacts?.(selected)
      if(!result){ctx.notify?.('Select an animated clip first.');return}
      reports[result.clip]=result;ctx.panel(true)
    },'Activity','secondary fill'),
    report?div('read-table',
      div('read-row',span('metric-name','Left foot contact'),span('number',Math.round(report.leftContact*100)+'%')),
      div('read-row',span('metric-name','Right foot contact'),span('number',Math.round(report.rightContact*100)+'%')),
      div('read-row',span('metric-name','Lowest foot clearance'),span('number',report.minClearanceMm.toFixed(1)+' mm')),
      div('read-row',span('metric-name','Lowest double-foot clearance'),span('number',report.maxLowestClearanceMm.toFixed(1)+' mm')),
      div('read-row',span('metric-name','Samples'),span('number',report.steps+' at '+report.duration.toFixed(2)+' s')),
    ):info('Choose a clip and run the contact check to sample its foot timing.'),
  ],true))
  const infoRow=figure?.clipInfo?.[selected]
  if(infoRow)panel.append(section(ctx,'Clip metadata',[
    row('Kind',span('hint',infoRow.kind||'idle')),
    row('Loop',span('hint',infoRow.loop===false?'one shot':'loop')),
    row('In place',span('hint',infoRow.inPlace===false?'travel':'in place')),
  ],true))
  return panel
}
async function exportRigged(ctx){
  const figure=ctx.stage?.figure
  if(!figure?.exportRiggedGlb){ctx.notify?.('No Genesis 9 character is loaded.');return}
  const run=async()=>{
    const bytes=await figure.exportRiggedGlb()
    const filename=String(ctx.s.name||'character').replace(/[^A-Za-z0-9._-]+/g,'-')+'.glb'
    await download(bytes,filename,'model/gltf-binary')
  }
  if(ctx.task)return ctx.task('Exporting rigged GLB.',run)
  return run()
}
function bakePanel(ctx){
  const g=()=>ctx.s.genesis
  const clips=genesisClipNames(ctx)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Bake & export')))
  panel.append(section(ctx,'Export',[
    button('Download rigged GLB',()=>exportRigged(ctx),'PersonStanding','secondary fill'),
    button('Download project (.zip)',()=>ctx.downloadProject?.(),'Download','secondary fill'),
    button('Capture PNG',()=>ctx.capture?.(),'Camera','secondary fill'),
    info('The rigged GLB embeds the G9 meshes, skeleton, materials, morph targets and '+clips.length+' clip'+(clips.length===1?'':'s')+' (including authored clips). Project archives keep the full Genesis 9 editor state.'),
  ],true))
  return panel
}

export function genesisPanel(ctx){
  const tab=ctx.tab,sub=ctx.sub
  if(tab==='Body')return sub==='Sculpt'?bodySculptPanel(ctx):sub==='Blend'?bodyBlendPanel(ctx):sub==='Measure'?bodyMeasurePanel(ctx):bodyPanel(ctx)
  if(tab==='Face'){
    if(sub==='Expression')return expressionPanel(ctx)
    if(sub==='Shape')return faceShapePanel(ctx)
    if(sub==='Precision')return precisionPanel(ctx)
    if(sub==='Transform')return transformPanel(ctx)
    if(sub==='Sculpt')return faceSculptPanel(ctx)
    if(sub==='Blend')return faceBlendPanel(ctx)
    if(sub==='Features')return featuresPanel(ctx)
    if(sub==='Measure')return faceMeasurePanel(ctx)
    return identityPanel(ctx)
  }
  if(tab==='Eyes')return sub==='Gaze'?gazePanel(ctx):eyesPanel(ctx)
  if(tab==='Hair')return sub==='Brows & lashes'?browsLashesPanel(ctx):hairPanel(ctx)
  if(tab==='Hands')return sub==='Pose'?limbPosePanel(ctx,'hands'):sub==='Measure'?limbMeasurePanel(ctx,'hands'):limbShapePanel(ctx,'hands')
  if(tab==='Feet')return sub==='Pose'?limbPosePanel(ctx,'feet'):sub==='Measure'?limbMeasurePanel(ctx,'feet'):limbShapePanel(ctx,'feet')
  if(tab==='Style')return sub==='Scene'?scenePanel(ctx):skinPanel(ctx)
  if(tab==='Clothing')return clothingPanel(ctx)
  if(tab==='Pose')return sub==='Preview'?posePreviewPanel(ctx):sub==='Skeleton'?skeletonPanel(ctx):motionPanel(ctx)
  if(tab==='Dynamics')return dynamicsPanel(ctx)
  if(tab==='Animation')return sub==='Voice'?voiceLibraryPanel(ctx,'genesis'):sub==='Contacts'?contactsPanel(ctx):sub==='Bake'?bakePanel(ctx):motionPanel(ctx)
  return div('pad',info(''))
}
