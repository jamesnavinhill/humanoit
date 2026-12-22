// DAZ Studio bridge panels in Humanoit's native tool-panel components:
// full native tab/page set over the 143-bone/41-morph bridged G9 characters.
import {button,button as btn,div,h,info,section,select,slider,span,titleRow,toggle,pressed,attr,download} from '../app/ui.js'
import {dazMorphInfo,DAZ_FACE_SHAPE,DAZ_FACE_SCULPT,DAZ_FACE_TRANSFORM,DAZ_EXPRESSION_PRESETS,DAZ_CLIP_TEMPLATES,DAZ_LASH_TINTS,DAZ_BROW_TINTS,DAZ_PANEL_PAGES} from './controls.js'
import {dazCharacter} from './library.js'
import {voiceLibraryPanel} from '../app/recorded-voice.js'
import {meshSculptSection} from '../sculpt/brush-panel.js'

const chip=(label,active,action,extra='')=>pressed(btn(label,action,'','chip',extra),active)
const chipRow=(label,buttons)=>attr(div('chip-grid',...buttons),{role:'group','aria-label':label})
const row=(label,field)=>div('line',span('line-label',label),field)
const groupBy=(items,key='group')=>{const out={};for(const item of items)(out[item[key]]??=[]).push(item);return out}
const textInput=(value,placeholder,onChange)=>{const el=h('input');el.type='text';el.value=value??'';el.placeholder=placeholder||'';el.setAttribute('aria-label',placeholder||'Text');el.onchange=()=>onChange(el.value);return el}
const resetBtn=(label,fn)=>button(label,fn,'RotateCcw','link')
const titleBtn=(title,label,fn)=>titleRow(title,resetBtn(label,fn))
const value=(v)=>Number.isFinite(Number(v))?Number(v):0

function availableMorphs(ctx){
  const info=dazCharacter(ctx.s.daz?.character)
  if(Array.isArray(info?.morphs)&&info.morphs.length)return info.morphs.map(item=>item.name||item).filter(name=>typeof name==='string')
  return (ctx.stage?.figure?.morphNames||[]).slice()
}
const infos=ctx=>availableMorphs(ctx).map(dazMorphInfo)
const BODY_GROUPS=['Proportion','Body shape','Head','Other']

// --- Body ------------------------------------------------------------------
function bodyPanel(ctx){
  const panel=div('param-body')
  const specs=infos(ctx).filter(spec=>spec.group!=='Expression')
  panel.append(div('pad stack',titleBtn('Morphs','Reset body',()=>ctx.edit(s=>{for(const name of Object.keys(s.daz.morphs))if(dazMorphInfo(name).group!=='Expression')delete s.daz.morphs[name]},'commit',{panel:true}))))
  if(!specs.length){panel.append(div('pad',info(ctx.s.daz.character?'This character has no body morphs exported.':'No DAZ bridge character is selected.')));return panel}
  const grouped=groupBy(specs)
  for(const group of BODY_GROUPS){
    if(!grouped[group])continue
    panel.append(section(ctx,group,grouped[group].map(spec=>slider(ctx,{id:'daz-morph-'+spec.key,label:spec.label,unit:'',step:0.05,min:0,max:1},
      ()=>value(ctx.s.daz.morphs[spec.key]),(v,phase)=>ctx.edit(s=>{const n=Number(v)||0;if(n<0.0005)delete s.daz.morphs[spec.key];else s.daz.morphs[spec.key]=n},phase),{places:2})),true))
  }
  return panel
}
function bodySculptPanel(ctx){
  const panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Sculpt','Reset sculpt',()=>ctx.edit(s=>{s.daz.meshSculpt={points:[]}},'commit',{panel:true}))))
  panel.append(div('pad',info('Freehand brush edits the bridged G9 skin mesh directly; offsets are stored in the project and exported in the rigged GLB.')))
  panel.append(meshSculptSection(ctx,'daz'))
  return panel
}
const BODY_PRESETS={
  Neutral:{},
  Athletic:{body_bs_ProportionHeight:0.1,body_bs_ProportionShoulderWidth:0.35,body_bs_ProportionChestWidth:0.25,body_bs_ProportionLegsLength:0.15,BaseFeminine_body_bs_Body:0.25},
  Curvy:{BaseFeminine_body_bs_Body:0.7,body_bs_ProportionSmallerBO:0.5,body_bs_ProportionTorsoLength:-0.05,body_bs_ProportionShoulderWidth:-0.05},
  Tall:{body_bs_ProportionHeight:0.55,body_bs_ProportionLegsLength:0.5,body_bs_ProportionArmsLength:0.2},
  Petite:{body_bs_ProportionHeight:-0.45,body_bs_ProportionLegsLength:-0.35,body_bs_ProportionTorsoLength:-0.15,body_bs_ProportionArmsLength:-0.12},
}
function bodyBlendPanel(ctx){
  const panel=div('param-body'),g=()=>ctx.s.daz
  const specs=availableMorphs(ctx)
  panel.append(div('pad stack',titleBtn('Blend','Reset blend',()=>ctx.edit(s=>{s.daz.bodyBlend=1;for(const name of Object.keys(s.daz.morphs))if(dazMorphInfo(name).group!=='Expression')delete s.daz.morphs[name]},'commit',{panel:true}))))
  panel.append(section(ctx,'Blend',[
    row('Apply body morphs',toggle('Apply body morphs',g().bodyBlend>0,on=>ctx.edit(s=>{s.daz.bodyBlend=on?1:0},'commit',{panel:true}))),
    slider(ctx,{id:'daz-body-blend',label:'Blend amount',unit:'%',step:1,min:0,max:100},()=>Math.round(g().bodyBlend*100),(v,phase)=>ctx.edit(s=>{s.daz.bodyBlend=clamp01(Number(v)/100)},phase),{places:0}),
  ],true))
  panel.append(section(ctx,'Presets',[chipRow('Body presets',Object.entries(BODY_PRESETS).map(([id,vals])=>chip(id,g().bodyBlend===1&&Object.keys(vals).length&&Object.entries(vals).every(([k,v])=>Math.abs((g().morphs[k]||0)-v)<1e-4)||id==='Neutral'&&Object.keys(g().morphs).filter(k=>dazMorphInfo(k).group!=='Expression').length===0,()=>ctx.edit(s=>{
    for(const k of Object.keys(s.daz.morphs))if(dazMorphInfo(k).group!=='Expression')delete s.daz.morphs[k]
    for(const [k,v] of Object.entries(vals))if(specs.includes(k))s.daz.morphs[k]=v
    s.daz.bodyBlend=1
  },'commit',{panel:true}))))],true))
  return panel
}
const clamp01=v=>Math.min(1,Math.max(0,Number.isFinite(v)?v:0))
function measureTable(ctx,kind,fallback){
  const panel=div('param-body'),table=div('read-table')
  const refresh=()=>{
    const f=ctx.stage?.figure
    const list=kind==='face'?f?.faceMeasurements?.()||[]:kind==='hands'||kind==='feet'?f?.limbMeasurements?.(kind)||[]:f?.bodyMeasurements?.()||[]
    if(!list.length){table.replaceChildren(info(fallback));return}
    table.replaceChildren(...list.map(r=>div('read-row',span('metric-name',r.label),span('number',Number(r.value).toFixed(1)+' '+r.unit))))
  }
  ctx.watch(refresh)
  panel.append(div('pad stack',titleRow(kind==='face'?'Face measure':kind==='hands'?'Hands measure':kind==='feet'?'Feet measure':'Measure')),section(ctx,'Measurements',[table,info('Measurements follow the bridged skeleton and active morphs.')],true))
  return panel
}

