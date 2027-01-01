import {editorPreload} from './services/editor-preload.mjs'
import {localPackages} from './services/package-service.mjs'
import {localCharacter} from './services/epic-local.mjs'
import {genesisService} from './services/genesis-service.mjs'
import {dazService} from './services/daz-service.mjs'
import {glbService} from './services/glb-service.mjs'
import {localMotion} from './services/motion-local.mjs'
import {motionPrompt} from './services/motion-prompt.mjs'
import {projects} from './services/projects.mjs'
import {wizardService} from './services/wizard.mjs'
import {apiKeys} from './services/api-keys.mjs'
import {voiceService} from './services/speech.mjs'
import {clothService} from './services/cloth-bake.mjs'
import {hairService} from './services/hair-studio.mjs'
import {lipService} from './services/lips.mjs'
import {previewVersionPlugin} from './services/preview-version.mjs'
import {webAssets} from './services/web-assets.mjs'
import {coffeeRoutes} from './deploy/coffee.mjs'
import {defineConfig} from 'vite'
import {fileURLToPath} from 'node:url'
import {createReadStream, existsSync, statSync} from 'node:fs'
import {resolve} from 'node:path'
// Several studios launch Vite against the same package. A second optimizer
// must never replace a running editor's lazy export and worker chunks.
const portIndex=process.argv.indexOf('--port')
const port=portIndex>=0?process.argv[portIndex+1]:process.argv.find(a=>a.startsWith('--port='))?.slice(7)
const devPort=5848
const cacheKey=/^\d{1,5}$/.test(port)?port:String(devPort)
function coffeeServer(server){
  server.middlewares.use(coffeeRoutes())
}
// A browser that opened a static web build on this origin keeps its pack
// service worker, which answers the dev backend's package routes with 403.
// The dev backend has no worker, so serve a self-retiring one in its place.
const retireWorkerSource=`self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.registration.unregister()
  for(const client of await self.clients.matchAll({type:'window'}))client.navigate(client.url)
})()))`
// Canon Lab proof assets: the native MHR GLB exports live in the git-ignored
// proof folders (_ops/proof/mhr-v1/phase1/glb and phase3/glb). Serve them in dev/preview
// without copying 30 MB into the repo; a production build can fall back to a
// public/body/mhr copy if one is placed there.
function mhrProofAssets(){
  const humanRoot=resolve(fileURLToPath(new URL('.',import.meta.url)),'../..')
  const files={
    '/body/mhr/mhr_body_lod1.glb':resolve(humanRoot,'_ops/proof/mhr-v1/phase1/glb/mhr_body_lod1.glb'),
    '/body/mhr/mhr_body_lod1_probe.glb':resolve(humanRoot,'_ops/proof/mhr-v1/phase1/glb/mhr_body_lod1_probe.glb'),
    '/body/mhr/mhr_face_lod1.glb':resolve(humanRoot,'_ops/proof/mhr-v1/phase3/glb/mhr_face_lod1.glb'),
    // Authored MHR skin optics (curvature / thickness per vertex) for the
    // official Momentum engine editor. Generated from native MHR geometry.
    '/studio/momentum.skin':resolve(humanRoot,'_ops/proof/mhr-v1/phase1/skin/momentum_editor.skin'),
    '/studio/momentum.ao':resolve(humanRoot,'_ops/proof/mhr-v1/phase1/skin/momentum_editor.ao'),
  }
  const serve=(req,res,next)=>{
    const path=(req.url||'').split('?')[0]
    const file=files[path]
    if(!file||!existsSync(file))return next()
    res.statusCode=200
    res.setHeader('Content-Type',path.endsWith('.glb')?'model/gltf-binary':'application/octet-stream')
    res.setHeader('Content-Length',String(statSync(file).size))
    res.setHeader('Cache-Control','no-store')
    createReadStream(file).pipe(res)
  }
  return {name:'humanoit-mhr-proof-assets',configureServer(server){server.middlewares.use(serve)},configurePreviewServer(server){server.middlewares.use(serve)}}
}
function retireWebWorker(){
  const serve=(req,res,next)=>{
    if((req.url||'').split('?')[0]!=='/pack-worker.js')return next()
    res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','Service-Worker-Allowed':'/'})
    res.end(retireWorkerSource)
  }
  return {name:'humanoit-retire-web-worker',
    configureServer(server){server.middlewares.use(serve)},
    configurePreviewServer(server){server.middlewares.use(serve)}}
}
export default defineConfig(async ({mode,command})=>{
  const web=mode==='web'
  const isolated=mode==='petite'
  if(isolated&&command!=='serve')throw Error('A private profile is only available on the local development server')
  let profile
  if(command==='serve'&&mode==='character'){
    const {loadProfile}=await import('./scripts/character-runtime/profile.mjs')
    profile=await loadProfile(undefined,{profileOnly:process.env.HUMANOIT_PROFILE_ONLY==='1'})
  }
  const plugins=isolated?[await (await import('./scripts/character-runtime/isolated.mjs')).localModelOnly(process.env.HUMANOIT_HOME)]:web?[webAssets(),editorPreload()]:profile?.profileOnly?[localCharacter(profile)]:
    [retireWebWorker(),mhrProofAssets(),localCharacter(profile),localPackages(profile),genesisService,dazService,glbService,apiKeys,wizardService,projects,localMotion,hairService,clothService,lipService,voiceService]
  if(command==='serve'&&(isolated||web)&&process.env.HUMANOIT_HOME){
    const {libraryPreview}=await import('./services/library-preview.mjs')
    if(web)plugins.push(await (await import('./scripts/character-runtime/isolated.mjs')).localModelOnly(process.env.HUMANOIT_HOME,true))
    plugins.push(libraryPreview(process.env.HUMANOIT_HOME))
    for(const plugin of plugins){
      if(plugin.configureServer)plugin.configurePreviewServer=plugin.configureServer
    }
  }
  return {
    // A local assistant must use the bridge belonging to this dev checkout.
    // Never emit workstation paths in distributions.
    define:{'import.meta.env.HUMANOIT_WEB_LIBRARY':web||isolated,
      'import.meta.env.HUMANOIT_PROFILE_ONLY':web||isolated||!!profile?.profileOnly,
      'import.meta.env.HUMANOIT_STUDENT':web||isolated||!!profile?.student,
      'import.meta.env.HUMANOIT_NATIVE_TILES':web||isolated||!!profile?.nativeOnly,
      __HUMANOIT_DEV_MCP__:JSON.stringify(!web&&command==='serve'?
      {command:process.execPath,args:[fileURLToPath(new URL('./mcp/server.mjs',import.meta.url))]}:null)},
    // Resolve the original NixieFX ColorPicker imports within this project.
    resolve:{alias:{'@/editor':fileURLToPath(new URL('./src/app/nixie/vfx-editor/editor',import.meta.url)),
      '@/lib':fileURLToPath(new URL('./src/app/nixie/vfx-editor/lib',import.meta.url))}},
    esbuild:{jsx:'automatic'},
    cacheDir:'node_modules/.vite-humanoit-'+cacheKey,
    base:web?'/':'./',worker:{format:'es',plugins:()=>[previewVersionPlugin(web)]},
    plugins:[previewVersionPlugin(web),...(command==='serve'?[motionPrompt]:[]),...plugins,...(!web?[webAssets(false)]:[]),
      {name:'humanoit-coffee',configureServer:coffeeServer,configurePreviewServer:coffeeServer}],
    // Prebundle the lazy wizard’s development JSX runtime so the first open
    // cannot trigger a second Vite optimization and reload the active editor.
    optimizeDeps:{include:['react','react-dom','react-dom/client','react/jsx-runtime','react/jsx-dev-runtime','lucide-react','clsx','tailwind-merge','three','three/addons/loaders/GLTFLoader.js','three/addons/loaders/OBJLoader.js','three/addons/loaders/DRACOLoader.js','three/addons/libs/meshopt_decoder.module.js','three/addons/controls/OrbitControls.js','three/addons/environments/RoomEnvironment.js','three/addons/exporters/GLTFExporter.js','three/addons/exporters/OBJExporter.js','fflate','lucide','meshoptimizer/meshopt_simplifier.module.js','three-mesh-bvh']},
    server:{hmr:false,host:'127.0.0.1',port:devPort,strictPort:true,
      watch:{ignored:['**/output/**','**/tmp/hair-research/**']},
      // Local model assets, portraits and research output are never editor resources.
      fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/tmp/hair-research/**']}},
    preview:{host:'127.0.0.1',port:5848,strictPort:true},
    build:{outDir:web?'output/web':'dist',copyPublicDir:false,target:'es2022',chunkSizeWarningLimit:800,
      rollupOptions:web?{
        input:{main:'index.html',editor:'editor.html','canon-lab':'canon-lab.html',pack:'src/platform/web/worker.js'},
        output:{entryFileNames:chunk=>chunk.name==='pack'?'pack-worker.js':'assets/[name]-[hash].js'}
      }:{input:{main:'index.html',editor:'editor.html',face:'face.html','canon-lab':'canon-lab.html'}}}
  }
})
