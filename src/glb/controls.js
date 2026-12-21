// Local GLB character engine metadata shared by the editor panels.
export const GLB_TABS=['Body','Face','Eyes','Hair','Hands','Feet','Style','Clothing','Pose','Dynamics','Animation']
export const GLB_PANEL_PAGES={
  Body:['Morphs'],
  Face:['Identity','Expression'],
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
