// Local GLB character panels in Humanoit's native tool-panel components:
// manifest-driven morphs, GNM identity/expression presets, iris/gaze, hair and
// brows/lashes, hands/feet shape and pose, skin/scene, garments and fabric dye,
// clip transport, secondary sway and animation library pages.
import {button,button as btn,colorPicker,div,h,info,section,select,slider,span,titleRow,toggle,pressed,attr,download} from '../app/ui.js'
import {glbCharacter} from './library.js'
import {voiceLibraryPanel} from '../app/recorded-voice.js'
import {meshSculptSection} from '../sculpt/brush-panel.js'
import {
  GLB_EXPRESSION_PRESETS,GLB_CLOTHING_PALETTE,GLB_LIGHTS,GLB_SKIN_PRESETS,
  GLB_BODY_DIALS,GLB_BODY_VOLUME,GLB_BODY_SCULPT,GLB_BODY_PRESETS,
  GLB_FACE_SHAPE,GLB_FACE_SCULPT,GLB_FACE_TRANSFORM,GLB_FACE_BLEND_PRESETS,
  GLB_CLIP_TEMPLATES,
} from './controls.js'
import {GLB_HAIR_COLORS,GLB_BROW_COLORS,LASH_TINTS,defaultGlbState} from './state.js'
import {GNM_BODY_EXPRESSION_PRESETS} from './expression-presets-body.js'

const chip=(label,active,action,extra='')=>pressed(btn(label,action,'','chip',extra),active)
const chipRow=(label,buttons)=>attr(div('chip-grid',...buttons),{role:'group','aria-label':label})
const row=(label,field)=>div('line',span('line-label',label),field)
const groupBy=(items,key='group')=>{const out={};for(const item of items)(out[item[key]]??=[]).push(item);return out}
const prettyName=name=>String(name||'').replace(/^Cloth_/,'').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
const zeroMap=list=>Object.fromEntries(list.map(item=>[item.id,0]))
const textInput=(value,placeholder,onChange)=>{
  const el=h('input');el.type='text';el.value=value??'';el.placeholder=placeholder||'';el.setAttribute('aria-label',placeholder||'Text')
  el.onchange=()=>onChange(el.value);return el
}

