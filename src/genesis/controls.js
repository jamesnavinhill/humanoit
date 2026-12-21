// Genesis 9 engine metadata: characters, official body morphs, GNM face
// controls, hair/eye/clothing choices and motion clips.
export const GENESIS_ENGINE='genesis'
export const GENESIS_ORDER=['river','soline','dylan']
export const GENESIS_NAMES={river:'River',soline:'Soline',dylan:'Dylan'}

export const BODY_MORPHS=[
  {group:'Proportion',key:'Body_Height',label:'Height',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_LegsLength',label:'Legs',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_ArmsLength',label:'Arms',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_TorsoLength',label:'Torso',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_ShoulderWidth',label:'Shoulders',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_ChestWidth',label:'Chest width',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_ChestDepth',label:'Chest depth',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_Larger',label:'Larger',min:0,max:2,step:0.05},
  {group:'Proportion',key:'Body_Smaller',label:'Smaller',min:0,max:2,step:0.05},
  {group:'Proportion',key:'Body_SmallerBO',label:'Smaller BO',min:0,max:2,step:0.05},
  {group:'Proportion',key:'Body_FootLength',label:'Feet',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_FingersLength',label:'Fingers',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_ToesLength',label:'Toes',min:-2,max:2,step:0.05},
  {group:'Proportion',key:'Body_NeckLength',label:'Neck',min:-2,max:2,step:0.05},
  {group:'Body shape',key:'Body_Feminine',label:'Feminine',min:0,max:1,step:0.05},
  {group:'Body shape',key:'Body_Masculine',label:'Masculine',min:0,max:1,step:0.05},
]
export const BODY_KEYS=BODY_MORPHS.map(item=>item.key)

export const G9_EXPRESSIONS=['Neutral','Smile','Laugh','Surprised','Annoyed','Bored','Confident','Kiss','Lips_Part','EyeBlinkL','EyeBlinkR']
export const GNM_TONGUE_NAMES=['tongue_out','tongue_left','tongue_right','tongue_up','tongue_down']
// Official GNM EyeLookConverter per-eye limits (degrees).
export const GNM_EYE_AIM={l:{left:35,right:30},r:{left:30,right:35}}
export const GNM_EYE_DOWN=30
export const GNM_EYE_UP=15
export const GAZE_LIMITS={yaw:35,pitch:30}

export const HAIR_STYLES=['Pixie','Ponytail']
export const HAIR_COLORS=[
  {label:'Dark brown',hex:'#2a160c'},
  {label:'Black',hex:'#080402'},
  {label:'Auburn',hex:'#4a2110'},
  {label:'Blonde',hex:'#8a6a3a'},
]
export const CLOTHING_COLORS=['Black','White','Gray','Pink','Red','Green','Turquoise','Blue','Dark Purple','Brown','Yellow']
export const ACCESSORY_NAMES=['Necklace','Earrings','Stockings','Shoes','Boots']
export const GENESIS_CLIPS=['Idle','Walk','Jog','Run']
export {GLB_CLIP_TEMPLATES as GENESIS_CLIP_TEMPLATES} from '../glb/controls.js'
export const CLIP_FALLBACK_SPEEDS={Idle:0,Walk:1.488,Jog:2.295,Run:3.345}

export const GENESIS_CHARACTERS={
  river:{
    key:'river',label:'River',defaultHair:'Ponytail',hairMaterial:'River Hair',
    hasClothingColors:true,clothingNames:['Top','Shorts','Stockings','Shoes'],clothingExtras:['Stockings','Shoes'],
    defaultEye:'Brown',
    eyes:[
      {label:'Black',file:'textures/iris/river/G9River_Eyes_01.jpg'},
      {label:'Blue',file:'textures/iris/river/G9River_Eyes_02.jpg'},
      {label:'Blue Alt',file:'textures/iris/river/G9River_Eyes_03.jpg'},
      {label:'Brown',file:'textures/iris/river/G9River_Eyes_04.jpg'},
      {label:'Green',file:'textures/iris/river/G9River_Eyes_05.jpg'},
      {label:'Grey',file:'textures/iris/river/G9River_Eyes_06.jpg'},
      {label:'Amber',file:'textures/iris/river/G9River_Eyes_07.jpg'},
      {label:'Hazel',file:'textures/iris/river/G9River_Eyes_08.jpg'},
    ],
  },
  soline:{
    key:'soline',label:'Soline',defaultHair:'Ponytail',hairMaterial:'Soline Hair',
    hasClothingColors:true,clothingNames:['Top','Shorts','Stockings','Shoes'],clothingExtras:['Stockings','Shoes'],
    defaultEye:'Brown',
    eyes:[
      {label:'Cyan',file:'textures/iris/soline/MB_Soline_Eyes_01_1001.jpg'},
      {label:'Brown',file:'textures/iris/soline/MB_Soline_Eyes_02_1001.jpg'},
      {label:'Gray Blue',file:'textures/iris/soline/MB_Soline_Eyes_03_1001.jpg'},
      {label:'Black',file:'textures/iris/soline/MB_Soline_Eyes_04_1001.jpg'},
      {label:'Blue',file:'textures/iris/soline/MB_Soline_Eyes_05_1001.jpg'},
      {label:'Gray',file:'textures/iris/soline/MB_Soline_Eyes_06_1001.jpg'},
    ],
  },
  dylan:{
    key:'dylan',label:'Dylan',defaultHair:'Ponytail',hairMaterial:'Dylan Hair',
    hasClothingColors:false,clothingNames:['Shirt','Shorts'],clothingExtras:['Boots'],
    defaultEye:'Brown',
    eyes:[
      {label:'Brown',file:'textures/iris/dylan/Eyes_NEyes02_BaseColor.1001.jpg'},
      {label:'Blue',file:'textures/iris/dylan/Eyes_NEyes06_BaseColor.1001.jpg'},
      {label:'Green',file:'textures/iris/dylan/Eyes_NEyes03_BaseColor.1001.jpg'},
      {label:'Black',file:'textures/iris/dylan/Eyes_NEyes04_BaseColor.1001.jpg'},
      {label:'Light Black',file:'textures/iris/dylan/Eyes_NEyes05_BaseColor.1001.jpg'},
    ],
  },
}
export const characterConfig=id=>GENESIS_CHARACTERS[id]||GENESIS_CHARACTERS.river
// Pose control labels for Humanoit overlays and saved pose fields.
export const GENESIS_POSE_CONTROLS=[[null,'Head']]