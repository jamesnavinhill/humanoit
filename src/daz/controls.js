// DAZ character bridge engine metadata: morph catalog, Daz Studio export
// rules and label formatting shared by the bridge CLI and the editor panels.
// Daz Studio FBX morph rules (one substring match per morph parameter). The
// bridge exports these official G9 body proportions/shapes and FACS units as
// glTF morph targets; missing names are simply skipped by Daz Studio.
export const DAZ_MORPH_RULES=[
  'body_bs_Proportion',
  'head_bs_ProportionNeckLength',
  'BaseFeminine_body_bs_Body',
  'BaseMasculine_body_bs_Body',
  'facs_bs_EyeBlinkLeft',
  'facs_bs_EyeBlinkRight',
  'facs_bs_EyeSquintLeft',
  'facs_bs_EyeSquintRight',
  'facs_bs_CheekSquintLeft',
  'facs_bs_CheekSquintRight',
  'facs_bs_BrowInnerUpLeft',
  'facs_bs_BrowInnerUpRight',
  'facs_bs_BrowOuterUpLeft',
  'facs_bs_BrowOuterUpRight',
  'facs_bs_BrowDownLeft',
  'facs_bs_BrowDownRight',
  'facs_bs_JawOpen',
  'facs_bs_MouthSmileLeft',
  'facs_bs_MouthSmileRight',
  'facs_bs_MouthFrownLeft',
  'facs_bs_MouthFrownRight',
  'facs_bs_MouthLipsPartCenter',
  'facs_bs_MouthStretchLeft',
  'facs_bs_MouthStretchRight',
  'facs_bs_MouthPressLowerLeft',
  'facs_bs_MouthPressLowerRight',
  'facs_bs_MouthWidenLeft',
  'facs_bs_MouthWidenRight',
]

const PROPORTION_LABELS={
  ProportionHeight:'Height',ProportionLegsLength:'Legs length',ProportionArmsLength:'Arms length',
  ProportionTorsoLength:'Torso length',ProportionShoulderWidth:'Shoulders',ProportionChestWidth:'Chest width',
  ProportionChestDepth:'Chest depth',ProportionLarger:'Larger',ProportionSmaller:'Smaller',
  ProportionSmallerBO:'Smaller bust',ProportionFootLength:'Feet length',ProportionFingersLength:'Fingers length',
  ProportionToesLength:'Toes length',ProportionNeckLength:'Neck length',
}
const words=text=>text
  .replace(/([a-z0-9])([A-Z])/g,'$1 $2')
  .replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2')
  .replace(/(Left|Right)$/,' $1')
  .replace(/([a-z])(Left|Right)$/,'$1 $2')
  .replace(/\s+/g,' ').trim()
const capitalize=text=>text?text[0].toUpperCase()+text.slice(1):text
const facsLabel=stem=>{
  const parts=words(stem).split(' ')
  const last=parts.at(-1),side=last==='Left'||last==='Right'
  if(side)parts.pop()
  const text=capitalize(parts.join(' ').toLowerCase())
  return side?text+(last==='Left'?' L':' R'):text
}

export function dazMorphInfo(name){
  if(name==='BaseFeminine_body_bs_Body')return {key:name,group:'Body shape',label:'Feminine'}
  if(name==='BaseMasculine_body_bs_Body')return {key:name,group:'Body shape',label:'Masculine'}
  if(name.startsWith('body_bs_Proportion')||name==='head_bs_ProportionNeckLength'){
    const stem=name==='head_bs_ProportionNeckLength'?'ProportionNeckLength':name.slice('body_bs_'.length)
    return {key:name,group:'Proportion',label:PROPORTION_LABELS[stem]||capitalize(words(stem.replace(/^Proportion/,'')))}
  }
  if(name.startsWith('facs_bs_')){
    const stem=name.slice('facs_bs_'.length).replace(/_NoJaw$/,'')
    return {key:name,group:'Expression',label:facsLabel(stem)}
  }
  const stem=name.replace(/^(head|body)_(bs|cbs)_/,'')
  return {key:name,group:name.startsWith('head_')?'Head':'Other',label:capitalize(words(stem))}
}


