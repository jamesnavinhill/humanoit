import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createHash,randomUUID} from 'node:crypto'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createCompanion} from '../../companion/server.mjs'
import {companionServer} from '../../companion/main.mjs'
import {glbBase,glbCompanionService} from '../../services/glb-service.mjs'

const editor='https://example.test'

test('paired Companion serves the Local GLB library routes',async t=>{
  const root=await mkdtemp(join(tmpdir(),'glb-companion-'))
  const previous=process.env.HUMANOIT_GLB_ROOT
  process.env.HUMANOIT_GLB_ROOT=root
  t.after(async()=>{if(previous===undefined)delete process.env.HUMANOIT_GLB_ROOT;else process.env.HUMANOIT_GLB_ROOT=previous;await rm(root,{recursive:true,force:true})})
  const glb=Buffer.from('glTF-companion-character-bytes')
  const dir=join(root,'characters','demo')
  await mkdir(dir,{recursive:true})
  await writeFile(join(dir,'character.glb'),glb)
  await writeFile(join(dir,'record.json'),JSON.stringify({
    format:1,version:1,id:'demo',name:'Demo',description:'demo',
    glb:{file:'character.glb',bytes:glb.length,sha256:createHash('sha256').update(glb).digest('hex')},
    morphs:[],clips:[{name:'Idle',duration:1,loop:true}],stats:{bones:1,meshes:1,triangles:1,materials:1,textures:0},
  }))
  const handlers=[]
  const middlewares={use(prefix,handler){if(typeof prefix==='function')handlers.push({prefix:'',handler:prefix});else handlers.push({prefix,handler})}}
  glbCompanionService.configureServer({middlewares})
  const server=createCompanion({
    origins:[editor],port:0,grantFile:join(root,'grants.json'),
    capabilities:async key=>({[key||'glb']:{available:true}}),
    prefixRoutes:[{prefix:glbBase,methods:['GET']}],
    services(req,res){
      const entry=handlers.find(({prefix})=>!prefix||req.url===prefix||req.url.startsWith(prefix+'/'))
      if(!entry)return res.writeHead(404).end()
      req.url=req.url.slice(entry.prefix.length)||'/'
      return entry.handler(req,res,()=>res.writeHead(404).end())
    },
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  const local='http://127.0.0.1:'+server.address().port
  const send=(path,headers={},method='GET')=>fetch(local+path,{method,headers:{origin:editor,...headers}})
  const nonce=randomUUID(),connect='/connect?origin='+encodeURIComponent(editor)+'&nonce='+nonce
  const html=await (await fetch(local+connect)).text()
  const approval=html.match(/'X-Humanoit-Approval':'([\w-]+)'/)[1]
  const approved=await fetch(local+'/v1/approve',{method:'POST',headers:{origin:local,'x-humanoit-approval':approval}})
  assert.equal(approved.status,200)
  const {token}=await approved.json()
  const auth={authorization:'Bearer '+token}
  assert.equal((await send(glbBase+'/status')).status,401)
  const status=await (await send(glbBase+'/status',auth)).json()
  assert.equal(status.available,1)
  assert.equal(status.characters[0].id,'demo')
  const manifest=await (await send(glbBase+'/manifest',auth)).json()
  assert.equal(manifest.characters[0].name,'Demo')
  const file=await send(glbBase+'/file/demo/character.glb',auth)
  assert.equal(file.status,200)
  assert.equal(file.headers.get('content-type'),'model/gltf-binary')
  assert.deepEqual(Buffer.from(await file.arrayBuffer()),glb)
  assert.equal((await send(glbBase+'/file/demo/../record.json',auth)).status,404)
  assert.equal((await send(glbBase+'/status',auth,'POST')).status,405)
  assert.equal((await send(glbBase+'/unknown',auth)).status,404)
  const feature=await (await send('/v1/status?feature=glb',auth)).json()
  assert.deepEqual(feature.capabilities,{glb:{available:true}})
})

test('paired Companion mounts the Local GLB service beside catch-all services',async t=>{
  const root=await mkdtemp(join(tmpdir(),'glb-companion-live-'))
  const saved={home:process.env.HUMANOIT_HOME,glb:process.env.HUMANOIT_GLB_ROOT}
  process.env.HUMANOIT_HOME=join(root,'home')
  process.env.HUMANOIT_GLB_ROOT=root
  t.after(async()=>{
    for(const [key,value] of [['HUMANOIT_HOME',saved.home],['HUMANOIT_GLB_ROOT',saved.glb]])if(value===undefined)delete process.env[key];else process.env[key]=value
    await rm(root,{recursive:true,force:true})
  })
  const glb=Buffer.from('glTF-live-companion-bytes')
  const dir=join(root,'characters','demo')
  await mkdir(dir,{recursive:true})
  await writeFile(join(dir,'character.glb'),glb)
  await writeFile(join(dir,'record.json'),JSON.stringify({
    format:1,version:1,id:'demo',name:'Demo',description:'demo',
    glb:{file:'character.glb',bytes:glb.length,sha256:createHash('sha256').update(glb).digest('hex')},
    morphs:[],clips:[{name:'Idle',duration:1,loop:true}],stats:{bones:1,meshes:1,triangles:1,materials:1,textures:0},
  }))
  const editor='http://127.0.0.1:5850'
  const server=companionServer({origins:[editor],port:0,grantFile:join(root,'grants.json')})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  const local='http://127.0.0.1:'+server.address().port
  const nonce=randomUUID(),html=await (await fetch(local+'/connect?origin='+encodeURIComponent(editor)+'&nonce='+nonce)).text()
  const approval=html.match(/'X-Humanoit-Approval':'([\w-]+)'/)[1]
  const approved=await fetch(local+'/v1/approve',{method:'POST',headers:{origin:local,'x-humanoit-approval':approval}})
  const {token}=await approved.json()
  const headers={origin:editor,authorization:'Bearer '+token}
  const status=await fetch(local+glbBase+'/status',{headers})
  assert.equal(status.status,200)
  assert.equal((await status.json()).characters[0].id,'demo')
  const file=await fetch(local+glbBase+'/file/demo/character.glb',{headers})
  assert.equal(file.status,200)
  assert.deepEqual(Buffer.from(await file.arrayBuffer()),glb)
})