// --- Face ------------------------------------------------------------------
function faceExpressionPanel(ctx){
  const specs=infos(ctx).filter(spec=>spec.group==='Expression'),ui=ctx.dazUi??={},g=()=>ctx.s.daz
  if(!ui.face||!specs.some(spec=>spec.key===ui.face))ui.face=specs[0]?.key||''
  const panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Expression','Reset expression',()=>ctx.edit(s=>{for(const name of Object.keys(s.daz.morphs))if(dazMorphInfo(name).group==='Expression')delete s.daz.morphs[name]},'commit',{panel:true}))))
  if(!specs.length){panel.append(div('pad',info(g().character?'This character has no expression morphs exported.':'No DAZ bridge character is selected.')));return panel}
  const names=new Set(specs.map(s=>s.key))
  panel.append(section(ctx,'Presets',[chipRow('Expression presets',Object.entries(DAZ_EXPRESSION_PRESETS).map(([name,vals])=>chip(name,Object.entries(vals).length>0&&Object.entries(vals).every(([k,v])=>Math.abs((g().morphs[k]||0)-v)<0.06)||name==='Neutral'&&Object.keys(g().morphs).filter(k=>dazMorphInfo(k).group==='Expression').length===0,()=>ctx.edit(s=>{
    for(const k of Object.keys(s.daz.morphs))if(dazMorphInfo(k).group==='Expression')delete s.daz.morphs[k]
    for(const [k,v] of Object.entries(vals))if(names.has(k))s.daz.morphs[k]=Math.max(0,Math.min(1,v))
    s.daz.face.expressionChip=name
  },'commit',{panel:true}))))],true))
  panel.append(div('pad stack',select('Expression parameter',specs.map(spec=>[spec.key,spec.label]),ui.face,v=>{ui.face=v;ctx.panel(true)},'fill')))
  const current=specs.find(spec=>spec.key===ui.face)||specs[0]
  panel.append(section(ctx,'Strength',[slider(ctx,{id:'daz-expression',label:current.label,unit:'',step:0.05,min:0,max:1},
    ()=>value(g().morphs[current.key]),(v,phase)=>ctx.edit(s=>{const n=Number(v)||0;if(n<0.0005)delete s.daz.morphs[current.key];else s.daz.morphs[current.key]=n},phase),{places:2})],true))
  const active=Object.entries(g().morphs).filter(([name,val])=>dazMorphInfo(name).group==='Expression'&&Number(val)>1e-4)
  panel.append(section(ctx,'Active expressions ('+active.length+')',[active.length?chipRow('Active expressions',active.map(([name,val])=>chip(dazMorphInfo(name).label+' '+Number(val).toFixed(2),ui.face===name,()=>{ui.face=name;ctx.panel(true)}))):info('No expression parameters are set.')],true))
  return panel
}
function faceShapePanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Shape','Reset shape',()=>ctx.edit(s=>{s.daz.face.shape={jawWidth:0,jawForward:0,chinLength:0,cheekVolume:0,faceWidth:0,browLift:0,noseWidth:0,lipFullness:0,eyeOpening:0,earScale:0};s.daz.face.apply=true},'commit',{panel:true}))))
  for(const [group,specs] of Object.entries(groupBy(DAZ_FACE_SHAPE)))panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'daz-face-shape-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},()=>value(g().face.shape[spec.id]),(v,phase)=>ctx.edit(s=>{s.daz.face.shape[spec.id]=Number(v)||0},phase),{places:2})),true))
  panel.append(div('pad',info('Shape dials move and scale the bridged G9 facial rig bones.')))
  return panel
}
function faceIdentityPanel(ctx){
  const specs=infos(ctx)
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Identity',span('hint',specs.length+' exported morphs'))))
  panel.append(section(ctx,'Bridge GLB',[info('This DAZ bridge GLB exports its body proportion/shape morphs and FACS expression targets. Identity shaping is live through Shape, Sculpt, Transform, Blend and the exported morph parameters.')],true))
  panel.append(section(ctx,'Available morph groups',[row('Body proportions',span('hint',String(specs.filter(s=>s.group==='Proportion').length)+' morphs')),row('Body shape',span('hint',String(specs.filter(s=>s.group==='Body shape').length)+' morphs')),row('Head',span('hint',String(specs.filter(s=>s.group==='Head').length)+' morphs')),row('FACS expression',span('hint',String(specs.filter(s=>s.group==='Expression').length)+' morphs'))],true))
  return panel
}
function facePrecisionPanel(ctx){
  const specs=infos(ctx).filter(s=>s.group==='Expression'||s.group==='Head'||s.group==='Body shape')
  const ui=ctx.dazUi??={},g=()=>ctx.s.daz
  if(!ui.precision||!specs.some(s=>s.key===ui.precision))ui.precision=specs[0]?.key||''
  const current=specs.find(s=>s.key===ui.precision)||specs[0]
  const panel=div('param-body')
  panel.append(div('pad stack',titleRow('Precision')))
  if(!current){panel.append(div('pad',info('This character has no morph parameters to refine.')));return panel}
  panel.append(div('pad stack',select('Precision parameter',specs.map(s=>[s.key,s.label]),ui.precision,v=>{ui.precision=v;ctx.panel(true)},'fill')))
  panel.append(section(ctx,'Parameter',[slider(ctx,{id:'daz-precision',label:current.label,unit:'',step:0.01,min:0,max:1},()=>value(g().morphs[current.key]),(v,phase)=>ctx.edit(s=>{const n=Number(v)||0;if(n<0.0005)delete s.daz.morphs[current.key];else s.daz.morphs[current.key]=n},phase),{places:3}),button('Zero parameter',()=>ctx.edit(s=>{delete s.daz.morphs[current.key]},'commit',{panel:true}),'RotateCcw','secondary fill')],true))
  return panel
}
function faceTransformPanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Transform','Reset transform',()=>ctx.edit(s=>{s.daz.face.transform={yaw:0,pitch:0,roll:0,shiftX:0,shiftY:0}},'commit',{panel:true}))))
  panel.append(section(ctx,'Head pose',DAZ_FACE_TRANSFORM.map(spec=>slider(ctx,{id:'daz-face-transform-'+spec.id,label:spec.label,unit:spec.unit,step:spec.step,min:spec.min,max:spec.max},()=>value(g().face.transform[spec.id]),(v,phase)=>ctx.edit(s=>{s.daz.face.transform[spec.id]=Number(v)||0},phase),{places:spec.unit==='m'?3:0})),true))
  return panel
}
function faceSculptPanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Sculpt','Reset sculpt',()=>ctx.edit(s=>{s.daz.face.sculpt={jawShift:0,jawScale:0,cheekLift:0,browTilt:0,eyelidOpen:0,lipWidth:0,earScale:0};s.daz.meshSculpt={points:[]};s.daz.face.apply=true},'commit',{panel:true}))))
  panel.append(div('pad',row('Apply face sculpt',toggle('Apply face sculpt',g().face.apply!==false,on=>ctx.edit(s=>{s.daz.face.apply=on},'commit',{panel:true})))))
  for(const [group,specs] of Object.entries(groupBy(DAZ_FACE_SCULPT)))panel.append(section(ctx,group,specs.map(spec=>slider(ctx,{id:'daz-face-sculpt-'+spec.id,label:spec.label,unit:'',step:spec.step,min:spec.min,max:spec.max},()=>value(g().face.sculpt[spec.id]),(v,phase)=>ctx.edit(s=>{s.daz.face.sculpt[spec.id]=Number(v)||0},phase),{places:2})),true))
  panel.append(div('pad',info('Regional facial sculpting moves and scales the bridged G9 face rig bones.')))
  panel.append(meshSculptSection(ctx,'daz'))
  return panel
}
function faceBlendPanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Blend','Reset blend',()=>ctx.edit(s=>{s.daz.face.blend=1;s.daz.face.apply=true;s.daz.meshSculpt={points:[]}},'commit',{panel:true}))))
  panel.append(section(ctx,'Blend',[row('Apply face shaping',toggle('Apply face shaping',g().face.apply!==false,on=>ctx.edit(s=>{s.daz.face.apply=on},'commit',{panel:true}))),slider(ctx,{id:'daz-face-blend',label:'Blend amount',unit:'%',step:1,min:0,max:100},()=>Math.round(g().face.blend*100),(v,phase)=>ctx.edit(s=>{s.daz.face.blend=clamp01(Number(v)/100)},phase),{places:0}),info('Blend fades shape and sculpt between the bridged face (0%) and the full shaping (100%).')],true))
  return panel
}
function faceFeaturesPanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Features','Reset features',()=>ctx.edit(s=>{s.daz.face.features={teethWhiten:0,lipTint:0}},'commit',{panel:true}))))
  panel.append(section(ctx,'Features',[slider(ctx,{id:'daz-teeth-whiten',label:'Teeth whiten',unit:'',step:0.05,min:0,max:1},()=>value(g().face.features.teethWhiten),(v,phase)=>ctx.edit(s=>{s.daz.face.features.teethWhiten=Number(v)||0},phase),{places:2}),info('Teeth whitening grades the bridged Teeth material live. Lip tone remains authored in the Head texture.')],true))
  return panel
}