function recordOf(ctx){
  return glbCharacter(ctx.s.glb?.character)||ctx.stage?.figure?.characterInfo||null
}
function morphSpecs(ctx,group){
  const record=recordOf(ctx)
  const list=Array.isArray(record?.morphs)?record.morphs:[]
  return list.filter(item=>item.group===group)
}
function identityGroup(name){
  const match=name.match(/^GNM_Identity_(skel|body|face|hand|head|teeth|eyes)_/)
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

function bodyParamsPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Params',button('Reset body',()=>ctx.edit(s=>{s.glb.body=defaultGlbState(s.glb.character).body},'commit',{panel:true}),'RotateCcw','link'))))
  for(const [group,specs] of Object.entries(groupBy(GLB_BODY_DIALS))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'glb-body-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().body.dials[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.glb.body.dials[spec.id]=Number(value)||0},phase),{places:2})),true))
  }
  for(const [group,specs] of Object.entries(groupBy(GLB_BODY_VOLUME))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'glb-body-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().body.volume[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.glb.body.volume[spec.id]=Number(value)||0},phase),{places:2})),true))
  }
  const morphList=morphSpecs(ctx,'Body')
  panel.append(div('pad',info(morphList.length?'Proportion, volume and sculpt dials drive '+morphList.length+' authored body morph targets on every mesh; values blend to rest at 0%.':'Proportion dials drive the authored skeleton and weights; volume dials shape torso and limbs; every value blends to rest at 0%.')))
  return panel
}
function bodySculptPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Sculpt',button('Reset sculpt',()=>ctx.edit(s=>{s.glb.body.sculpt=zeroMap(GLB_BODY_SCULPT);s.glb.body.apply=true},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(div('pad',row('Apply Humanoit sculpt',toggle('Apply sculpt',g().body.apply!==false,on=>ctx.edit(s=>{s.glb.body.apply=on},'commit',{panel:true})))))
  for(const [group,specs] of Object.entries(groupBy(GLB_BODY_SCULPT))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'glb-body-sculpt-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().body.sculpt[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.glb.body.sculpt[spec.id]=Number(value)||0},phase),{places:2})),group!=='Lower body'))
  }
  panel.append(div('pad',info('Regional sculpt offsets apply after the proportion fit and combine with the volume dials.')))
  return panel
}
function bodyBlendPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  const reset=s=>{const d=defaultGlbState(s.glb.character).body;s.glb.body=d}
  panel.append(div('pad stack',titleRow('Blend',button('Reset blend',()=>ctx.edit(reset,'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Blend',[
    row('Apply body',toggle('Apply body blend',g().body.apply!==false,on=>ctx.edit(s=>{s.glb.body.apply=on},'commit',{panel:true}))),
    slider(ctx,{id:'glb-body-blend',label:'Blend amount',unit:'x',step:0.01,min:0,max:1},()=>g().body.blend,(value,phase)=>ctx.edit(s=>{s.glb.body.blend=Number(value)||0},phase),{places:2}),
    info('Blend interpolates every proportion, volume and sculpt dial between the authored body (0%) and the shaped body (100%).'),
  ],true))
  const matches=preset=>{
    const body=g().body
    const eq=(map,values)=>Object.keys(values).every(k=>Math.abs((Number(map?.[k])||0)-(Number(values[k])||0))<1e-6)&&Object.keys(map||{}).every(k=>k in values||Math.abs(Number(map[k])||0)<1e-6)
    return eq(body.dials,preset.dials||{})&&eq(body.volume,preset.volume||{})&&eq(body.sculpt,preset.sculpt||{})&&Math.abs(body.blend-1)<1e-6
  }
  panel.append(section(ctx,'Body presets',[
    chipRow('Body presets',Object.entries(GLB_BODY_PRESETS).map(([id,preset])=>chip(preset.label,matches(preset),()=>ctx.edit(s=>{
      const d=defaultGlbState(s.glb.character).body
      Object.assign(d.dials,preset.dials||{})
      Object.assign(d.volume,preset.volume||{})
      Object.assign(d.sculpt,preset.sculpt||{})
      d.blend=1;d.apply=true
      s.glb.body=d
    },'commit',{panel:true})))),
  ],true))
  return panel
}
function bodyMeasurePanel(ctx){
  const panel=div('param-body')
  const table=div('read-table')
  const refresh=()=>{
    const list=ctx.stage?.figure?.bodyMeasurements?.()||[]
    if(!list.length){table.replaceChildren(info('Body measurements are available when a Local GLB character is loaded.'));return}
    table.replaceChildren(...list.map(r=>div('read-row',span('metric-name',r.label),span('number',r.value.toFixed(1)+' '+r.unit))))
  }
  ctx.watch(refresh)
  panel.append(div('pad stack',titleRow('Measure')),section(ctx,'Standing measurements',[
    table,info('Measurements follow the current body dials, blend and limb shape.'),
  ],true))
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

// --- Face: Shape / Precision / Transform / Sculpt / Blend / Features / Measure
function faceShapePanel(ctx){
  const g=()=>ctx.s.glb
  const isGnm=morphSpecs(ctx,'Identity').length>0
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Shape',button('Reset shape',()=>ctx.edit(s=>{s.glb.face.shape=zeroMap(GLB_FACE_SHAPE);s.glb.face.apply=true},'commit',{panel:true}),'RotateCcw','link'))))
  for(const [group,specs] of Object.entries(groupBy(GLB_FACE_SHAPE))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'glb-face-shape-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().face.shape[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.glb.face.shape[spec.id]=Number(value)||0},phase),{places:2})),true))
  }
  const isBodyGnm=morphSpecs(ctx,'Identity').some(spec=>spec.name.startsWith('GNM_Identity_face_'))
  panel.append(div('pad',info(isGnm?'Shape dials are resolved into region-matched combinations of the '+(isBodyGnm?'100 GNM Body face identity PCs.':'170 GNM identity head PCs.'):'Shape dials drive the facial rig bones on this non-GNM head.')))
  return panel
}
function precisionPanel(ctx){
  const ui=ctx.glbUi??={}
  const groups=['Identity','Expression','Tongue'].filter(group=>morphSpecs(ctx,group).length)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Precision')))
  if(!groups.length){panel.append(div('pad',info('This character has no morph parameters to refine.')));return panel}
  if(!ui.precisionGroup||!groups.includes(ui.precisionGroup))ui.precisionGroup=groups[0]
  const specs=morphSpecs(ctx,ui.precisionGroup)
  const names=specs.map(item=>item.name)
  const key='precisionName_'+ui.precisionGroup
  if(!ui[key]||!names.includes(ui[key]))ui[key]=names[0]
  const current=specs.find(item=>item.name===ui[key])||specs[0]
  const g=()=>ctx.s.glb
  const read=()=>Number(g().morphs[current.name])||0
  const write=(value,phase)=>ctx.edit(s=>{
    if(Math.abs(value)<1e-6)delete s.glb.morphs[current.name];else s.glb.morphs[current.name]=value
  },phase)
  panel.append(section(ctx,'Parameter',[
    select('Precision group',groups.map(group=>[group,group]),ui.precisionGroup,value=>{ui.precisionGroup=value;ctx.panel(true)},'fill'),
    select('Precision parameter',specs.map(spec=>[spec.name,pretty(spec.name,spec.label)]),current.name,value=>{ui[key]=value;ctx.panel(true)},'fill'),
    slider(ctx,{id:'glb-precision',label:pretty(current.name,current.label),unit:'',step:0.01,min:current.min,max:current.max},read,write,{places:3}),
  ],true))
  let pair=null
  if(current.name.endsWith('_l'))pair=current.name.slice(0,-2)+'_r'
  else if(current.name.endsWith('_r'))pair=current.name.slice(0,-2)+'_l'
  const tools=[button('Zero parameter',()=>ctx.edit(s=>{delete s.glb.morphs[current.name]},'commit',{panel:true}),'RotateCcw','secondary fill')]
  if(pair&&names.includes(pair))tools.push(button('Match opposite side',()=>ctx.edit(s=>{
    const value=Number(s.glb.morphs[current.name])||0
    if(Math.abs(value)<1e-6)delete s.glb.morphs[pair];else s.glb.morphs[pair]=value
  },'commit',{panel:true}),'ArrowRightLeft','secondary fill'))
  panel.append(section(ctx,'Refine',[
    ...tools,
    info(pair&&names.includes(pair)?'Fine 0.01 steps; the opposite side parameter is '+pretty(pair)+'.':'Fine 0.01 numeric steps with direct entry.'),
  ],true))
  const active=Object.entries(g().morphs).filter(([name,value])=>specs.some(spec=>spec.name===name)&&Math.abs(value)>1e-6)
  panel.append(section(ctx,'Active ('+active.length+')',[active.length?div('hint',active.map(([name,value])=>pretty(name)+' '+Number(value).toFixed(3)).join(', ')):info('No parameters are set in this group.')],true))
  return panel
}
function transformPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  const reset=s=>{s.glb.face.transform=zeroMap(GLB_FACE_TRANSFORM)}
  panel.append(div('pad stack',titleRow('Transform',button('Reset transform',()=>ctx.edit(reset,'commit',{panel:true}),'RotateCcw','link'))))
  const presets={Front:{yaw:0,pitch:0,roll:0},'Turn left':{yaw:35},'Turn right':{yaw:-35},Tilt:{roll:15},Nod:{pitch:15},'Look up':{pitch:-15}}
  panel.append(section(ctx,'Head pose',[
    chipRow('Pose presets',Object.entries(presets).map(([label,value])=>chip(label,false,()=>ctx.edit(s=>{
      s.glb.face.transform={...zeroMap(GLB_FACE_TRANSFORM),shiftX:s.glb.face.transform.shiftX,shiftY:s.glb.face.transform.shiftY,...value}
    },'commit',{panel:true})))),
    ...GLB_FACE_TRANSFORM.map(spec=>slider(ctx,{id:'glb-face-transform-'+spec.id,label:spec.label,unit:spec.unit,step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().face.transform[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.glb.face.transform[spec.id]=Number(value)||0},phase),{places:spec.unit==='m'?3:0})),
  ],true))
  return panel
}
function faceSculptPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Sculpt',button('Reset sculpt',()=>ctx.edit(s=>{s.glb.face.sculpt=zeroMap(GLB_FACE_SCULPT);s.glb.face.apply=true},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(div('pad',row('Apply sculpt',toggle('Apply face sculpt',g().face.apply!==false,on=>ctx.edit(s=>{s.glb.face.apply=on},'commit',{panel:true})))))
  for(const [group,specs] of Object.entries(groupBy(GLB_FACE_SCULPT))){
    panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'glb-face-sculpt-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},
      ()=>Number(g().face.sculpt[spec.id])||0,(value,phase)=>ctx.edit(s=>{s.glb.face.sculpt[spec.id]=Number(value)||0},phase),{places:2})),true))
  }
  panel.append(div('pad',info('Regional facial sculpting moves and scales the authored face rig bones.')))
  panel.append(meshSculptSection(ctx,'glb'))
  return panel
}
function faceBlendPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Blend',button('Reset blend',()=>ctx.edit(s=>{s.glb.face.shape=zeroMap(GLB_FACE_SHAPE);s.glb.face.blend=1;s.glb.face.apply=true},'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Blend',[
    row('Apply face',toggle('Apply face blend',g().face.apply!==false,on=>ctx.edit(s=>{s.glb.face.apply=on},'commit',{panel:true}))),
    slider(ctx,{id:'glb-face-blend',label:'Blend amount',unit:'x',step:0.01,min:0,max:1},()=>g().face.blend,(value,phase)=>ctx.edit(s=>{s.glb.face.blend=Number(value)||0},phase),{places:2}),
    info('Blend fades the shape and sculpt shaping between the authored face (0%) and the full shape (100%).'),
  ],true))
  panel.append(section(ctx,'Shape presets',[
    chipRow('Shape presets',Object.entries(GLB_FACE_BLEND_PRESETS).map(([label,preset])=>chip(label,false,()=>ctx.edit(s=>{
      const shape=zeroMap(GLB_FACE_SHAPE);Object.assign(shape,preset);s.glb.face.shape=shape;s.glb.face.blend=1;s.glb.face.apply=true
    },'commit',{panel:true})))),
  ],true))
  return panel
}
function featuresPanel(ctx){
  const g=()=>ctx.s.glb
  const panel=div('param-body')
  const tongueList=morphSpecs(ctx,'Tongue')
  panel.append(div('pad stack',titleRow('Features',button('Reset features',()=>ctx.edit(s=>{
    const d=defaultGlbState(s.glb.character)
    s.glb.face.features=d.face.features
    s.glb.hair.brows=true;s.glb.hair.lashes=true;s.glb.hair.browColor='#000000'
    s.glb.look.eye.lash='Black';s.glb.look.eye.wetness=0.5
  },'commit',{panel:true}),'RotateCcw','link'))))
  panel.append(section(ctx,'Brows & lashes',[
    row('Brows',toggle('Show brows',g().hair.brows!==false,on=>ctx.edit(s=>{s.glb.hair.brows=on},'commit',{panel:true}))),
    row('Lashes',toggle('Show lashes',g().hair.lashes!==false,on=>ctx.edit(s=>{s.glb.hair.lashes=on},'commit',{panel:true}))),
    colorPicker(ctx,'Brow colour',GLB_BROW_COLORS.map(item=>item.hex),()=>g().hair.browColor,(hex,phase)=>ctx.edit(s=>{s.glb.hair.browColor=String(hex).toLowerCase()},phase)),
    chipRow('Lash tint',LASH_TINTS.map(name=>chip(name,g().look.eye.lash===name,()=>ctx.edit(s=>{s.glb.look.eye.lash=name},'commit',{panel:true})))),
  ],true))
  panel.append(section(ctx,'Eyes',[
    slider(ctx,{id:'glb-feature-iris-hue',label:'Iris hue',unit:'deg',step:5,min:-180,max:180},()=>g().look.eye.hue,(value,phase)=>ctx.edit(s=>{s.glb.look.eye.hue=Number(value)||0},phase),{places:0}),
    slider(ctx,{id:'glb-feature-pupil',label:'Pupil',unit:'x',step:0.05,min:1,max:2},()=>g().look.eye.pupil,(value,phase)=>ctx.edit(s=>{s.glb.look.eye.pupil=Number(value)||1},phase),{places:2}),
    slider(ctx,{id:'glb-feature-wetness',label:'Wetness',unit:'',step:0.05,min:0,max:1},()=>g().look.eye.wetness,(value,phase)=>ctx.edit(s=>{s.glb.look.eye.wetness=Number(value)||0},phase),{places:2}),
  ],true))
  const LIP_PALETTE=['#b64f5b','#8e3c47','#d17a85','#c96f7f','#7a3b46','#e0a0a8']
  panel.append(section(ctx,'Teeth & lips',[
    slider(ctx,{id:'glb-teeth-whiten',label:'Teeth whiten',unit:'',step:0.05,min:0,max:1},()=>g().face.features.teethWhiten,(value,phase)=>ctx.edit(s=>{s.glb.face.features.teethWhiten=Number(value)||0},phase),{places:2}),
    slider(ctx,{id:'glb-lip-tint',label:'Lip tint',unit:'',step:0.05,min:0,max:1},()=>g().face.features.lipTint,(value,phase)=>ctx.edit(s=>{s.glb.face.features.lipTint=Number(value)||0},phase),{places:2}),
    colorPicker(ctx,'Lip colour',LIP_PALETTE,()=>g().face.features.lipColor,(hex,phase)=>ctx.edit(s=>{s.glb.face.features.lipColor=String(hex).toLowerCase()},phase)),
    info('Teeth whitening grades the authored teeth maps; lip tint grades the authored Lips material on the source head.'),
  ],true))
  if(tongueList.length)panel.append(section(ctx,'Tongue',tongueList.map(spec=>slider(ctx,{id:'glb-feature-'+spec.name,label:pretty(spec.name,spec.label),unit:'',step:spec.step,min:spec.min,max:spec.max},
    ()=>Number(g().morphs[spec.name])||0,(value,phase)=>ctx.edit(s=>{const map=s.glb.morphs;if(value<1e-6)delete map[spec.name];else map[spec.name]=value},phase),{places:2})),true))
  return panel
}
function faceMeasurePanel(ctx){
  const panel=div('param-body')
  const table=div('read-table')
  const refresh=()=>{
    const list=ctx.stage?.figure?.faceMeasurements?.()||[]
    if(!list.length){table.replaceChildren(info('Face measurements are available when a Local GLB character is loaded.'));return}
    table.replaceChildren(...list.map(r=>div('read-row',span('metric-name',r.label),span('number',r.value.toFixed(1)+' '+r.unit))))
  }
  ctx.watch(refresh)
  panel.append(div('pad stack',titleRow('Measure')),section(ctx,'Face measurements',[
    table,info('Facial landmarks follow the current identity, shape, sculpt and head pose.'),
  ],true))
  return panel
}

