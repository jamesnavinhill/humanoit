// Local GLB character stage: camera, orbit, lighting, floor shadow, viewport
// modes, embedded clip playback and capture surface inside Humanoit's viewport.
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {createGlbFigure} from './figure.js'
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

export async function createGlbStage(host,body,{panOnDrag=false}={}){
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
  // Studio lighting and environment match the creator presentation.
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
  const figure=await createGlbFigure(body)
  figure.attachRenderer(renderer)
  if(body.character)await figure.setCharacter(body.character)
  scene.add(figure.group)

  let state,appearance,ready=false,baseDistance=5,cameraState,cropDepth=0,cropGate=0,lensFar=camera.far
  let preview=null,orbitFrame=0,loopFrame=0,lastTick=0
  // X-ray rig overlay: one point per anatomically placed bone origin and a
  // line to its parent bone. Virtual helper bones resting at the origin
  // (armature root, hip group, lower-face group) are skipped so the drawing
  // shows the skeleton, not hierarchy quirks. Never exported.
  let rigOverlay=null,rigEnabled=false
  function disposeRigOverlay(){
    if(!rigOverlay)return
    scene.remove(rigOverlay.lines);scene.remove(rigOverlay.joints)
    rigOverlay.lineGeometry.dispose();rigOverlay.lineMaterial.dispose()
    rigOverlay.jointGeometry.dispose();rigOverlay.jointMaterial.dispose()
    rigOverlay=null
  }
  function updateRigOverlay(){
    if(!rigOverlay)return
    figure.group.updateMatrixWorld(true)
    const {bones,pairs,world,linePositions,jointPositions,lineGeometry,jointGeometry}=rigOverlay
    for(let i=0;i<bones.length;i++){
      const e=bones[i].matrixWorld.elements
      world[i*3]=e[12];world[i*3+1]=e[13];world[i*3+2]=e[14]
    }
    let jointsCount=0
    for(let i=0;i<bones.length;i++){
      if(world[i*3+1]<=0.02)continue
      jointPositions[jointsCount*3]=world[i*3];jointPositions[jointsCount*3+1]=world[i*3+1];jointPositions[jointsCount*3+2]=world[i*3+2]
      jointsCount++
    }
    let lineCount=0
    for(const [child,parent] of pairs){
      const cy=world[child*3+1],py=world[parent*3+1]
      if(cy<=0.02||py<=0.02)continue
      const dx=world[child*3]-world[parent*3],dy=cy-py,dz=world[child*3+2]-world[parent*3+2]
      if(dx*dx+dy*dy+dz*dz>0.64)continue
      linePositions[lineCount*6]=world[child*3];linePositions[lineCount*6+1]=cy;linePositions[lineCount*6+2]=world[child*3+2]
      linePositions[lineCount*6+3]=world[parent*3];linePositions[lineCount*6+4]=py;linePositions[lineCount*6+5]=world[parent*3+2]
      lineCount++
    }
    jointGeometry.setDrawRange(0,jointsCount)
    jointGeometry.attributes.position.needsUpdate=true
    lineGeometry.setDrawRange(0,lineCount*2)
    lineGeometry.attributes.position.needsUpdate=true
    rigOverlay.counts={joints:jointsCount,edges:lineCount}
  }
  function buildRigOverlay(){
    disposeRigOverlay()
    const bones=[];const seen=new Set()
    figure.group.traverse(node=>{if(node.isBone&&!seen.has(node.uuid)){seen.add(node.uuid);bones.push(node)}})
    if(!bones.length)return
    const index=new Map(bones.map((bone,i)=>[bone,i]))
    const childCount=new Map()
    for(const bone of bones){
      if(bone.parent?.isBone&&index.has(bone.parent))childCount.set(index.get(bone.parent),(childCount.get(index.get(bone.parent))||0)+1)
    }
    const pairs=[]
    for(const [i,bone] of bones.entries()){
      if(!bone.parent?.isBone||!index.has(bone.parent))continue
      // Group/fan bones (upper face rig, lower face rig, head root) hold many
      // face bones as children; drawing their edges would be a starburst, not
      // anatomy. Keep their joint dots, skip those spokes.
      if((childCount.get(index.get(bone.parent))||0)>10)continue
      pairs.push([i,index.get(bone.parent)])
    }
    const world=new Float32Array(bones.length*3)
    const linePositions=new Float32Array(pairs.length*6)
    const lineGeometry=new T.BufferGeometry()
    lineGeometry.setAttribute('position',new T.BufferAttribute(linePositions,3))
    const lineMaterial=new T.LineBasicMaterial({color:0xff9f1a,depthTest:false,depthWrite:false,transparent:true,opacity:.94,toneMapped:false})
    const lines=new T.LineSegments(lineGeometry,lineMaterial)
    lines.renderOrder=10;lines.frustumCulled=false
    const jointPositions=new Float32Array(bones.length*3)
    const jointGeometry=new T.BufferGeometry()
    jointGeometry.setAttribute('position',new T.BufferAttribute(jointPositions,3))
    const jointMaterial=new T.PointsMaterial({color:0x0ea5e9,size:6,sizeAttenuation:false,depthTest:false,depthWrite:false,transparent:true,opacity:.96,toneMapped:false})
    const joints=new T.Points(jointGeometry,jointMaterial)
    joints.renderOrder=11;joints.frustumCulled=false
    rigOverlay={bones,pairs,world,linePositions,jointPositions,lineGeometry,lineMaterial,jointGeometry,jointMaterial,lines,joints,counts:{joints:0,edges:0}}
    scene.add(lines);scene.add(joints)
    updateRigOverlay()
  }
  function setRigOverlay(enabled){
    rigEnabled=!!enabled
    if(rigEnabled){if(!rigOverlay)buildRigOverlay()}
    else disposeRigOverlay()
    render()
    return rigEnabled
  }
  const viewport=host.classList.contains('canvas-host')?host.parentElement:null
  const onRender=new Set(),onUpdate=new Set()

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
  function render(){
    if(!ready)return
    if(orbitFrame){cancelAnimationFrame(orbitFrame);orbitFrame=0}
    syncProjection()
    if(cropDepth)syncCrop()
    camera.updateMatrixWorld()
    if(rigEnabled&&rigOverlay)updateRigOverlay()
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
    // Guard against a layout feedback loop: if the host ever reports an
    // absurd size (e.g. a row sized by the canvas itself), keep the last
    // good size instead of feeding the canvas height back into itself.
    if(!w||!h||w>8192||h>8192||w===lastWidth&&h===lastHeight&&aspect===camera.aspect)return false
    lastWidth=w;lastHeight=h
    renderer.setSize(w,h,!viewport);camera.aspect=aspect
    return true
  }
  function resize(){
    if(!measure())return
    if(cropGate)syncField()
    else if(Number.isFinite(cameraState?.fov))camera.fov=readOptics(cameraState,camera.aspect,body.native?.camera).vfov
    camera.updateProjectionMatrix()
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

  const live=()=>!!(figure.animating||figure.dynamicsActive)
  function syncLoop(){
    const active=ready&&live()
    if(active&&!loopFrame){lastTick=0;loopFrame=requestAnimationFrame(tick)}
    else if(!active&&loopFrame){cancelAnimationFrame(loopFrame);loopFrame=0}
  }
  function tick(now){
    loopFrame=0
    if(!live())return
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
    figure.update(m,look)
    applySceneLook(look)
    ready=true
    if(fit)frame()
    else render()
    syncLoop()
  }
  function previewSurface(){}
  async function compare(){/* comparison is not available for the Local GLB engine */}

  figure.onCharacterReady=()=>{
    if(!state||!appearance)return
    figure.update(state,appearance)
    if(rigEnabled)buildRigOverlay()
    if(framing())frame();else render()
    syncLoop()
  }
  figure.onCharacterError=error=>{
    console.error('Local GLB character failed to load',error)
    body.onCharacterError?.(error)
  }

  const observer=new ResizeObserver(resize)
  observer.observe(host)
  measure()

  return {
    engine:'glb',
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
    setRigOverlay,
    get rigOverlay(){return rigEnabled},
    get rigOverlayCounts(){return rigOverlay?.counts?{...rigOverlay.counts}:null},
    setPreview(draw){preview=draw;if(cropGate)layoutGate()},
    previewPipeline(){return null},
    setProjection,setLens,setOptics,setCropDepth,padding,frame,render,update,previewSurface,compare,
    clearComparison(){},
    dispose(){
      cancelAnimationFrame(orbitFrame);cancelAnimationFrame(loopFrame)
      viewport?.classList.remove('camera-gate');host.style.removeProperty('--gate')
      observer.disconnect();orbit.dispose();onRender.clear();onUpdate.clear()
      disposeRigOverlay()
      figure.dispose()
      scene.environment?.dispose();softShadow.geometry.dispose();softShadow.material.map?.dispose();softShadow.material.dispose()
      renderer.dispose();renderer.domElement.remove();host.style.background=''
    }
  }
}
