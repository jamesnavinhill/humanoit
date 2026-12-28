// Genesis 9 stage: camera, orbit, lighting, floor shadow, render loop and
// capture surface for the multi-mesh G9 figure inside Humanoit's viewport.
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {createGenesisFigure} from './figure.js'
import {readOptics,fitGate} from '../studio/optics.js'
import {moods,solidBackdrop} from '../studio/rig-light.js'

class PreviewOrbit extends OrbitControls{
  update(delta){
    const changed=super.update(delta)
    this.previousTarget??=this.target.clone()
    const panned=this.previousTarget.distanceToSquared(this.target)>1e-16
    this.previousTarget.copy(this.target)
    if(panned&&!changed)this.dispatchEvent({type:'change'})
    return changed||panned
  }
}

function shadowTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=256
  const g=canvas.getContext('2d')
  const grad=g.createRadialGradient(128,128,4,128,128,124)
  grad.addColorStop(0,'rgba(0,0,0,0.52)')
  grad.addColorStop(0.45,'rgba(0,0,0,0.28)')
  grad.addColorStop(0.78,'rgba(0,0,0,0.08)')
  grad.addColorStop(1,'rgba(0,0,0,0)')
  g.fillStyle=grad;g.fillRect(0,0,256,256)
  const tex=new T.CanvasTexture(canvas)
  tex.needsUpdate=true
  return tex
}

