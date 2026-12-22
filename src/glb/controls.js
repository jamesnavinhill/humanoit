// Local GLB character engine metadata shared by the editor panels.
export const GLB_TABS=['Body','Face','Eyes','Hair','Hands','Feet','Style','Clothing','Pose','Dynamics','Animation']
export const GLB_PANEL_PAGES={
  Body:['Params','Sculpt','Blend','Measure'],
  Face:['Identity','Shape','Precision','Transform','Sculpt','Blend','Features','Expression','Measure'],
  Eyes:['Iris','Gaze'],
  Hair:['Hairstyle','Brows & lashes'],
  Hands:['Shape','Pose'],
  Feet:['Shape','Pose'],
  Style:['Skin','Scene'],
  Clothing:['Outfit'],
  Pose:['Preview','Motion','Skeleton'],
  Dynamics:['Secondary'],
  Animation:['Library','Voice','Contacts','Bake'],
}
export const GLB_MORPH_GROUP_ORDER=['Body','Identity','Expression','Tongue']
export const GLB_CLOTHING_PALETTE=[
  {label:'Black',hex:'#1b1b1f'},
  {label:'White',hex:'#e8e6e2'},
  {label:'Gray',hex:'#7a7d86'},
  {label:'Pink',hex:'#c96f7f'},
  {label:'Red',hex:'#a5323c'},
  {label:'Green',hex:'#3f7a58'},
  {label:'Turquoise',hex:'#3b8f93'},
  {label:'Blue',hex:'#2e3950'},
  {label:'Dark Purple',hex:'#3a334d'},
  {label:'Brown',hex:'#5c4133'},
  {label:'Yellow',hex:'#c9a34a'},
]
export const GLB_LIGHTS=[['nocturne','Nocturne'],['daylight','Daylight'],['sand','Sienna'],['graphite','Carbon'],['softbox','Softbox']]
export const GLB_SKIN_PRESETS=[
  {label:'Neutral',tone:0,warmth:0,saturation:1},
  {label:'Fair',tone:-0.14,warmth:0.05,saturation:1},
  {label:'Warm',tone:-0.04,warmth:0.10,saturation:1.08},
  {label:'Tan',tone:0.14,warmth:0.08,saturation:1.05},
  {label:'Deep',tone:0.32,warmth:0.06,saturation:1.05},
]
// Native expression presets mapped onto the GNM FACS-style morph targets.
export const GLB_EXPRESSION_PRESETS={
  Neutral:{},
  Smile:{GNM_lip_corner_puller_l:0.8,GNM_lip_corner_puller_r:0.8,GNM_cheek_raiser_l:0.45,GNM_cheek_raiser_r:0.45,GNM_lid_tightener_l:0.2,GNM_lid_tightener_r:0.2},
  Laugh:{GNM_lip_corner_puller_l:1.1,GNM_lip_corner_puller_r:1.1,GNM_cheek_raiser_l:0.7,GNM_cheek_raiser_r:0.7,GNM_jaw_drop:0.55,GNM_lid_tightener_l:0.45,GNM_lid_tightener_r:0.45},
  Surprised:{GNM_jaw_drop:0.9,GNM_inner_brow_raiser_l:0.8,GNM_inner_brow_raiser_r:0.8,GNM_outer_brow_raiser_l:0.7,GNM_outer_brow_raiser_r:0.7,GNM_upper_lid_raiser_l:0.7,GNM_upper_lid_raiser_r:0.7},
  Annoyed:{GNM_brow_lowerer_l:0.9,GNM_brow_lowerer_r:0.9,GNM_nose_wrinkler_l:0.55,GNM_nose_wrinkler_r:0.55,GNM_lip_pressor_l:0.35,GNM_lip_pressor_r:0.35},
  Bored:{GNM_lid_tightener_l:0.35,GNM_lid_tightener_r:0.35,GNM_eyes_closed_l:0.35,GNM_eyes_closed_r:0.35,GNM_lip_corner_depressor_l:0.3,GNM_lip_corner_depressor_r:0.3},
  Confident:{GNM_lip_corner_puller_l:0.65,GNM_lip_corner_puller_r:0.25,GNM_brow_lowerer_l:0.2,GNM_brow_lowerer_r:0.2,GNM_lid_tightener_l:0.2,GNM_lid_tightener_r:0.2},
  Kiss:{GNM_lip_pucker_l:0.95,GNM_lip_pucker_r:0.95,GNM_lip_funneler_lb:0.55,GNM_lip_funneler_rb:0.55,GNM_lip_funneler_lt:0.45,GNM_lip_funneler_rt:0.45},
  Lips_Part:{GNM_jaw_drop:0.22,GNM_lower_lip_depressor_l:0.28,GNM_lower_lip_depressor_r:0.28},
  EyeBlinkL:{GNM_eyes_closed_l:1.2},
  EyeBlinkR:{GNM_eyes_closed_r:1.2},
}
// Native Body Params groups: proportion measurements, volume dials and sculpt.
export const GLB_BODY_DIALS=[
  {id:'height',label:'Height',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'legs',label:'Legs length',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'arms',label:'Arms length',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'torso',label:'Torso length',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'neck',label:'Neck length',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'shoulders',label:'Shoulder width',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'chestWidth',label:'Chest width',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'chestDepth',label:'Chest depth',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'waistWidth',label:'Waist width',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'waistDepth',label:'Waist depth',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'hipsWidth',label:'Hip width',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'hipsDepth',label:'Hip depth',group:'Proportions',min:-1,max:1,step:0.01},
  {id:'headSize',label:'Head size',group:'Proportions',min:-1,max:1,step:0.01},
]
export const GLB_BODY_VOLUME=[
  {id:'bust',label:'Bust volume',group:'Volumes',min:0,max:1,step:0.01},
  {id:'glutes',label:'Glute volume',group:'Volumes',min:0,max:1,step:0.01},
  {id:'thighs',label:'Thigh volume',group:'Volumes',min:0,max:1,step:0.01},
  {id:'calves',label:'Calf volume',group:'Volumes',min:0,max:1,step:0.01},
  {id:'armVolume',label:'Arm volume',group:'Volumes',min:0,max:1,step:0.01},
]
export const GLB_BODY_SCULPT=[
  {id:'posture',label:'Posture',group:'Upper body',min:-1,max:1,step:0.01},
  {id:'deltoid',label:'Deltoid',group:'Upper body',min:-1,max:1,step:0.01},
  {id:'armProfile',label:'Arm profile',group:'Upper body',min:-1,max:1,step:0.01},
  {id:'forearmProfile',label:'Forearm profile',group:'Upper body',min:-1,max:1,step:0.01},
  {id:'hands',label:'Hands',group:'Upper body',min:-1,max:1,step:0.01},
  {id:'abdomen',label:'Abdomen',group:'Torso',min:-1,max:1,step:0.01},
  {id:'taper',label:'Taper',group:'Torso',min:-1,max:1,step:0.01},
  {id:'shinDefinition',label:'Shin definition',group:'Lower body',min:-1,max:1,step:0.01},
  {id:'ankles',label:'Ankles',group:'Lower body',min:-1,max:1,step:0.01},
  {id:'feet',label:'Feet',group:'Lower body',min:-1,max:1,step:0.01},
]
// Non-linear cross-term corrections baked into Liminara GLBs (BodyX_a__b).
export const GLB_BODY_CROSS_PAIRS=[
  ['bust','torso'],['bust','shoulders'],['bust','chestWidth'],['bust','chestDepth'],['bust','taper'],
  ['arms','deltoid'],['arms','armProfile'],['arms','forearmProfile'],
  ['armVolume','deltoid'],['armVolume','armProfile'],['armVolume','forearmProfile'],
  ['deltoid','armProfile'],['feet','ankles'],['calves','shinDefinition'],
]
export const GLB_BODY_HIGHER_GROUPS=[
  ['arms','armVolume','deltoid','armProfile'],
  ['arms','armVolume','forearmProfile'],
]
export const GLB_BODY_PRESETS={
  Neutral:{label:'Neutral',dials:{},volume:{},sculpt:{}},
  Athletic:{label:'Athletic',dials:{height:0.15,shoulders:0.45,chestWidth:0.35,waistWidth:-0.15,hipsWidth:0.05},volume:{bust:0.05,glutes:0.1,thighs:0.15,calves:0.2,armVolume:0.25},sculpt:{deltoid:0.35,abdomen:0.25,shinDefinition:0.25}},
  Slim:{label:'Slim',dials:{height:0.05,shoulders:-0.2,chestWidth:-0.25,chestDepth:-0.15,waistWidth:-0.3,waistDepth:-0.2,hipsWidth:-0.15,legs:0.2},volume:{bust:0,glutes:0,thighs:0,calves:0,armVolume:0},sculpt:{abdomen:-0.25,armProfile:-0.15}},
  Curvy:{label:'Curvy',dials:{height:-0.05,shoulders:-0.05,chestWidth:0.1,waistWidth:-0.25,waistDepth:-0.15,hipsWidth:0.5,hipsDepth:0.35,legs:-0.1},volume:{bust:0.6,glutes:0.6,thighs:0.45,calves:0.1,armVolume:0.05},sculpt:{abdomen:-0.1,taper:0.2}},
  Tall:{label:'Tall',dials:{height:0.55,legs:0.55,torso:0.2,arms:0.25,neck:0.15,shoulders:0.1},volume:{},sculpt:{}},
  Petite:{label:'Petite',dials:{height:-0.45,legs:-0.35,torso:-0.15,arms:-0.12,neck:-0.08,shoulders:-0.12,headSize:0.15},volume:{bust:-0.0,glutes:0.05},sculpt:{}},
}
// Native Face Shape / Precision / Transform / Sculpt / Blend / Features dials.
export const GLB_FACE_SHAPE=[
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
export const GLB_FACE_SCULPT=[
  {id:'jawShift',label:'Jaw shift',group:'Jaw',min:-1,max:1,step:0.01},
  {id:'jawScale',label:'Jaw scale',group:'Jaw',min:-1,max:1,step:0.01},
  {id:'cheekLift',label:'Cheek lift',group:'Cheeks',min:-1,max:1,step:0.01},
  {id:'browTilt',label:'Brow tilt',group:'Brow',min:-1,max:1,step:0.01},
  {id:'eyelidOpen',label:'Eyelid open',group:'Eyes',min:-1,max:1,step:0.01},
  {id:'lipWidth',label:'Lip width',group:'Lips',min:-1,max:1,step:0.01},
  {id:'earScale',label:'Ear scale',group:'Ears',min:-1,max:1,step:0.01},
]
export const GLB_FACE_TRANSFORM=[
  {id:'yaw',label:'Head yaw',unit:'deg',min:-60,max:60,step:1},
  {id:'pitch',label:'Head pitch',unit:'deg',min:-35,max:35,step:1},
  {id:'roll',label:'Head roll',unit:'deg',min:-35,max:35,step:1},
  {id:'shiftX',label:'Shift X',unit:'m',min:-0.08,max:0.08,step:0.005},
  {id:'shiftY',label:'Shift Y',unit:'m',min:-0.08,max:0.08,step:0.005},
]
export const GLB_FACE_BLEND_PRESETS={
  Neutral:{},
  Soft:{jawWidth:-0.2,chinLength:-0.15,cheekVolume:0.25,browLift:0.15,noseWidth:-0.15,lipFullness:0.2,eyeOpening:0.1},
  Strong:{jawWidth:0.35,jawForward:0.25,chinLength:0.35,cheekVolume:0.15,faceWidth:0.2,browLift:-0.15,noseWidth:0.1,lipFullness:-0.1,eyeOpening:-0.1},
  Heart:{jawWidth:-0.45,jawForward:-0.15,chinLength:0.15,cheekVolume:0.35,faceWidth:0.1,browLift:0.2,noseWidth:-0.1,lipFullness:0.25,eyeOpening:0.2},
}
export const GLB_CLIP_TEMPLATES=[
  {id:'wave',label:'Wave'},
  {id:'nod',label:'Nod'},
  {id:'sway',label:'Sway'},
  {id:'twist',label:'Twist'},
  {id:'march',label:'March'},
  {id:'stretch',label:'Stretch'},
  {id:'idle',label:'Idle breath'},
]