// --- Eyes / Hair / Hands / Feet -------------------------------------------
function eyesIrisPanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Iris','Reset eyes',()=>ctx.edit(s=>{s.daz.look.eye={hue:0,pupil:1,wetness:0.5,lash:'#000000'};delete s.daz.morphs.facs_bs_EyeBlinkLeft;delete s.daz.morphs.facs_bs_EyeBlinkRight},'commit',{panel:true}))))
  panel.append(section(ctx,'Eye surface',[slider(ctx,{id:'daz-iris-hue',label:'Iris hue',unit:'deg',step:5,min:-180,max:180},()=>value(g().look.eye.hue),(v,phase)=>ctx.edit(s=>{s.daz.look.eye.hue=Number(v)||0},phase),{places:0}),slider(ctx,{id:'daz-iris-pupil',label:'Pupil',unit:'x',step:0.05,min:1,max:2},()=>value(g().look.eye.pupil),(v,phase)=>ctx.edit(s=>{s.daz.look.eye.pupil=Number(v)||1},phase),{places:2}),slider(ctx,{id:'daz-iris-wet',label:'Wetness',unit:'',step:0.05,min:0,max:1},()=>value(g().look.eye.wetness),(v,phase)=>ctx.edit(s=>{s.daz.look.eye.wetness=Number(v)||0},phase),{places:2})],true))
  panel.append(section(ctx,'Lash tint',[chipRow('Lash tint',DAZ_LASH_TINTS.map(([label,hex])=>chip(label,g().look.eye.lash===hex,()=>ctx.edit(s=>{s.daz.look.eye.lash=hex},'commit',{panel:true}))))],true))
  return panel
}
function eyesGazePanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Gaze','Center gaze',()=>ctx.edit(s=>{s.daz.face.gaze={yaw:0,pitch:0}},'commit',{panel:true}))))
  panel.append(section(ctx,'Gaze',[slider(ctx,{id:'daz-gaze-yaw',label:'Gaze H',unit:'deg',step:1,min:-35,max:35},()=>value(g().face.gaze.yaw),(v,phase)=>ctx.edit(s=>{s.daz.face.gaze.yaw=Number(v)||0},phase),{places:0}),slider(ctx,{id:'daz-gaze-pitch',label:'Gaze V',unit:'deg',step:1,min:-30,max:30},()=>value(g().face.gaze.pitch),(v,phase)=>ctx.edit(s=>{s.daz.face.gaze.pitch=Number(v)||0},phase),{places:0}),button('Center gaze',()=>ctx.edit(s=>{s.daz.face.gaze={yaw:0,pitch:0}},'commit',{panel:true}),'Crosshair','secondary fill')],true))
  return panel
}
function hairStylePanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Hairstyle','Reset hair',()=>ctx.edit(s=>{s.daz.hair={brows:true,lashes:true,color:'#2a160c'};s.daz.look.eye.lash='#000000'},'commit',{panel:true}))))
  panel.append(section(ctx,'Authored hair',[row('Eyebrow cards',toggle('Show brows',g().hair.brows!==false,on=>ctx.edit(s=>{s.daz.hair.brows=on},'commit',{panel:true}))),row('Eyelashes',toggle('Show lashes',g().hair.lashes!==false,on=>ctx.edit(s=>{s.daz.hair.lashes=on},'commit',{panel:true}))),info('This DAZ bridge GLB carries authored eyebrow cards and eyelashes but no scalp hair meshes.')],true))
  return panel
}
function browsLashesPanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Brows & lashes','Reset brows & lashes',()=>ctx.edit(s=>{s.daz.hair={brows:true,lashes:true,color:'#2a160c'};s.daz.look.eye.lash='#000000'},'commit',{panel:true}))))
  panel.append(section(ctx,'Visibility',[row('Lashes',toggle('Show lashes',g().hair.lashes!==false,on=>ctx.edit(s=>{s.daz.hair.lashes=on},'commit',{panel:true}))),row('Brows',toggle('Show brows',g().hair.brows!==false,on=>ctx.edit(s=>{s.daz.hair.brows=on},'commit',{panel:true})))],true))
  panel.append(section(ctx,'Brow colour',[chipRow('Brow tint',DAZ_BROW_TINTS.map(([label,hex])=>chip(label,g().hair.color===hex,()=>ctx.edit(s=>{s.daz.hair.color=hex},'commit',{panel:true}))))],true))
  panel.append(section(ctx,'Lash tint',[chipRow('Lash tint',DAZ_LASH_TINTS.map(([label,hex])=>chip(label,g().look.eye.lash===hex,()=>ctx.edit(s=>{s.daz.look.eye.lash=hex},'commit',{panel:true}))))],true))
  return panel
}
function limbPanel(ctx,part){
  const g=()=>ctx.s.daz,label=part==='hands'?'Hands':'Feet',cap=part==='hands'?'Hands':'Feet'
  const panel=div('param-body')
  panel.append(div('pad stack',titleBtn(cap+' shape','Reset '+part,()=>ctx.edit(s=>{s.daz[part]={scale:1,pose:0,spread:0}},'commit',{panel:true}))))
  panel.append(section(ctx,cap+' shape',[slider(ctx,{id:'daz-'+part+'-scale',label:part==='hands'?'Hand size':'Foot size',unit:'x',step:0.01,min:0.5,max:1.5},()=>value(g()[part].scale),(v,phase)=>ctx.edit(s=>{s.daz[part].scale=Number(v)||1},phase),{places:2})],true))
  panel.append(section(ctx,cap+' pose',[slider(ctx,{id:'daz-'+part+'-pose',label:part==='hands'?'Finger curl':'Toe curl',unit:'',step:0.05,min:0,max:1},()=>value(g()[part].pose),(v,phase)=>ctx.edit(s=>{s.daz[part].pose=Number(v)||0},phase),{places:2}),slider(ctx,{id:'daz-'+part+'-spread',label:part==='hands'?'Finger spread':'Toe spread',unit:'',step:0.05,min:-0.5,max:1},()=>value(g()[part].spread),(v,phase)=>ctx.edit(s=>{s.daz[part].spread=Number(v)||0},phase),{places:2}),button('Reset '+part+' pose',()=>ctx.edit(s=>{s.daz[part].pose=0;s.daz[part].spread=0},'commit',{panel:true}),'RotateCcw','secondary fill')],true))
  return panel
}

