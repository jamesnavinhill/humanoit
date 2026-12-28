#!/usr/bin/env node
// Unification capture rig (U0): deterministic, provenance-tracked proof plates.
// Fixed camera/views, fixed viewport sizes (1k/2k), fixed studio look, recorded
// renderer/camera/state provenance and SHA-256 of every PNG.
//
// Usage:
//   node scripts/qa/unification-capture.mjs --tag liminara-gnmbody \
//     --engine glb --preset base_female_1k_gnmbody --sizes 1k,2k \
//     --views full,threeQuarter,head,eyes,mouth
// Options: --out <dir> --url <origin> --seed <n> --access open|restricted
//          --licence "<text>" --page-ui (also save page screenshots)
// Default output: %HUMANOIT_PROOF_ROOT% or ~/Humanoit/PrivateAssets/Proof
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'

const args=process.argv.slice(2)
const opt=(name,fallback)=>{const i=args.indexOf('--'+name);return i>=0?(args[i+1]??true):fallback}
const flag=name=>args.includes('--'+name)
const base=(opt('url','http://127.0.0.1:5848/')).replace(/\/?$/,'/')
const engine=opt('engine','glb')
const preset=opt('preset','base_female_1k_gnmbody')
const tag=opt('tag',engine+'-'+preset)
const seed=Number(opt('seed','20261228'))
const access=opt('access','open')
const licence=opt('licence',access==='open'?'Open fixture — see ASSETS.md / CREDITS.md for attribution':'Restricted — private proof only; never commit, publish or ship')
const sizes=String(opt('sizes','1k')).split(',').filter(Boolean)
const viewsArg=String(opt('views','full,threeQuarter,head,eyes,mouth')).split(',').filter(Boolean)
const proofRoot=resolve(opt('out',process.env.HUMANOIT_PROOF_ROOT||join(homedir(),'Humanoit','PrivateAssets','Proof')))
const date=new Date().toISOString().slice(0,10)
const out=join(proofRoot,tag,date)
await mkdir(out,{recursive:true})

// Fixed framing: view -> [base width, base height] at 1k. 2k doubles both.
const FRAMES={
  full:[1536,1024],threeQuarter:[1536,1024],left:[1536,1024],back:[1536,1024],
  head:[1024,1024],eyes:[1024,768],mouth:[1024,768],torso:[1024,1024],
  handPair:[1024,768],hands:[1024,768],feet:[1024,768],legs:[1024,1024],hips:[1024,1024]
}
const ANGLES={threeQuarter:'threeQuarter',left:'left',back:'back'}
const SCALE={'1k':1,'2k':2}
const git=dir=>{try{return execFileSync('git',['rev-parse','HEAD'],{cwd:dir,encoding:'utf8'}).trim()}catch{return null}}
const sha256=buf=>createHash('sha256').update(buf).digest('hex')

const health=await fetch(base+'api/humanoit/glb/status',{cache:'no-store'}).then(r=>r.ok).catch(()=>false)
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce',deviceScaleFactor:1})
page.setDefaultTimeout(120000)
const errors=[]
page.on('pageerror',e=>errors.push('pageerror: '+e.message))
page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text().slice(0,240))})
const manifest={schema:'humanoit.capture-rig/1',tag,seed,engine,preset,access,licence,date,
  createdAt:new Date().toISOString(),base,proofRoot:out,
  tool:{node:process.version,humanoit:git(process.cwd()),playwright:JSON.parse(await readFile(new URL('../../node_modules/playwright-core/package.json',import.meta.url),'utf8')).version},
  fixed:{views:viewsArg,sizes,frames:FRAMES,angle:{},lens:null,lighting:'studio default (fixed)',seed},captures:[],errors}

