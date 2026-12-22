// Genesis 9 engine metadata: characters, official body morphs, GNM face
// controls, hair/eye/clothing choices and motion clips.
export const GENESIS_ENGINE='genesis'
export const GENESIS_TABS=['Body','Face','Eyes','Hair','Hands','Feet','Style','Clothing','Pose','Dynamics','Animation']
export const GENESIS_PANEL_PAGES={
  Body:['Params','Sculpt','Blend','Measure'],
  Face:['Identity','Shape','Precision','Transform','Sculpt','Blend','Features','Expression','Measure'],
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
export const GENESIS_CLIPS=['Idle','Walk','Jog','Run','Wave','Idle Breathing','Reach Pick','Turn Place','Jump Avoid','Stand Crouch','Stand Sit','Walk Turn Stop','Walk Crouch','Kimodo Crouch','Kimodo Sit To Stand','Kimodo Stand To Sit','Kimodo Stop','Kimodo Turn Walk','Kimodo Walk Forward','Kimodo Walk Look','Crouch Reach','Idle Gesture','Long Walk Stop','Ardy Sit To Stand','Strafe Turn','Walk Circle']
export {GLB_CLIP_TEMPLATES as GENESIS_CLIP_TEMPLATES,GLB_FACE_SHAPE as GENESIS_FACE_SHAPE,GLB_FACE_SCULPT as GENESIS_FACE_SCULPT,GLB_FACE_TRANSFORM as GENESIS_FACE_TRANSFORM,GLB_FACE_BLEND_PRESETS as GENESIS_FACE_BLEND_PRESETS} from '../glb/controls.js'
export const GENESIS_BODY_SCULPT=[
  {id:'shoulders',label:'Shoulders',group:'Upper body',min:-1,max:1,step:0.01},
  {id:'chest',label:'Chest volume',group:'Upper body',min:-1,max:1,step:0.01},
  {id:'volume',label:'Overall volume',group:'Torso',min:-1,max:1,step:0.01},
  {id:'waist',label:'Waist taper',group:'Torso',min:-1,max:1,step:0.01},
  {id:'hips',label:'Hip curve',group:'Lower body',min:-1,max:1,step:0.01},
  {id:'height',label:'Height sculpt',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'limbs',label:'Limb length',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'neck',label:'Neck length',group:'Proportions',min:-1,max:1,step:0.01},
]
export const GENESIS_BROW_SHAPE=[
  {id:'arch',label:'Brow arch',target:'Brow_Shape_Arch'},
  {id:'length',label:'Brow length',target:'Brow_Shape_Length'},
  {id:'spacing',label:'Brow spacing',target:'Brow_Shape_Spacing'},
  {id:'lift',label:'Brow lift',target:'Brow_Shape_Lift'},
]
export const GENESIS_BODY_SCULPT_TARGETS=[
  {id:'shoulders',name:'Body_Sculpt_Shoulders',terms:{Body_ShoulderWidth:0.8}},
  {id:'chest',name:'Body_Sculpt_Chest',terms:{Body_ChestWidth:0.7,Body_ChestDepth:0.4}},
  {id:'volume',name:'Body_Sculpt_Volume',terms:{Body_Larger:0.9,Body_Smaller:-0.5}},
  {id:'waist',name:'Body_Sculpt_Waist',terms:{Body_ShoulderWidth:0.25,Body_ChestWidth:-0.3,Body_Larger:-0.4,Body_Feminine:-0.2}},
  {id:'hips',name:'Body_Sculpt_Hips',terms:{Body_Feminine:0.6,Body_Masculine:-0.4}},
  {id:'height',name:'Body_Sculpt_Height',terms:{Body_Height:0.7}},
  {id:'limbs',name:'Body_Sculpt_Limbs',terms:{Body_LegsLength:0.6,Body_ArmsLength:0.5}},
  {id:'neck',name:'Body_Sculpt_Neck',terms:{Body_NeckLength:0.6}},
]
export const GENESIS_BODY_PRESETS={
  Neutral:{},
  Athletic:{Body_ShoulderWidth:0.6,Body_ChestWidth:0.4,Body_Larger:0.15,Body_ArmsLength:0.1,Body_Feminine:0.3},
  Slim:{Body_Larger:-0.4,Body_Smaller:0.35,Body_ChestWidth:-0.25,Body_ShoulderWidth:-0.2,Body_LegsLength:0.2},
  Curvy:{Body_Feminine:0.8,Body_Larger:0.35,Body_SmallerBO:0.25,Body_TorsoLength:-0.1,Body_ChestDepth:0.25},
  Tall:{Body_Height:0.7,Body_LegsLength:0.5,Body_TorsoLength:0.2,Body_ArmsLength:0.25},
  Petite:{Body_Height:-0.6,Body_LegsLength:-0.35,Body_ArmsLength:-0.15,Body_TorsoLength:-0.15,Body_NeckLength:-0.1},
}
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