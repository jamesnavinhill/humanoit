// Freehand mesh sculpting for Local GLB and Genesis 9 head meshes.
// Brush strokes write sparse bind-pose vertex offsets into engine state; the
// geometry base positions stay untouched so sculpting is fully reversible and
// exported by GLTFExporter with the rest of the character.
import * as THREE from 'three'

function pickTarget(model){
  const candidates=[]
  model.traverse(node=>{
    if(!node.isMesh||!node.geometry?.attributes?.position)return
    const names=[node.material].flat().filter(Boolean).map(m=>m.name||'')
    let priority=0
    if(names.includes('GNM Head'))priority=3
    else if(names.includes('Face'))priority=2
    else if(names.some(n=>/^Head($|-)/.test(n)))priority=1
    if(priority)candidates.push({mesh:node,priority})
  })
  candidates.sort((a,b)=>b.priority-a.priority)
  return candidates[0]?.mesh||null
}

export function createFreehandSculpt(model){
  const mesh=pickTarget(model)
  if(!mesh)return {mesh:null,count:0,apply(){},sculptAt(){return null},points(){return []},clear(){}}
  const pos=mesh.geometry.attributes.position
  const base=new Float32Array(pos.count*3)
  for(let i=0;i<pos.count;i++){base[i*3]=pos.getX(i);base[i*3+1]=pos.getY(i);base[i*3+2]=pos.getZ(i)}
  const offsets=new Map()
  const worldNormal=new THREE.Vector3(),worldPoint=new THREE.Vector3(),localDelta=new THREE.Vector3(),screen=new THREE.Vector3()
  const invQ=new THREE.Quaternion()
  const writeVertex=i=>{
    const o=offsets.get(i)
    if(o)pos.setXYZ(i,base[i*3]+o.x,base[i*3+1]+o.y,base[i*3+2]+o.z)
    else pos.setXYZ(i,base[i*3],base[i*3+1],base[i*3+2])
  }
  function recomputeNormals(){
    const g=mesh.geometry,count=pos.count,out=new Float32Array(count*3)
    const index=g.index
    const ax=pos.getX.bind(pos),ay=pos.getY.bind(pos),az=pos.getZ.bind(pos)
    const add=(a,b,c)=>{
      const axv=ax(a),ayv=ay(a),azv=az(a),bxv=ax(b),byv=ay(b),bzv=az(b),cxv=ax(c),cyv=ay(c),czv=az(c)
      const abx=bxv-axv,aby=byv-ayv,abz=bzv-azv,acx=cxv-axv,acy=cyv-ayv,acz=czv-azv
      const nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx
      out[a*3]+=nx;out[a*3+1]+=ny;out[a*3+2]+=nz
      out[b*3]+=nx;out[b*3+1]+=ny;out[b*3+2]+=nz
      out[c*3]+=nx;out[c*3+1]+=ny;out[c*3+2]+=nz
    }
    if(index){
      for(let i=0;i<index.count;i+=3)add(index.getX(i),index.getX(i+1),index.getX(i+2))
    }else{
      for(let i=0;i+2<count;i+=3)add(i,i+1,i+2)
    }
    for(let i=0;i<count;i++){
      const j=i*3
      const len=Math.hypot(out[j],out[j+1],out[j+2])
      if(len>1e-12){out[j]/=len;out[j+1]/=len;out[j+2]/=len}
      else{out[j]=0;out[j+1]=1;out[j+2]=0}
    }
    // Replace the glTF interleaved normal attribute with a plain buffer so
    // recomputed normals never alias the interleaved position buffer.
    if(mesh.geometry.attributes.normal&&mesh.geometry.attributes.normal.isInterleavedBufferAttribute)mesh.geometry.deleteAttribute('normal')
    mesh.geometry.setAttribute('normal',new THREE.BufferAttribute(out,3))
    mesh.geometry.attributes.normal.needsUpdate=true
  }
  function refreshGeometry(){
    pos.needsUpdate=true
    recomputeNormals()
    mesh.geometry.computeBoundingBox()
    mesh.geometry.computeBoundingSphere()
  }
  function points(){
    return Array.from(offsets.entries())
      .filter(([,o])=>o.lengthSq()>1e-10)
      .map(([i,o])=>[i,Number(o.x.toFixed(5)),Number(o.y.toFixed(5)),Number(o.z.toFixed(5))])
  }
  function apply(list){
    offsets.clear()
    for(const row of Array.isArray(list)?list:[]){
      if(!Array.isArray(row)||row.length!==4)continue
      const i=Number(row[0])|0
      if(i<0||i>=pos.count)continue
      const x=Number(row[1])||0,y=Number(row[2])||0,z=Number(row[3])||0
      let o=offsets.get(i)
      if(!o){o=new THREE.Vector3();offsets.set(i,o)}
      o.x+=x;o.y+=y;o.z+=z
    }
    for(let i=0;i<pos.count;i++)writeVertex(i)
    refreshGeometry()
    return points()
  }
  function clear(){
    offsets.clear()
    for(let i=0;i<pos.count;i++)writeVertex(i)
    refreshGeometry()
  }
  function worldVertex(i,target){
    if(typeof mesh.getVertexPosition==='function'){
      mesh.getVertexPosition(i,target)
      target.applyMatrix4(mesh.matrixWorld)
    }else{
      target.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld)
    }
    return target
  }
  function sculptAt(camera,x,y,{radius=0.018,strength=0.35,mode='inflate'}={}){
    if(!camera)return null
    model.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    // Pick the head vertex closest to the brush position in screen space.
    let best=-1,bestDist=0.18*0.18,bestIndex=-1
    for(let i=0;i<pos.count;i++){
      worldVertex(i,worldPoint)
      screen.copy(worldPoint).project(camera)
      if(screen.z<=-1||screen.z>=1)continue
      const d=(screen.x-x)*(screen.x-x)+(screen.y-y)*(screen.y-y)
      if(d<bestDist){bestDist=d;best=i}
    }
    if(best<0)return null
    worldVertex(best,worldPoint)
    const center=worldPoint.clone()
    const normalAttr=mesh.geometry.attributes.normal
    if(normalAttr&&best<normalAttr.count){
      worldNormal.fromBufferAttribute(normalAttr,best).transformDirection(mesh.matrixWorld).normalize()
    }else{
      worldNormal.copy(camera.position).sub(center).normalize()
    }
    const sign=mode==='deflate'?-1:1
    const amp=Math.max(0.0005,radius*strength*0.45)*sign
    mesh.getWorldQuaternion(invQ).invert()
    let changed=0
    for(let i=0;i<pos.count;i++){
      worldVertex(i,worldPoint)
      const d=worldPoint.distanceTo(center)
      if(d>radius)continue
      const f=Math.pow(1-d/radius,2)
      localDelta.copy(worldNormal).multiplyScalar(amp*f).applyQuaternion(invQ)
      let o=offsets.get(i)
      if(!o){o=new THREE.Vector3();offsets.set(i,o)}
      o.add(localDelta)
      if(o.length()>0.05)o.setLength(0.05)
      writeVertex(i)
      changed++
    }
    if(changed)refreshGeometry()
    return {changed,point:[center.x,center.y,center.z]}
  }
  return {mesh:mesh.name||'Head',count:pos.count,apply,sculptAt,points,clear}
}