const qa=await fetch(base+'editor.html?qa=1&engine='+encodeURIComponent(engine)+'&preset='+encodeURIComponent(preset)).then(r=>r.ok).catch(()=>false)
if(!qa)throw Error('Editor route not reachable at '+base+' (start the dev backend: npm run dev:backend)')
await page.goto(base+'editor.html?qa=1&engine='+encodeURIComponent(engine)+'&preset='+encodeURIComponent(preset))
await page.waitForFunction(()=>document.documentElement.dataset.ready==='true'&&window.humanoit&&!window.humanoit.loading&&window.humanoit.stage?.figure?.ready,null,{timeout:180000})
await page.evaluate(()=>document.fonts.ready)
// Plate mode: detach the studio canvas from the editor chrome so it fills the
// viewport exactly. The stage's own resize loop then sets renderer + camera
// aspect to the fixed capture frame; no UI overlays are composited.
await page.evaluate(()=>{
  const host=document.querySelector('.canvas-host')
  if(host){document.body.appendChild(host);host.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:99999'}
})
await page.waitForTimeout(600)
const info=await page.evaluate(()=>{
  const h=window.humanoit,s=h.stage,c=s.camera,r=s.renderer,f=s.figure
  return {character:f?.character,counts:f?.counts,clips:f?.clips?.length||0,morphs:f?.morphNames?.length||0,
    camera:{fov:c.fov,aspect:c.aspect,near:c.near,far:c.far,position:c.position.toArray(),target:s.orbit.target.toArray()},
    renderer:{toneMapping:r.toneMapping,toneMappingExposure:r.toneMappingExposure,outputColorSpace:r.outputColorSpace,size:r.getSize(new (c.position.constructor)()).toArray?.()||null,pixelRatio:r.getPixelRatio()},
    tab:h.tab,quality:h.s?.quality??null,look:h.s?.look??null,stateKeys:Object.keys(h.s||{})}
})
manifest.fixed.lens={fov:info.camera.fov,near:info.camera.near,far:info.camera.far}
manifest.character={character:info.character,counts:info.counts,clips:info.clips,morphs:info.morphs}
manifest.fixed.renderer={toneMapping:info.renderer.toneMapping,toneMappingExposure:info.renderer.toneMappingExposure,outputColorSpace:info.renderer.outputColorSpace}
manifest.fixed.quality=info.quality
manifest.fixed.look=info.look

for(const size of sizes){
  const scale=SCALE[size]
  if(!scale)throw Error('unknown size '+size)
  for(const view of viewsArg){
    const frame=FRAMES[view]
    if(!frame)throw Error('unknown view '+view)
    const width=frame[0]*scale,height=frame[1]*scale
    await page.setViewportSize({width,height})
    await page.waitForTimeout(220)
    const angle=ANGLES[view]??'front'
    await page.evaluate(([crop,ang])=>{
      const h=window.humanoit
      h.view.focus(crop,ang,false,'both')
    },[view,angle])
    await page.waitForTimeout(320)
    const cam=await page.evaluate(()=>{
      const h=window.humanoit,s=h.stage,c=s.camera
      return {fov:c.fov,aspect:c.aspect,position:c.position.toArray(),target:s.orbit.target.toArray(),crop:h.crop,tab:h.tab}
    })
    const file=tag+'-'+view+'-'+size+'.png'
    const dataUrl=await page.evaluate(()=>document.querySelector('.canvas-host canvas').toDataURL('image/png'))
    const buf=Buffer.from(dataUrl.slice(dataUrl.indexOf(',')+1),'base64')
    await writeFile(join(out,file),buf)
    const entry={file,view,size,width,height,angle,camera:cam,bytes:buf.length,sha256:sha256(buf)}
    if(flag('page-ui')){
      const uiFile=tag+'-'+view+'-'+size+'-ui.png'
      const uiBuf=await page.screenshot({path:join(out,uiFile),type:'png'})
      entry.ui={file:uiFile,bytes:uiBuf.length,sha256:sha256(uiBuf)}
    }
    manifest.captures.push(entry)
    console.log('captured',file,width+'x'+height,buf.length+'b',entry.sha256.slice(0,12))
  }
}
manifest.errors=errors
await writeFile(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
await browser.close()
console.log('manifest',join(out,'manifest.json'))
if(errors.length){console.error('page errors:',errors.slice(0,5));process.exitCode=2}
