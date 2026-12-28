import {ENGINE_GENESIS, ENGINE_GLB} from '../legacy/engine-ids.js'
// Face -> Sculpt freehand mesh brush section shared by Local GLB and Genesis.
import {button,button as btn,div,info,section,slider,span,toggle,pressed,attr} from '../app/ui.js'


const chip=(label,active,action)=>pressed(btn(label,action,'','chip'),active)

function countPoints(ctx,statePath){
  const root=statePath===ENGINE_GLB?ctx.s.glb:statePath===ENGINE_GENESIS?ctx.s.genesis:ctx.s.daz
  return root?.meshSculpt?.points?.length||0
}

export function meshSculptSection(ctx,statePath){
  ctx.sculptBrushCleanup?.()
  ctx.sculptBrushCleanup=null
  const ui=ctx.sculptUi??={enabled:false,radius:0.018,strength:0.35,mode:'inflate'}
  ctx.sculptUi=ui
  const figure=ctx.stage?.figure
  const canvas=ctx.stage?.renderer?.domElement
  const orbit=ctx.stage?.orbit
  const pointsLabel=span('hint','')
  const refresh=()=>{
    const n=countPoints(ctx,statePath)
    pointsLabel.textContent=n+' sculpted vertices'+(figure?.sculptMesh?' · '+figure.sculptMesh:'')
  }
  ctx.watch(refresh)
  const sectionEl=section(ctx,'Freehand mesh sculpt',[
    attr(div('line',span('line-label','Brush'),toggle('Enable sculpt brush',!!ui.enabled,on=>{ui.enabled=on;ctx.panel(true)})),{role:'group','aria-label':'Sculpt brush'}),
    ui.enabled?info('Drag on the viewport head surface to inflate or deflate the mesh with the brush. Vertex offsets are saved with the project and exported in the rigged GLB.'):info('Enable the brush, then drag on the head surface. Strokes are sparse bind-pose vertex offsets and can be cleared at any time.'),
    slider(ctx,{id:'sculpt-radius',label:'Brush radius',unit:'m',step:0.001,min:0.004,max:0.05},()=>ui.radius,(value)=>ui.radius=Number(value)||0.018,{places:3}),
    slider(ctx,{id:'sculpt-strength',label:'Brush strength',unit:'',step:0.05,min:0.05,max:1},()=>ui.strength,(value)=>ui.strength=Number(value)||0.35,{places:2}),
    div('line-actions',chip('Inflate',ui.mode!=='deflate',()=>{ui.mode='inflate';ctx.panel(true)}),chip('Deflate',ui.mode==='deflate',()=>{ui.mode='deflate';ctx.panel(true)}),pointsLabel),
    button('Clear mesh sculpt',()=>ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).meshSculpt={points:[]}},'commit',{panel:true}),'RotateCcw','secondary fill'),
  ],true,'', 'freehand')

  if(ui.enabled&&figure?.sculptAt&&canvas){
    const previousEnabled=orbit?orbit.enabled:true
    if(orbit)orbit.enabled=false
    canvas.style.cursor='crosshair'
    let drawing=false,lastTime=0,pointerId=null
    const opts={capture:true}
    const ndcAt=event=>{
      const rect=canvas.getBoundingClientRect()
      return [((event.clientX-rect.left)/rect.width)*2-1,-(((event.clientY-rect.top)/rect.height)*2-1)]
    }
    const paint=event=>{
      const now=performance.now()
      if(now-lastTime<16)return
      lastTime=now
      const [x,y]=ndcAt(event)
      try{figure.sculptAt(ctx.stage.camera,x,y,{radius:ui.radius,strength:ui.strength,mode:ui.mode})}catch(error){console.warn('Sculpt brush failed',error)}
    }
    const down=event=>{
      if(event.button!==0)return
      drawing=true;pointerId=event.pointerId;lastTime=0
      event.preventDefault();event.stopPropagation()
      try{canvas.setPointerCapture?.(event.pointerId)}catch{}
      paint(event)
    }
    const move=event=>{
      if(!drawing||event.pointerId!==pointerId)return
      event.preventDefault();event.stopPropagation()
      paint(event)
    }
    const up=event=>{
      if(!drawing||event.pointerId!==pointerId)return
      drawing=false;pointerId=null
      event.preventDefault();event.stopPropagation()
      try{canvas.releasePointerCapture?.(event.pointerId)}catch{}
      const points=figure.sculptPoints?.()||[]
      if(points.length)ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).meshSculpt={points}},'commit',{panel:true})
      else ctx.refresh?.()
    }
    canvas.addEventListener('pointerdown',down,opts)
    canvas.addEventListener('pointermove',move,opts)
    canvas.addEventListener('pointerup',up,opts)
    canvas.addEventListener('pointercancel',up,opts)
    const cleanup=()=>{
      canvas.removeEventListener('pointerdown',down,opts)
      canvas.removeEventListener('pointermove',move,opts)
      canvas.removeEventListener('pointerup',up,opts)
      canvas.removeEventListener('pointercancel',up,opts)
      if(orbit)orbit.enabled=previousEnabled
      canvas.style.cursor=''
      if(ctx.sculptBrushCleanup===cleanup)ctx.sculptBrushCleanup=null
    }
    ctx.sculptBrushCleanup=cleanup
  }
  return sectionEl
}