// --- Style / Clothing / Pose / Dynamics / Animation ------------------------
const SKIN_PRESETS=[{label:'Neutral',tone:0,warmth:0,saturation:1},{label:'Fair',tone:-0.14,warmth:0.05,saturation:1},{label:'Warm',tone:-0.04,warmth:0.10,saturation:1.08},{label:'Tan',tone:0.14,warmth:0.08,saturation:1.05},{label:'Deep',tone:0.32,warmth:0.06,saturation:1.05}]
function skinPanel(ctx){
  const g=()=>ctx.s.daz,look=()=>g().look.skin,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Skin','Reset skin',()=>ctx.edit(s=>{s.daz.look.skin={tone:0,warmth:0,saturation:1,gloss:1}},'commit',{panel:true}))))
  panel.append(section(ctx,'Tone presets',[chipRow('Skin tone',SKIN_PRESETS.map(p=>chip(p.label,Math.abs(look().tone-p.tone)<1e-6&&Math.abs(look().warmth-p.warmth)<1e-6&&Math.abs(look().saturation-p.saturation)<1e-6,()=>ctx.edit(s=>{Object.assign(s.daz.look.skin,{tone:p.tone,warmth:p.warmth,saturation:p.saturation})},'commit',{panel:true}))))],true))
  panel.append(section(ctx,'Skin grade',[slider(ctx,{id:'daz-skin-tone',label:'Tone',unit:'',step:0.01,min:-0.4,max:0.5},()=>look().tone,(v,phase)=>ctx.edit(s=>{s.daz.look.skin.tone=Number(v)||0},phase),{places:2}),slider(ctx,{id:'daz-skin-warmth',label:'Warmth',unit:'',step:0.01,min:-0.2,max:0.25},()=>look().warmth,(v,phase)=>ctx.edit(s=>{s.daz.look.skin.warmth=Number(v)||0},phase),{places:2}),slider(ctx,{id:'daz-skin-sat',label:'Saturation',unit:'',step:0.01,min:0.5,max:1.5},()=>look().saturation,(v,phase)=>ctx.edit(s=>{s.daz.look.skin.saturation=Number(v)||1},phase),{places:2}),slider(ctx,{id:'daz-skin-gloss',label:'Gloss',unit:'x',step:0.01,min:0.5,max:1.6},()=>look().gloss,(v,phase)=>ctx.edit(s=>{s.daz.look.skin.gloss=Number(v)||1},phase),{places:2})],true))
  return panel
}
const LIGHTS=[['nocturne','Nocturne'],['daylight','Daylight'],['sand','Sienna'],['graphite','Carbon'],['softbox','Softbox']]
function scenePanel(ctx){
  const look=()=>ctx.s.look,panel=div('param-body')
  panel.append(section(ctx,'Studio',[select('Light',LIGHTS,LIGHTS.some(([id])=>id===look().light)?look().light:'nocturne',v=>ctx.edit(s=>{s.look.light=v},'commit',{panel:true}),'fill'),row('Wireframe',toggle('Wireframe',look().shade==='wire',on=>ctx.edit(s=>{s.look.shade=on?'wire':'studio'},'commit',{panel:true}))),row('Floor shadow',toggle('Floor shadow',look().floor!==false,on=>ctx.edit(s=>{s.look.floor=on},'commit',{panel:true})))],true))
  return panel
}
function clothingPanel(ctx){
  const g=()=>ctx.s.daz,figure=ctx.stage?.figure,panel=div('param-body')
  const garments=Array.isArray(figure?.garments)?figure.garments:[]
  panel.append(div('pad stack',titleBtn('Outfit','Reset clothing',()=>ctx.edit(s=>{s.daz.clothing={on:true}},'commit',{panel:true}))))
  panel.append(section(ctx,'Dressing',[row('Show clothing',toggle('Show clothing',g().clothing.on!==false,on=>ctx.edit(s=>{s.daz.clothing.on=on},'commit',{panel:true}))),info(garments.length?'Detected garments: '+garments.join(', ')+'.':'No clothing meshes are present in this bridged GLB; the bridge exports the bare G9 character and materials. Any Cloth_/Top/Shirt/Shorts/Boots material on a bridged character is detected and dressed automatically.')],true))
  return panel
}
function clipEntries(ctx){
  const g=()=>ctx.s.daz,motion=g().motion||{}
  const out=[]
  for(const [id,label] of DAZ_CLIP_TEMPLATES)out.push({name:id,label,duration:id==='idle'?4:3,loop:id==='idle',kind:id==='idle'?'idle':id==='march'?'locomotion':'gesture',custom:false})
  for(const item of motion.customClips||[])out.push({name:item.name,label:item.name,duration:item.duration,loop:item.loop!==false,kind:'custom',custom:true})
  return out
}
function clipName(ctx,name){if(!name)return '';return clipEntries(ctx).find(c=>c.name===name)?.label||name}
function poseTransport(ctx,{quick=false}={}){
  const g=()=>ctx.s.daz,motion=()=>g().motion,clips=clipEntries(ctx),panel=div('param-body')
  const active=clips.some(c=>c.name===motion().clip)?motion().clip:''
  const playing=!!motion().playing
  if(quick)panel.append(div('pad stack',titleRow('Preview',span('hint',clips.length+' clips'))))
  if(quick){
    panel.append(section(ctx,'Quick clips',[chipRow('Quick clips',clips.map(c=>chip(c.label,active===c.name&&(playing||motion().clip===c.name),()=>ctx.edit(s=>{s.daz.motion.clip=c.name;s.daz.motion.time=0;s.daz.motion.playing=true},'commit',{panel:true})))),chipRow('Clip playback',[chip('Play',playing,()=>ctx.edit(s=>{if(!s.daz.motion.clip)s.daz.motion.clip=clips[0].name;s.daz.motion.playing=true},'commit',{panel:true})),chip('Pause',!playing,()=>ctx.edit(s=>{s.daz.motion.playing=false},'commit',{panel:true})),chip('Rest',!playing&&!motion().clip,()=>ctx.edit(s=>{s.daz.motion.clip='';s.daz.motion.playing=false;s.daz.motion.time=0},'commit',{panel:true}))]),info(playing?'Playing '+clipName(ctx,active)+'.':'Choose a clip or press Play.')],true))
    return panel
  }
  panel.append(div('pad stack',titleBtn('Motion','Reset motion',()=>ctx.edit(s=>{s.daz.motion.clip='';s.daz.motion.playing=false;s.daz.motion.speed=1;s.daz.motion.loop=true;s.daz.motion.time=0},'commit',{panel:true}))))
  panel.append(section(ctx,'Clip',[
    select('Animation clip',clips.map(c=>[c.name,c.label]),active,v=>ctx.edit(s=>{s.daz.motion.clip=v;s.daz.motion.time=0;s.daz.motion.playing=false},'commit',{panel:true}),'fill'),
    chipRow('Clip playback',[chip('Play',playing,()=>ctx.edit(s=>{if(!s.daz.motion.clip)s.daz.motion.clip=clips[0].name;s.daz.motion.playing=true},'commit',{panel:true})),chip('Pause',!playing,()=>ctx.edit(s=>{s.daz.motion.playing=false},'commit',{panel:true})),chip('Rest',!playing&&!motion().clip,()=>ctx.edit(s=>{s.daz.motion.clip='';s.daz.motion.playing=false;s.daz.motion.time=0},'commit',{panel:true}))]),
    row('Loop',toggle('Loop clip',motion().loop!==false,on=>ctx.edit(s=>{s.daz.motion.loop=on},'commit',{panel:true}))),
    slider(ctx,{id:'daz-motion-speed',label:'Speed',unit:'x',step:0.05,min:0.5,max:1.5},()=>value(motion().speed),(v,phase)=>ctx.edit(s=>{s.daz.motion.speed=Number(v)||1},phase),{places:2}),
    slider(ctx,{id:'daz-motion-time',label:'Time',unit:'s',step:0.01,min:0,max:Math.max(0.02,clips.find(c=>c.name===active)?.duration||3)},()=>value(motion().time),(v,phase)=>ctx.edit(s=>{s.daz.motion.time=Number(v)||0},phase),{places:2}),
  ],true))
  const ui=ctx.dazUi??={},draft=ui.clipDraft??={template:'wave',name:'',duration:2,amplitude:0.6,loop:true}
  if(!draft.name||clips.some(c=>c.name.toLowerCase()===draft.name.toLowerCase())){
    draft.name='Custom 1'
    if(clips.some(c=>c.name.toLowerCase()==='custom 1'))for(let i=2;i<9;i++){const n='Custom '+i;if(!clips.some(c=>c.name.toLowerCase()===n.toLowerCase())){draft.name=n;break}}
  }
  panel.append(section(ctx,'Author clip',[
    select('Clip template',DAZ_CLIP_TEMPLATES,draft.template,v=>{draft.template=v;ctx.panel(true)},'fill'),
    row('Clip name',textInput(draft.name,'Clip name',v=>{draft.name=String(v||'').trim().slice(0,60)||draft.name})),
    slider(ctx,{id:'daz-clip-duration',label:'Duration',unit:'s',step:0.1,min:1,max:12},()=>draft.duration,v=>draft.duration=Number(v)||2,{places:1}),
    slider(ctx,{id:'daz-clip-amplitude',label:'Amplitude',unit:'',step:0.05,min:0.05,max:1},()=>draft.amplitude,v=>draft.amplitude=Number(v)||0.5,{places:2}),
    row('Loop clip',toggle('Loop authored clip',draft.loop!==false,on=>{draft.loop=on})),
    button('Add authored clip',()=>{
      const name=String(draft.name||'').trim()
      if(!/^[A-Za-z0-9 ._-]{1,60}$/.test(name)){ctx.notify?.('Choose a clip name with letters, numbers, spaces or ._-');return}
      if(clips.some(c=>c.name.toLowerCase()===name.toLowerCase())){ctx.notify?.('That clip name is already in the library.');return}
      const item={name,template:draft.template,duration:Math.round(clamp01((draft.duration-1)/11)*11*10)/10+1,amplitude:Math.round(Math.max(.05,Math.min(1,draft.amplitude))*100)/100,loop:draft.loop!==false}
      item.duration=Math.round(Math.max(1,Math.min(12,Number(draft.duration)||2))*10)/10
      ctx.edit(s=>{s.daz.motion.customClips.push(item);s.daz.motion.clip=name;s.daz.motion.time=0;s.daz.motion.playing=false},'commit',{panel:true})
    },'Plus','primary fill'),
    info('Authored clips are generated on the bridged G9 skeleton from the selected template, duration and amplitude.'),
  ],true))
  const custom=motion().customClips||[]
  panel.append(section(ctx,'Authored clips ('+custom.length+')',[custom.length?chipRow('Authored clips',custom.map(item=>chip(item.name,motion().clip===item.name,()=>ctx.edit(s=>{s.daz.motion.clip=item.name;s.daz.motion.time=0;s.daz.motion.playing=true},'commit',{panel:true})))):info('No authored clips yet.'),...(custom.length?[chipRow('Clip actions',custom.map(item=>chip('Remove '+item.name,false,()=>ctx.edit(s=>{s.daz.motion.customClips=s.daz.motion.customClips.filter(c=>c.name!==item.name);if(s.daz.motion.clip===item.name){s.daz.motion.clip='';s.daz.motion.playing=false;s.daz.motion.time=0}},'commit',{panel:true}))))]:[])],true))
  return panel
}
function poseSkeletonPanel2(ctx){
  const f=ctx.stage?.figure,names=f?.jointNames||ctx.body?.jointNames||[]
  return div('param-body',section(ctx,'Skeleton',[info('Bridged G9 skeleton with '+names.length+' joints. Root: hip. Eye bones: l_eye, r_eye.')],true))
}
function dynamicsPanel(ctx){
  const g=()=>ctx.s.daz,panel=div('param-body')
  panel.append(div('pad stack',titleBtn('Secondary','Reset dynamics',()=>ctx.edit(s=>{s.daz.dynamics={hairSway:0,clothSway:0}},'commit',{panel:true}))))
  panel.append(section(ctx,'Sway',[slider(ctx,{id:'daz-hair-sway',label:'Hair sway',unit:'',step:0.05,min:0,max:1},()=>value(g().dynamics.hairSway),(v,phase)=>ctx.edit(s=>{s.daz.dynamics.hairSway=Number(v)||0},phase),{places:2}),slider(ctx,{id:'daz-cloth-sway',label:'Cloth sway',unit:'',step:0.05,min:0,max:1},()=>value(g().dynamics.clothSway),(v,phase)=>ctx.edit(s=>{s.daz.dynamics.clothSway=Number(v)||0},phase),{places:2}),info('Sway controls are stored for bridged GLBs; this bridge character carries no scalp hair or cloth meshes.')],true))
  return panel
}
function animationLibraryPanel(ctx){
  const panel=div('param-body'),g=()=>ctx.s.daz,clips=clipEntries(ctx),active=g().motion.clip,playing=!!g().motion.playing
  panel.append(div('pad stack',titleRow('Animation',span('hint',clips.length+' clip'+(clips.length===1?'':'s')))))
  panel.append(section(ctx,'Library',[
    chipRow('Clip library',clips.map(c=>chip(c.label,active===c.name,()=>ctx.edit(s=>{s.daz.motion.clip=c.name;s.daz.motion.time=0;s.daz.motion.playing=true},'commit',{panel:true})))),
    chipRow('Playback',[chip('Play',playing,()=>ctx.edit(s=>{if(!s.daz.motion.clip)s.daz.motion.clip=clips[0].name;s.daz.motion.playing=true},'commit',{panel:true})),chip('Pause',!playing,()=>ctx.edit(s=>{s.daz.motion.playing=false},'commit',{panel:true}))]),
    info("Clips play on the bridged character's 143-bone rig; choose a clip above to start it."),
  ],true))
  panel.append(section(ctx,'Clips',clips.map(c=>row(c.label,span('hint',c.duration.toFixed(2)+' s'+(c.loop?' - loop':' - one shot')+' - '+c.kind))),true))
  return panel
}
async function exportDazRigged(ctx){
  const figure=ctx.stage?.figure
  if(!figure?.exportRiggedGlb){ctx.notify?.('No DAZ Studio character is loaded.');return}
  const run=async()=>{
    const bytes=await figure.exportRiggedGlb()
    const filename=String(ctx.s.name||'character').replace(/[^A-Za-z0-9._-]+/g,'-')+'.glb'
    await download(bytes,filename,'model/gltf-binary')
  }
  if(ctx.task)return ctx.task('Exporting rigged GLB.',run)
  return run()
}
function contactsPanel(ctx){
  const g=()=>ctx.s.daz,clips=clipEntries(ctx),panel=div('param-body')
  const ui=ctx.dazUi??={}
  if(!ui.contactClip||!clips.some(c=>c.name===ui.contactClip))ui.contactClip=clips[0]?.name||''
  const reports=ui.contactReports??={}
  panel.append(div('pad stack',titleRow('Contacts')))
  panel.append(section(ctx,'Foot contacts',[
    select('Contact clip',clips.map(c=>[c.name,c.label]),ui.contactClip,v=>{ui.contactClip=v;ctx.panel(true)},'fill'),
    button('Analyze clip contacts',()=>{
      const result=ctx.stage?.figure?.analyzeContacts?.(ui.contactClip)
      if(!result){ctx.notify?.('Select an animated clip first.');return}
      reports[result.clip]=result;ctx.panel(true)
    },'Activity','secondary fill'),
  ],true))
  const meta=reports[ui.contactClip]
  if(meta){
    const table=div('read-table',div('read-row',span('metric-name','Left foot contact'),span('number',Math.round(meta.leftContact*100)+' %')),div('read-row',span('metric-name','Right foot contact'),span('number',Math.round(meta.rightContact*100)+' %')),div('read-row',span('metric-name','Lowest foot clearance'),span('number',meta.minClearanceMm.toFixed(1)+' mm')),div('read-row',span('metric-name','Samples'),span('number',String(meta.steps))))
    panel.append(section(ctx,'Contact report',[table],true))
  }else panel.append(div('pad',info('Choose a clip and run the contact check to sample its foot timing.')))
  return panel
}
function bakePanel(ctx){
  const clips=clipEntries(ctx),panel=div('param-body')
  panel.append(div('pad stack',titleRow('Bake & export')))
  panel.append(section(ctx,'Export',[
    button('Download rigged GLB',()=>exportDazRigged(ctx),'PersonStanding','secondary fill'),
    button('Download project (.zip)',()=>ctx.downloadProject?.(),'Download','secondary fill'),
    button('Capture PNG',()=>ctx.capture?.(),'Camera','secondary fill'),
    info('The rigged GLB embeds the bridged meshes, 143-bone skeleton, materials, morph targets and '+clips.length+' clips (templates + authored). Project archives keep the full DAZ editor state.'),
  ],true))
  return panel
}

