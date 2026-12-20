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

export const DAZ_PANEL_PAGES={Body:['Params'],Face:['Expression'],Style:['Skin','Scene']}