function expressionPanel(ctx){
  const exprList=morphSpecs(ctx,'Expression')
  const tongueList=morphSpecs(ctx,'Tongue')
  const ui=ctx.glbUi??={}
  const names=exprList.map(item=>item.name)
  if(!ui.expression||!names.includes(ui.expression))ui.expression=names[0]||''
  const isBodyGnm=exprList.some(spec=>spec.name.startsWith('GNM_left_eye_region_')||spec.name.startsWith('GNM_lower_face_region_'))
  const presetTable=isBodyGnm?GNM_BODY_EXPRESSION_PRESETS:GLB_EXPRESSION_PRESETS
  const presetKeys=[...names,...tongueList.map(item=>item.name)]
  const available=new Set(presetKeys)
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
      chipRow('Expression presets',Object.keys(presetTable).map(name=>chip(name,g().face.expressionChip===name,()=>ctx.edit(s=>{
        for(const key of presetKeys)delete s.glb.morphs[key]
        const preset=presetTable[name]||{}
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
  const base=Array.isArray(record?.clips)&&record.clips.length?record.clips.slice():[]
  const custom=Array.isArray(ctx.s.glb?.motion?.customClips)?ctx.s.glb.motion.customClips:[]
  for(const item of custom){
    if(base.some(row=>row.name===item.name))continue
    base.push({name:item.name,loop:item.loop!==false,duration:item.duration,kind:'custom',template:item.template,amplitude:item.amplitude})
  }
  if(base.length)return base
  const live=ctx.stage?.figure?.clips||[]
  return live.map(name=>({name,loop:true,duration:ctx.stage?.figure?.currentClip===name?ctx.stage?.figure?.clipDuration:0}))
}
function resetMotionState(s){
  const d=defaultGlbState(s.glb.character).motion
  s.glb.motion={...d,customClips:structuredClone(s.glb.motion.customClips||[]),clip:'',playing:false,speed:1,loop:true,time:0}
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
    resetMotionState(s)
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
    resetMotionState(s)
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
function clipNameTaken(ctx,name){
  return clipInfos(ctx).some(item=>item.name.toLowerCase()===String(name||'').toLowerCase())
}
function nextClipName(ctx){
  for(let i=1;i<9;i++){const name='Custom '+i;if(!clipNameTaken(ctx,name))return name}
  return 'Custom clip'
}
function authorSection(ctx){
  const ui=ctx.glbUi??={}
  const draft=ui.clipDraft??={template:'wave',name:'',duration:2,amplitude:0.6,loop:true}
  if(!draft.name||clipNameTaken(ctx,draft.name))draft.name=nextClipName(ctx)
  ui.clipDraft=draft
  return section(ctx,'Author clip',[
    select('Clip template',GLB_CLIP_TEMPLATES.map(item=>[item.id,item.label]),draft.template,value=>{draft.template=value;ctx.panel(true)},'fill'),
    row('Clip name',textInput(draft.name,'Clip name',value=>{draft.name=String(value||'').trim().slice(0,60)||nextClipName(ctx)})),
    slider(ctx,{id:'glb-clip-duration',label:'Duration',unit:'s',step:0.1,min:1,max:12},()=>draft.duration,(value)=>draft.duration=Number(value)||2,{places:1}),
    slider(ctx,{id:'glb-clip-amplitude',label:'Amplitude',unit:'',step:0.05,min:0.05,max:1},()=>draft.amplitude,(value)=>draft.amplitude=Number(value)||0.5,{places:2}),
    row('Loop clip',toggle('Loop authored clip',draft.loop!==false,on=>{draft.loop=on})),
    button('Add authored clip',()=>{
      const name=String(draft.name||'').trim()
      if(!/^[A-Za-z0-9 ._-]{1,60}$/.test(name)){ctx.notify?.('Choose a clip name with letters, numbers, spaces or ._-');return}
      if(clipNameTaken(ctx,name)){ctx.notify?.('That clip name is already in the library.');return}
      const item={name,template:draft.template,duration:Number(draft.duration)||2,amplitude:Number(draft.amplitude)||0.5,loop:draft.loop!==false}
      const next=draft.template
      ui.clipDraft={template:next,name:'',duration:item.duration,amplitude:item.amplitude,loop:item.loop}
      ctx.edit(s=>{s.glb.motion.customClips.push(item);s.glb.motion.clip=name;s.glb.motion.time=0;s.glb.motion.playing=false},'commit',{panel:true})
    },'Plus','secondary fill'),
    info('Authored clips are generated on the character rig from the selected template, duration and amplitude, and are saved with the project.'),
  ],true)
}
function customClipRows(ctx){
  const list=Array.isArray(ctx.s.glb?.motion?.customClips)?ctx.s.glb.motion.customClips:[]
  if(!list.length)return info('No authored clips yet. Add one above to extend the clip library.')
  return list.map(item=>row(item.name,
    div('line-actions',
      chip('Select',ctx.s.glb.motion.clip===item.name,()=>ctx.edit(s=>{s.glb.motion.clip=item.name;s.glb.motion.time=0;s.glb.motion.playing=true},'commit',{panel:true})),
      span('hint',item.template+' - '+Number(item.duration).toFixed(1)+' s - '+Number(item.amplitude).toFixed(2)),
      button('Remove',()=>ctx.edit(s=>{
        s.glb.motion.customClips=s.glb.motion.customClips.filter(c=>c.name!==item.name)
        if(s.glb.motion.clip===item.name){s.glb.motion.clip='';s.glb.motion.playing=false;s.glb.motion.time=0}
      },'commit',{panel:true}),'Trash2','link'))))
}
function speakPreview(ctx,draft){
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
  const ui=ctx.glbUi??={}
  const draft=ui.voice??={text:'Hello, welcome to Humanoit.',rate:1,pitch:1}
  ui.voice=draft
  const area=h('textarea','voice-line')
  area.rows=3;area.value=draft.text;area.setAttribute('aria-label','Voice line')
  area.oninput=()=>{draft.text=area.value}
  return div('param-body',
    div('pad stack',titleRow('Voice')),
    section(ctx,'Voice preview',[
      row('Line',area),
      slider(ctx,{id:'glb-voice-rate',label:'Rate',unit:'x',step:0.05,min:0.5,max:2},()=>draft.rate,(value)=>draft.rate=Number(value)||1,{places:2}),
      slider(ctx,{id:'glb-voice-pitch',label:'Pitch',unit:'x',step:0.05,min:0,max:2},()=>draft.pitch,(value)=>draft.pitch=Number(value)||1,{places:2}),
      div('line-actions',
        button('Speak with clip',()=>{
          ctx.edit(s=>{const g=s.glb;if(!g.motion.clip)g.motion.clip=currentClip(ctx);g.motion.playing=true},'commit',{panel:true})
          speakPreview(ctx,draft)
        },'Play','secondary fill'),
        button('Stop voice',()=>{
          try{window.speechSynthesis?.cancel()}catch{}
          ctx.edit(s=>{s.glb.motion.playing=false},'commit',{panel:true})
        },'Square','secondary fill')),
      info('Uses the browser speech synthesizer alongside the selected skeletal clip. Local GLB files carry skeletal clips rather than recorded audio.'),
    ],true))
}
function contactsPanel(ctx){
  const ui=ctx.glbUi??={}
  const clips=clipInfos(ctx)
  const names=clips.map(item=>item.name)
  const active=currentClip(ctx)
  if(!ui.contactClip||!names.includes(ui.contactClip))ui.contactClip=active
  const reports=ui.contacts??={}
  ui.contacts=reports
  const selected=ui.contactClip
  const report=reports[selected]
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Contacts')))
  panel.append(section(ctx,'Foot contact check',[
    select('Contact clip',names.map(name=>[name,name]),selected,value=>{ui.contactClip=value;ctx.panel(true)},'fill'),
    button('Analyze clip contacts',()=>{
      const result=ctx.stage?.figure?.analyzeContacts?.(selected)
      if(!result){ctx.notify?.('Select an animated clip first.');return}
      reports[result.clip]=result
      ctx.panel(true)
    },'Activity','secondary fill'),
    report?div('read-table',
      div('read-row',span('metric-name','Left foot contact'),span('number',Math.round(report.leftContact*100)+'%')),
      div('read-row',span('metric-name','Right foot contact'),span('number',Math.round(report.rightContact*100)+'%')),
      div('read-row',span('metric-name','Lowest foot clearance'),span('number',report.minClearanceMm.toFixed(1)+' mm')),
      div('read-row',span('metric-name','Lowest double-foot clearance'),span('number',report.maxLowestClearanceMm.toFixed(1)+' mm')),
      div('read-row',span('metric-name','Samples'),span('number',report.steps+' at '+report.duration.toFixed(2)+' s')),
    ):info('Choose a clip and run the contact check to sample its foot timing.'),
  ],true))
  const meta=clips.find(item=>item.name===selected)
  if(meta)panel.append(section(ctx,'Clip metadata',[
    row('Kind',span('hint',meta.kind||'embedded')),
    row('Loop',span('hint',meta.loop===false?'one shot':'loop')),
    row('In place',span('hint',meta.in_place===false?'travel':'in place')),
  ],true))
  return panel
}
async function exportRigged(ctx){
  const figure=ctx.stage?.figure
  if(!figure?.exportRiggedGlb){ctx.notify?.('No Local GLB character is loaded.');return}
  const run=async()=>{
    const bytes=await figure.exportRiggedGlb()
    const filename=String(ctx.s.name||'character').replace(/[^A-Za-z0-9._-]+/g,'-')+'.glb'
    await download(bytes,filename,'model/gltf-binary')
  }
  if(ctx.task)return ctx.task('Exporting rigged GLB.',run)
  return run()
}
function bakePanel(ctx){
  const clips=clipInfos(ctx)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Bake & export')))
  panel.append(section(ctx,'Export',[
    button('Download rigged GLB',()=>exportRigged(ctx),'PersonStanding','secondary fill'),
    button('Download project (.zip)',()=>ctx.downloadProject?.(),'Download','secondary fill'),
    button('Capture PNG',()=>ctx.capture?.(),'Camera','secondary fill'),
    info('The rigged GLB embeds the authored meshes, skeleton, materials, morph targets and '+clips.length+' clip'+(clips.length===1?'':'s')+' (including authored clips). Project archives keep the full Local GLB editor state.'),
  ],true))
  return panel
}
function animationPanel(ctx,sub){
  if(sub==='Voice')return voiceLibraryPanel(ctx,'glb')
  if(sub==='Contacts')return contactsPanel(ctx)
  if(sub==='Bake')return bakePanel(ctx)
  const panel=div('param-body')
  const g=()=>ctx.s.glb
  const clips=clipInfos(ctx)
  const active=currentClip(ctx)
  const playing=!!g().motion.playing
  panel.append(div('pad stack',titleRow('Animation',span('hint',clips.length+' clip'+(clips.length===1?'':'s')))))
  if(!clips.length){panel.append(div('pad',info('This character carries no animation clips.')));return panel}
  panel.append(section(ctx,'Library',[
    chipRow('Clip library',clips.map(item=>chip(item.name,active===item.name,()=>ctx.edit(s=>{s.glb.motion.clip=item.name;s.glb.motion.time=0;s.glb.motion.playing=true},'commit',{panel:true})))),
    chipRow('Playback',[
      chip('Play',playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=true},'commit',{panel:true})),
      chip('Pause',!playing,()=>ctx.edit(s=>{if(!s.glb.motion.clip)s.glb.motion.clip=active;s.glb.motion.playing=false},'commit',{panel:true})),
    ]),
    info("Clips play on the character's own rig; choose a clip above to start it."),
  ],true))
  panel.append(section(ctx,'Clips',clips.map(item=>{
    const duration=Number.isFinite(item.duration)&&item.duration>0?item.duration:clipDuration(ctx,item.name)
    return row(item.name,span('hint',(duration>0?duration.toFixed(2)+' s':'embedded')+(item.loop===false?' - one shot':' - loop')+(item.kind?' - '+item.kind:'')))
  }),true))
  panel.append(authorSection(ctx))
  panel.append(section(ctx,'Authored clips ('+((g().motion.customClips||[]).length)+')',[customClipRows(ctx)],true))
  return panel
}

export function glbPanel(ctx){
  const tab=ctx.tab,sub=ctx.sub
  if(tab==='Body')return sub==='Sculpt'?bodySculptPanel(ctx):sub==='Blend'?bodyBlendPanel(ctx):sub==='Measure'?bodyMeasurePanel(ctx):bodyParamsPanel(ctx)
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
  if(tab==='Hands')return sub==='Pose'?limbPosePanel(ctx,'hands'):limbShapePanel(ctx,'hands')
  if(tab==='Feet')return sub==='Pose'?limbPosePanel(ctx,'feet'):limbShapePanel(ctx,'feet')
  if(tab==='Style')return sub==='Scene'?scenePanel(ctx):skinPanel(ctx)
  if(tab==='Clothing')return clothingPanel(ctx)
  if(tab==='Pose')return sub==='Motion'?motionPanel(ctx):sub==='Skeleton'?skeletonPanel(ctx):posePreviewPanel(ctx)
  if(tab==='Dynamics')return dynamicsPanel(ctx)
  if(tab==='Animation')return animationPanel(ctx,sub)
  return div('pad',info(''))
}