export function dazPanel(ctx){
  const tab=ctx.tab,sub=ctx.sub
  if(tab==='Body')return sub==='Sculpt'?bodySculptPanel(ctx):sub==='Blend'?bodyBlendPanel(ctx):sub==='Measure'?measureTable(ctx,'body','Body measurements are available when a DAZ bridge character is loaded.'):bodyPanel(ctx)
  if(tab==='Face'){
    if(sub==='Shape')return faceShapePanel(ctx)
    if(sub==='Identity')return faceIdentityPanel(ctx)
    if(sub==='Precision')return facePrecisionPanel(ctx)
    if(sub==='Transform')return faceTransformPanel(ctx)
    if(sub==='Sculpt')return faceSculptPanel(ctx)
    if(sub==='Blend')return faceBlendPanel(ctx)
    if(sub==='Features')return faceFeaturesPanel(ctx)
    if(sub==='Measure')return measureTable(ctx,'face','Face measurements require a loaded DAZ character.')
    return faceExpressionPanel(ctx)
  }
  if(tab==='Eyes')return sub==='Gaze'?eyesGazePanel(ctx):eyesIrisPanel(ctx)
  if(tab==='Hair')return sub==='Brows & lashes'?browsLashesPanel(ctx):hairStylePanel(ctx)
  if(tab==='Hands')return sub==='Pose'?limbPanel(ctx,'hands'):sub==='Measure'?measureTable(ctx,'hands','Hand measurements require a loaded DAZ character.'):limbPanel(ctx,'hands')
  if(tab==='Feet')return sub==='Pose'?limbPanel(ctx,'feet'):sub==='Measure'?measureTable(ctx,'feet','Feet measurements require a loaded DAZ character.'):limbPanel(ctx,'feet')
  if(tab==='Style')return sub==='Scene'?scenePanel(ctx):skinPanel(ctx)
  if(tab==='Clothing')return clothingPanel(ctx)
  if(tab==='Pose')return sub==='Motion'?poseTransport(ctx):sub==='Skeleton'?poseSkeletonPanel2(ctx):poseTransport(ctx,{quick:true})
  if(tab==='Dynamics')return dynamicsPanel(ctx)
  if(tab==='Animation'){
    if(sub==='Voice')return voiceLibraryPanel(ctx,'daz')
    if(sub==='Contacts')return contactsPanel(ctx)
    if(sub==='Bake')return bakePanel(ctx)
    return animationLibraryPanel(ctx)
  }
  return div('pad',info(''))
}