export const DAZ_TABS=['Body','Face','Eyes','Hair','Hands','Feet','Style','Clothing','Pose','Dynamics','Animation']
export const DAZ_PANEL_PAGES={
  Body:['Params','Sculpt','Blend','Measure'],
  Face:['Expression','Shape','Identity','Precision','Transform','Sculpt','Blend','Features','Measure'],
  Eyes:['Iris','Gaze'],
  Hair:['Hairstyle','Brows & lashes'],
  Hands:['Shape','Pose','Measure'],
  Feet:['Shape','Pose','Measure'],
  Style:['Skin','Scene'],
  Clothing:['Outfit'],
  Pose:['Preview','Motion','Skeleton'],
  Dynamics:['Secondary'],
  Animation:['Library','Voice','Contacts','Bake'],
}
export const DAZ_FACE_SHAPE=[
  {id:'jawWidth',label:'Jaw width',group:'Jaw & chin',min:-1,max:1,step:0.01},
  {id:'jawForward',label:'Jaw forward',group:'Jaw & chin',min:-1,max:1,step:0.01},
  {id:'chinLength',label:'Chin length',group:'Jaw & chin',min:-1,max:1,step:0.01},
  {id:'cheekVolume',label:'Cheek volume',group:'Cheeks',min:-1,max:1,step:0.01},
  {id:'faceWidth',label:'Face width',group:'Cheeks',min:-1,max:1,step:0.01},
  {id:'browLift',label:'Brow lift',group:'Brow',min:-1,max:1,step:0.01},
  {id:'noseWidth',label:'Nose width',group:'Nose',min:-1,max:1,step:0.01},
  {id:'lipFullness',label:'Lip fullness',group:'Lips & eyes',min:-1,max:1,step:0.01},
  {id:'eyeOpening',label:'Eye opening',group:'Lips & eyes',min:-1,max:1,step:0.01},
  {id:'earScale',label:'Ear size',group:'Ears',min:-1,max:1,step:0.01},
]
export const DAZ_FACE_SCULPT=[
  {id:'jawShift',label:'Jaw shift',group:'Jaw',min:-1,max:1,step:0.01},
  {id:'jawScale',label:'Jaw scale',group:'Jaw',min:-1,max:1,step:0.01},
  {id:'cheekLift',label:'Cheek lift',group:'Cheeks',min:-1,max:1,step:0.01},
  {id:'browTilt',label:'Brow tilt',group:'Brow',min:-1,max:1,step:0.01},
  {id:'eyelidOpen',label:'Eyelid open',group:'Eyes',min:-1,max:1,step:0.01},
  {id:'lipWidth',label:'Lip width',group:'Lips',min:-1,max:1,step:0.01},
  {id:'earScale',label:'Ear scale',group:'Ears',min:-1,max:1,step:0.01},
]
export const DAZ_FACE_TRANSFORM=[
  {id:'yaw',label:'Head yaw',unit:'deg',min:-60,max:60,step:1},
  {id:'pitch',label:'Head pitch',unit:'deg',min:-35,max:35,step:1},
  {id:'roll',label:'Head roll',unit:'deg',min:-35,max:35,step:1},
  {id:'shiftX',label:'Shift X',unit:'m',min:-0.08,max:0.08,step:0.005},
  {id:'shiftY',label:'Shift Y',unit:'m',min:-0.08,max:0.08,step:0.005},
]
export const DAZ_EXPRESSION_PRESETS={
  Neutral:{},
  Smile:{facs_bs_MouthSmileLeft:0.8,facs_bs_MouthSmileRight:0.8,facs_bs_CheekSquintLeft:0.35,facs_bs_CheekSquintRight:0.35},
  Laugh:{facs_bs_MouthSmileLeft:1,facs_bs_MouthSmileRight:1,facs_bs_JawOpen:0.55,facs_bs_CheekSquintLeft:0.5,facs_bs_CheekSquintRight:0.5},
  Surprised:{facs_bs_JawOpen:0.8,facs_bs_BrowInnerUpLeft:0.8,facs_bs_BrowInnerUpRight:0.8,facs_bs_BrowOuterUpLeft:0.7,facs_bs_BrowOuterUpRight:0.7},
  Annoyed:{facs_bs_BrowDownLeft:0.8,facs_bs_BrowDownRight:0.8,facs_bs_MouthPressLowerLeft:0.4,facs_bs_MouthPressLowerRight:0.4},
  Bored:{facs_bs_EyeBlinkLeft:0.25,facs_bs_EyeBlinkRight:0.25,facs_bs_MouthFrownLeft:0.3,facs_bs_MouthFrownRight:0.3},
  Confident:{facs_bs_MouthSmileLeft:0.65,facs_bs_MouthSmileRight:0.25,facs_bs_BrowDownLeft:0.2,facs_bs_BrowDownRight:0.2},
  Kiss:{facs_bs_MouthLipsPartCenter:0.15,facs_bs_MouthWidenLeft:-0.3,facs_bs_MouthWidenRight:-0.3},
  Lips_Part:{facs_bs_MouthLipsPartCenter:0.7,facs_bs_JawOpen:0.2},
  EyeBlinkL:{facs_bs_EyeBlinkLeft:0.9},EyeBlinkR:{facs_bs_EyeBlinkRight:0.9},
}
export const DAZ_CLIP_TEMPLATES=[['wave','Wave'],['nod','Nod'],['sway','Sway'],['twist','Twist'],['march','March'],['stretch','Stretch'],['idle','Idle breath']]
export const DAZ_LASH_TINTS=[['Black','#000000'],['Brown','#3a2214'],['Blonde','#8a6a3a'],['Auburn','#6b1f1f']]
export const DAZ_BROW_TINTS=[['Dark brown','#2a160c'],['Black','#111111'],['Auburn','#6b1f1f'],['Blonde','#8a6a3a']]