export async function createGenesisStage(host,body,{panOnDrag=false}={}){
  const scene=new T.Scene()
  let camera=new T.PerspectiveCamera(20,1,.012,80)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.NeutralToneMapping??T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.02
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.setClearColor(0x000000,0)
  host.appendChild(renderer.domElement)
  // Lighting and environment follow the approved creator presentation.
  const pmrem=new T.PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  scene.environment=pmrem.fromScene(room,0.04).texture
  scene.environmentIntensity=0.45
  room.dispose();pmrem.dispose()
  const hemi=new T.HemisphereLight(0xfffaf4,0x6c6f7a,0.40)
  const key=new T.DirectionalLight(0xfff4e8,2.0)
  key.position.set(2.2,3.2,3.4);key.castShadow=true
  key.shadow.mapSize.set(2048,2048);key.shadow.bias=-0.00008;key.shadow.normalBias=0.0008
  key.shadow.radius=3;key.shadow.intensity=0.55
  const fill=new T.DirectionalLight(0xdce8ff,0.65);fill.position.set(-2.4,1.8,2.4)
  const front=new T.DirectionalLight(0xffffff,0.35);front.position.set(0,1.3,3.8)
  const rim=new T.DirectionalLight(0xaec6ff,0.72);rim.position.set(-0.8,2.4,-2.4)
  scene.add(hemi,key,key.target,fill,front,rim)
  const softShadow=new T.Mesh(
    new T.PlaneGeometry(2.3,2.3),
    new T.MeshBasicMaterial({map:shadowTexture(),transparent:true,opacity:1,depthWrite:false,toneMapped:false})
  )
  softShadow.rotation.x=-Math.PI/2;softShadow.position.y=0.002;softShadow.name='Contact shadow'
  scene.add(softShadow)
  const orbit=new PreviewOrbit(camera,renderer.domElement)
  orbit.minDistance=.11;orbit.maxDistance=15;orbit.maxPolarAngle=Math.PI
  orbit.zoomToCursor=true;orbit.zoomSpeed=.75
  orbit.panSpeed=panOnDrag?1:.76;orbit.rotateSpeed=.68
  if(panOnDrag){
    orbit.screenSpacePanning=true
    orbit.mouseButtons.LEFT=T.MOUSE.PAN
    renderer.domElement.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.pointerType==='touch')return
      orbit.mouseButtons.LEFT=e.altKey||e.shiftKey||e.ctrlKey||e.metaKey?T.MOUSE.ROTATE:T.MOUSE.PAN
    },true)
  }
  const figure=await createGenesisFigure(body)
  figure.attachRenderer(renderer)
  figure._setCamera(camera)
  await figure.setCharacter(body.character||'river')
  scene.add(figure.group)

  let state,appearance,ready=false,baseDistance=5,cameraState,cropDepth=0,cropGate=0,lensFar=camera.far
  let preview=null,orbitFrame=0,loopFrame=0,lastTick=0
  const viewport=host.classList.contains('canvas-host')?host.parentElement:null
  const screenX=new T.Vector3()
  const onRender=new Set(),onUpdate=new Set()

  function syncHairViewport(){
    const h=Math.max(1,host.clientHeight||1)*renderer.getPixelRatio()
    for(const mesh of figure.strandHairMeshes)mesh.setViewportHeight?.(h)
  }
  function applySceneLook(look){
    const mood=moods[look?.light]||moods.nocturne
    const backdrop=solidBackdrop(look)
    const deep=backdrop?new T.Color(backdrop).getHSL({}).l<.28:(mood.deep??1)>.5
    if(host.parentElement)host.parentElement.dataset.tone=deep?'dark':'light'
    host.style.background=backdrop||mood.bg
    softShadow.visible=look?.floor!==false
  }
  function syncProjection(){
    if(!camera.isOrthographicCamera)return
    const distance=orbit.getDistance()/camera.zoom
    if(camera.zoom!==1){
      camera.position.sub(orbit.target).divideScalar(camera.zoom).add(orbit.target)
      camera.zoom=1
    }
    orbit.minZoom=distance/orbit.maxDistance
    orbit.maxZoom=distance/orbit.minDistance
    const half=distance*Math.tan(camera.fov*Math.PI/360)
    camera.top=half;camera.bottom=-half
    camera.right=half*camera.aspect;camera.left=-camera.right
    camera.updateProjectionMatrix()
  }
  function setProjection(ortho=false){
    if(!!camera.isOrthographicCamera===ortho)return
    const next=ortho?new T.OrthographicCamera(-1,1,1,-1,-10,80):new T.PerspectiveCamera(camera.fov,camera.aspect,.012,80)
    next.fov=camera.fov;next.aspect=camera.aspect
    next.position.copy(camera.position);next.quaternion.copy(camera.quaternion);next.up.copy(camera.up)
    camera=orbit.object=next
    figure._setCamera(camera)
    setOptics(cameraState)
  }
  function setLens(mm){setOptics({focal:mm})}
  function syncField(){
    const c=readOptics(cameraState,cropGate||camera.aspect||1,body.native?.camera)
    camera.fov=fitGate(c.vfov,camera.aspect,cropGate)
    orbit.minDistance=Math.min(.11,.025/Math.tan(c.vfov*Math.PI/360))
    orbit.maxDistance=Math.max(15,6/Math.tan(c.vfov*Math.PI/360))
    return c
  }
  function setOptics(next){
    cameraState=next
    const previous=camera.fov,c=syncField()
    const factor=Math.tan(previous*Math.PI/360)/Math.tan(camera.fov*Math.PI/360)
    camera.near=camera.isOrthographicCamera?-10:c.near*.01
    lensFar=camera.isOrthographicCamera?1000:c.far?c.far*.01:camera.near*1e9
    camera.far=lensFar
    orbit.zoomSpeed=.75*c.speed;orbit.panSpeed=(panOnDrag?1:.76)*c.speed;orbit.rotateSpeed=.68*c.speed
    camera.updateProjectionMatrix()
    camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target)
    baseDistance*=factor
    orbit.update();render()
  }
  function setCropDepth(depth,gate=0){
    cropDepth=Number.isFinite(depth)&&depth>0?depth:0
    const next=cropDepth&&Number.isFinite(gate)&&gate>0?gate:0
    if(cropGate!==next){
      cropGate=next
      layoutGate()
      syncField()
      camera.updateProjectionMatrix()
      if(ready)baseDistance=framing()?.d??baseDistance
    }
    syncCrop()
  }
  function syncCrop(){
    const far=cropDepth?Math.max(camera.near+.0001,orbit.getDistance()+cropDepth):lensFar
    if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix()}
  }
  function render({studioOnly=false}={}){
    if(!ready)return
    if(orbitFrame){cancelAnimationFrame(orbitFrame);orbitFrame=0}
    syncProjection()
    if(cropDepth)syncCrop()
    camera.updateMatrixWorld()
    renderer.render(scene,camera)
    for(const fn of onRender)fn()
  }
  function padding(){
    if(host.classList.contains('canvas-host'))return Math.min(.845,Math.max(.72,1-48/host.clientHeight))
    return Math.max(.48,Math.min(host.clientWidth<540?.744:.803,1-112/host.clientHeight))
  }
  function framing(){
    const box=figure.geometry.boundingBox
    if(!box||box.isEmpty())return null
    const maxHeight=Math.max(box.max.y,.1)
    const narrow=host.clientWidth<540
    const pad=padding()
    const width=(box.max.x-box.min.x)*1.21
    const d=Math.max(maxHeight/pad,width/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360))
    return {d,box,maxHeight,narrow}
  }
  function frame(){
    setCropDepth(0)
    const bounds=framing()
    if(!bounds)return
    const {d,box,maxHeight,narrow}=bounds
    camera.up.set(0,1,0)
    baseDistance=d
    orbit.target.set((box.max.x+box.min.x)*.32,maxHeight*(narrow?.477:.482),0)
    camera.position.set(orbit.target.x,orbit.target.y+d*.048,d)
    orbit.update();render()
  }
  function layoutGate(){
    if(!viewport)return
    const active=!!cropGate&&!preview
    viewport.classList.toggle('camera-gate',active)
    if(active)host.style.setProperty('--gate',cropGate)
    else host.style.removeProperty('--gate')
    measure()
  }
  let lastWidth,lastHeight
  function measure(){
    const w=host.clientWidth,h=host.clientHeight
    const aspect=viewport&&cropGate||w/h
    if(!w||!h||w===lastWidth&&h===lastHeight&&aspect===camera.aspect)return false
    lastWidth=w;lastHeight=h
    renderer.setSize(w,h,!viewport);camera.aspect=aspect
    return true
  }
  function resize(){
    if(!measure())return
    if(cropGate)syncField()
    else if(Number.isFinite(cameraState?.fov))camera.fov=readOptics(cameraState,camera.aspect,body.native?.camera).vfov
    camera.updateProjectionMatrix()
    syncHairViewport()
    if(ready){
      const next=framing()?.d
      if(next&&!cropGate&&Math.abs(orbit.getDistance()/baseDistance-1)<.01){
        camera.position.sub(orbit.target).multiplyScalar(next/baseDistance).add(orbit.target)
      }
      if(next)baseDistance=next
      orbit.update();render()
    }
  }
  function requestOrbit(){
    if(!orbitFrame)orbitFrame=requestAnimationFrame(()=>{orbitFrame=0;render()})
  }
  orbit.addEventListener('change',requestOrbit)

  function syncLoop(){
    const active=ready&&figure.animating
    if(active&&!loopFrame){lastTick=0;loopFrame=requestAnimationFrame(tick)}
    else if(!active&&loopFrame){cancelAnimationFrame(loopFrame);loopFrame=0}
  }
  function tick(now){
    loopFrame=0
    if(!figure.animating)return
    const dt=lastTick?Math.min(.1,(now-lastTick)/1000):0
    lastTick=now
    if(figure.step(dt)){
      if(state)state.joints=figure.jointPositions()
      render()
      loopFrame=requestAnimationFrame(tick)
    }
  }

  function update(m,look,fit=false){
    for(const updateLayer of onUpdate)look=updateLayer(m,look)??look
    state=m;appearance=look
    figure._setCamera(camera)
    figure.update(m,look)
    applySceneLook(look)
    ready=true
    if(fit)frame()
    else render()
    syncLoop()
  }
  function previewSurface(){}
  async function compare(){/* comparison is not available for Genesis 9 */}

  figure.onCharacterReady=()=>{
    if(!state||!appearance)return
    figure.update(state,appearance)
    syncHairViewport()
    if(framing())frame();else render()
    syncLoop()
  }
  figure.onCharacterError=error=>{
    console.error('Genesis 9 character failed to load',error)
    body.onCharacterError?.(error)
  }

  const observer=new ResizeObserver(resize)
  observer.observe(host)
  measure()

  return {
    engine:'genesis',
    renderer,scene,orbit,figure,
    get camera(){return camera},
    get ready(){return ready},
    get model(){return state},get look(){return appearance},
    get reference(){return null},get pipeline(){return null},get quality(){return {stats:{}}},
    get baseDistance(){return baseDistance},
    get cropDepth(){return cropDepth},get cropGate(){return cropGate},
    get floors(){return [softShadow]},
    floor:{floor:softShadow,refresh(){},destroy(){}},
    light:{activeKey:null,dispose(){},setMood(look){const mood=moods[look?.light]||moods.nocturne;return {bg:mood.bg,deep:mood.deep??1}}},
    onRender,onUpdate,
    setPreview(draw){preview=draw;if(cropGate)layoutGate()},
    previewPipeline(){return null},
    setProjection,setLens,setOptics,setCropDepth,padding,frame,render,update,previewSurface,compare,
    clearComparison(){},
    dispose(){
      cancelAnimationFrame(orbitFrame);cancelAnimationFrame(loopFrame)
      viewport?.classList.remove('camera-gate');host.style.removeProperty('--gate')
      observer.disconnect();orbit.dispose();onRender.clear();onUpdate.clear()
      figure.dispose()
      scene.environment?.dispose();softShadow.geometry.dispose();softShadow.material.map?.dispose();softShadow.material.dispose()
      renderer.dispose();renderer.domElement.remove();host.style.background=''
    }
  }
}