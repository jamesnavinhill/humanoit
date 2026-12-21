// Genesis 9 creator panels in Humanoit's native tool-panel components.
import {button,button as btn,div,h,info,icon,section,select,slider,span,titleRow,toggle,pressed,attr} from '../app/ui.js'
import {
  BODY_MORPHS,BODY_KEYS,G9_EXPRESSIONS,GENESIS_CLIPS,GENESIS_CLIP_TEMPLATES,HAIR_STYLES,HAIR_COLORS,CLOTHING_COLORS,characterConfig,
} from './controls.js'
import {LASH_TINTS} from './state.js'

const groupBy=(items,key='group')=>{const out={};for(const item of items)(out[item[key]]??=[]).push(item);return out}
const chip=(label,active,action,extra='')=>pressed(btn(label,action,'','chip',extra),active)
const chipRow=(label,buttons)=>attr(div('chip-grid',...buttons),{role:'group','aria-label':label})
const colorInput=(value,onInput)=>{
  const el=h('input');el.type='color';el.value=value
  el.setAttribute('aria-label','Color');el.oninput=onInput
  return el
}
const colorLine=(label,value,onInput)=>h('label','line',span('line-label',label),colorInput(value,onInput))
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
    s.genesis.body=Object.fromEntries(BODY_KEYS.map(k=>[k,0]))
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
    s.genesis.hair={style:cfg.defaultHair,on:true,color:'#2a160c'}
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

// --- Pose / motion ---------------------------------------------------------
function motionPanel(ctx){
  const g=()=>ctx.s.genesis
  const panel=div('param-body')
  const custom=()=>g().motion.customClips||[]
  panel.append(div('pad stack',titleRow('Motion',button('Reset motion',()=>ctx.edit(s=>{
    s.genesis.motion={clip:'Idle',speed:1,playing:false,customClips:s.genesis.motion.customClips||[]}
  },'commit',{panel:true}),'RotateCcw','link'))))
  const allNames=()=>[...GENESIS_CLIPS,...custom().map(item=>item.name)]
  const taken=name=>allNames().some(n=>n.toLowerCase()===String(name||'').toLowerCase())
  panel.append(section(ctx,'Clip',[
    chipRow('Clip',GENESIS_CLIPS.map(name=>chip(name,g().motion.clip===name,()=>ctx.edit(s=>{s.genesis.motion.clip=name;if(name!=='Idle')s.genesis.motion.playing=true},'commit',{panel:true})))),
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

export function genesisPanel(ctx){
  if(ctx.tab==='Body')return bodyPanel(ctx)
  if(ctx.tab==='Face')return ctx.sub==='Expression'?expressionPanel(ctx):identityPanel(ctx)
  if(ctx.tab==='Eyes')return ctx.sub==='Gaze'?gazePanel(ctx):eyesPanel(ctx)
  if(ctx.tab==='Hair')return hairPanel(ctx)
  if(ctx.tab==='Style')return ctx.sub==='Scene'?scenePanel(ctx):skinPanel(ctx)
  if(ctx.tab==='Clothing')return clothingPanel(ctx)
  if(ctx.tab==='Pose')return motionPanel(ctx)
  return div('pad',info(''))
}