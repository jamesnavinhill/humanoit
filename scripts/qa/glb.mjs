// Local GLB character engine browser QA. Run against the local dev backend
// (`npm run dev:backend` with the local character package mounted) after
// installing the two Liminara characters:
//   node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_1k --replace
//   node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_1k_gnm --replace
// Pass HUMANOIT_URL to target another origin.
import {mkdir,stat,readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {unzipSync} from 'fflate'

const base=process.env.HUMANOIT_URL||'http://127.0.0.1:5848/'
const out='output/playwright/glb/'
await mkdir(out,{recursive:true})

const results=[]
let passed=0,failed=0
function ok(condition,label,detail=''){
  if(condition){passed++;results.push({ok:true,label});return true}
  failed++;results.push({ok:false,label,detail})
  throw Error(label+(detail?' : '+detail:''))
}
const status=await fetch(base+'api/humanoit/glb/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
if(!status?.characters?.some(item=>item.id==='base_female_1k')||!status?.characters?.some(item=>item.id==='base_female_1k_gnm')){
  console.error('Local GLB library is missing the two Liminara characters. Install the pack first.')
  process.exit(1)
}

const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',acceptDownloads:true})
page.setDefaultTimeout(90000)
const errors=[]
page.on('pageerror',e=>errors.push('pageerror: '+e.message))
page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text().slice(0,300))})
const shot=name=>page.screenshot({path:out+name+'.png'})
const wait=(fn,arg,timeout=120000)=>page.waitForFunction(fn,arg,{timeout})
const click=selector=>page.locator(selector).first().click()
const ready=()=>wait(()=>document.documentElement.dataset.ready==='true'&&window.humanoit&&!window.humanoit.loading&&window.humanoit.stage?.figure?.ready,null,120000)
const state=()=>page.evaluate(()=>{
  const h=window.humanoit,f=h.stage?.figure
  let headY=null
  const bone=f?.model?.getObjectByName('head_091')
  if(bone){f.model.updateMatrixWorld(true);headY=bone.matrixWorld.elements[13]}
  return {engine:h.s.engine,preset:h.s.preset,name:h.s.name,tab:h.tab,sub:h.sub,glb:h.s.glb,look:h.s.look,
    character:f?.character,ready:f?.ready,counts:f?.counts,morphCount:f?.morphNames?.length||0,
    clips:f?.clips||[],currentClip:f?.currentClip||'',animating:f?.animating,headY}
})
const canvas=()=>page.evaluate(()=>document.querySelector('.canvas-host canvas').toDataURL())
const setRange=(locator,value)=>locator.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))},value)
const paramRow=label=>page.locator('.tool-panel .param').filter({has:page.locator('.param-label',{hasText:label})}).first()
const chip=text=>page.locator('.tool-panel .chip').filter({hasText:text}).first()

try{
  const manifest=await fetch(base+'api/humanoit/glb/manifest',{cache:'no-store'}).then(r=>r.json())
  const baseRecord=manifest.characters.find(item=>item.id==='base_female_1k')
  const gnmRecord=manifest.characters.find(item=>item.id==='base_female_1k_gnm')
  ok(status.available===2&&status.characters.map(item=>item.id).join(',')==='base_female_1k,base_female_1k_gnm','Local GLB library lists both Liminara characters',JSON.stringify(status.characters.map(item=>item.id)))
  ok(baseRecord.morphs.length===0&&gnmRecord.morphs.length===321&&gnmRecord.clips[0].name==='Sexy Poses','manifest carries morph metadata and the embedded clip')
  ok(baseRecord.thumb&&gnmRecord.thumb,'both records carry a preset thumbnail')
  const thumbRes=await fetch(base+'api/humanoit/glb/file/base_female_1k_gnm/thumb.png')
  ok(thumbRes.ok&&(await thumbRes.arrayBuffer()).byteLength>2000,'thumbnails are served from the local library')

  await page.goto(base+'editor.html?qa=1&engine=glb&preset=base_female_1k')
  await ready()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(400)
  const info=await page.evaluate(()=>{
    const h=window.humanoit,f=h.stage.figure
    return {tabs:[...document.querySelectorAll('.library-rail .mode')].map(b=>b.dataset.id),
      counts:f.counts,joints:h.body.jointNames.length,parents:h.body.parents.length,morphs:f.morphNames.slice(),
      panelTitle:document.querySelector('.tool-panel .rail-title h2')?.textContent,
      background:h.stage.renderer.domElement.parentElement.style.background.slice(0,26)}
  })
  ok(JSON.stringify(info.tabs)===JSON.stringify(['Presets','Body','Face','Style','Pose']),'Local GLB tab list',JSON.stringify(info.tabs))
  const s0=await state()
  ok(s0.engine==='glb'&&s0.preset==='base_female_1k'&&s0.character==='base_female_1k'&&s0.name==='Base Female 1k 01','?engine=glb&preset=base_female_1k opens the 1k character',JSON.stringify({engine:s0.engine,preset:s0.preset,name:s0.name}))
  ok(info.counts.meshes===25&&info.counts.bones===188&&info.joints===188&&info.joints===info.parents&&info.counts.triangles===203937,'Base Female 1k loads its 25-mesh 188-bone scene',JSON.stringify(info.counts))
  ok(info.counts.materials===24&&info.counts.textures===70&&info.morphs.length===0,'Base Female 1k carries its authored materials and no morphs',JSON.stringify({materials:info.counts.materials,textures:info.counts.textures}))
  ok(s0.clips.length===1&&s0.clips[0]==='Sexy Poses'&&s0.currentClip==='Sexy Poses','embedded Sexy Poses clip is present')
  ok(info.background.includes('radial-gradient'),'studio backdrop applied')
  await shot('base-1k')
  await page.evaluate(()=>window.humanoit.focus?.('head',false));await page.waitForTimeout(300);await shot('base-1k-head');await page.evaluate(()=>window.humanoit.focus?.('full',false));await page.waitForTimeout(300)

  // ---- Pose: embedded clip playback --------------------------------------
  await click('.library-rail [data-id=Pose]');await page.waitForTimeout(300)
  const clipOptions=await page.locator('.tool-panel select[aria-label="Animation clip"] option').evaluateAll(list=>list.map(o=>o.value))
  ok(clipOptions.length===1&&clipOptions[0]==='Sexy Poses','Pose → Motion lists the embedded clip',JSON.stringify(clipOptions))
  const clipBefore=await canvas()
  await chip('Play').click();await page.waitForTimeout(900)
  const playing=await state()
  ok(playing.glb.motion.playing===true&&playing.animating===true&&playing.glb.motion.clip==='Sexy Poses','Play starts the embedded clip',JSON.stringify(playing.glb.motion))
  ok(playing.headY>1.2&&playing.headY<2.1,'played clip keeps the base rig at human height in metres',String(playing.headY))
  ok((await canvas())!==clipBefore,'playing clip changes the rendered frame')
  await chip('Pause').click();await page.waitForTimeout(300)
  const paused=await state()
  ok(paused.glb.motion.playing===false&&paused.animating===false,'Pause stops clip playback',JSON.stringify(paused.glb.motion))

  // ---- Style: skin grade + scene -----------------------------------------
  await click('.library-rail [data-id=Style]');await page.waitForTimeout(300)
  const skinBefore=await canvas()
  await chip('Fair').click();await page.waitForTimeout(250)
  const skinState=await state()
  ok(Math.abs(skinState.glb.look.skin.tone+0.14)<1e-6&&Math.abs(skinState.glb.look.skin.warmth-0.05)<1e-6,'skin tone preset updates s.glb.look.skin')
  ok((await canvas())!==skinBefore,'skin grade changes the rendered frame')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset skin',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.look.skin.tone===0&&(await state()).glb.look.skin.gloss===1,'Reset skin restores neutral grade')
  await page.locator('.subtabs button').filter({hasText:'Scene'}).first().click();await page.waitForTimeout(200)
  await page.locator('.tool-panel select[aria-label="Light"]').selectOption('daylight');await page.waitForTimeout(200)
  ok((await state()).look.light==='daylight','studio light choice stored')
  const wireBefore=await canvas()
  await page.locator('.tool-panel .line').filter({hasText:'Wireframe'}).locator('input').click();await page.waitForTimeout(300)
  ok((await state()).look.shade==='wire','wireframe toggle stored')
  ok((await canvas())!==wireBefore,'wireframe changes the rendered frame')
  await page.locator('.tool-panel .line').filter({hasText:'Wireframe'}).locator('input').click();await page.waitForTimeout(200)
  ok((await state()).look.shade==='studio','wireframe restores studio shading')

  // ---- Presets: switch to GNM variant ------------------------------------
  await click('.library-rail [data-id=Presets]');await page.waitForTimeout(400)
  const cards=await page.evaluate(()=>[...document.querySelectorAll('.preset')].map(b=>({key:b.dataset.key,label:b.querySelector('.preset-name')?.textContent,thumb:!!b.querySelector('img')})))
  ok(JSON.stringify(cards.map(c=>c.key))===JSON.stringify(['base_female_1k','base_female_1k_gnm'])&&cards.every(c=>c.thumb),'Presets pane lists both Liminara characters with thumbnails',JSON.stringify(cards))
  ok(await page.getByRole('button',{name:'Refresh library',exact:true}).count()===1,'Presets footer offers Refresh library')
  await page.locator('.preset[data-key="base_female_1k_gnm"]').click()
  await wait(()=>window.humanoit.stage?.figure?.character==='base_female_1k_gnm'&&window.humanoit.stage.figure.ready&&!window.humanoit.loading,null,120000)
  await page.waitForTimeout(500)
  const gnm=await state()
  ok(gnm.engine==='glb'&&gnm.preset==='base_female_1k_gnm'&&gnm.glb.character==='base_female_1k_gnm'&&gnm.name==='Base Female 1k GNM 01','Base Female 1k GNM opens from the preset card',JSON.stringify({preset:gnm.preset,name:gnm.name}))
  ok(gnm.counts.meshes===19&&gnm.counts.bones===188&&gnm.counts.materials===22&&gnm.counts.textures===64&&gnm.counts.triangles===238575&&gnm.morphCount===321,'GNM variant loads its 19-mesh 22-material scene with 321 morph targets',JSON.stringify({counts:gnm.counts,morphs:gnm.morphCount}))
  await shot('base-1k-gnm')
  await page.evaluate(()=>window.humanoit.focus?.('head',false));await page.waitForTimeout(300);await shot('base-1k-gnm-head');await page.evaluate(()=>window.humanoit.focus?.('full',false));await page.waitForTimeout(300)

  // ---- Face: GNM identity + expression + tongue ---------------------------
  await click('.library-rail [data-id=Face]');await page.waitForTimeout(400)
  const faceInfo=await page.evaluate(()=>({sub:document.querySelector('.tool-panel .subtabs [aria-pressed=true]')?.textContent,chips:[...document.querySelectorAll('.tool-panel .chip')].map(c=>c.textContent),opts:document.querySelectorAll('.tool-panel select[aria-label="Identity parameter"] option').length}))
  ok(faceInfo.sub==='Identity'&&faceInfo.opts===170&&['Head','Teeth','Eyes'].every(g=>faceInfo.chips.includes(g)),'Face → Identity exposes GNM groups with 170 head PCs',JSON.stringify({sub:faceInfo.sub,opts:faceInfo.opts,chips:faceInfo.chips.slice(0,6)}))
  const idBefore=await canvas()
  await page.locator('.tool-panel select[aria-label="Identity parameter"]').selectOption('GNM_Identity_head_007');await page.waitForTimeout(200)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),1.5);await page.waitForTimeout(350)
  ok(Math.abs(((await state()).glb.morphs.GNM_Identity_head_007||0)-1.5)<1e-6,'identity slider writes s.glb.morphs')
  ok((await canvas())!==idBefore,'identity morph changes the rendered frame')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset identity',exact:true}).click();await page.waitForTimeout(200)
  ok(!('GNM_Identity_head_007' in (await state()).glb.morphs),'Reset identity clears identity morphs')
  await page.locator('.tool-panel .subtabs button').filter({hasText:'Expression'}).first().click();await page.waitForTimeout(300)
  const exprInfo=await page.evaluate(()=>({opts:document.querySelectorAll('.tool-panel select[aria-label="Expression parameter"] option').length,params:document.querySelectorAll('.tool-panel .param').length}))
  ok(exprInfo.opts===63&&exprInfo.params===6,'Expression panel exposes 63 expressions and 5 tongue sliders',JSON.stringify(exprInfo))
  const exprBefore=await canvas()
  await page.locator('.tool-panel select[aria-label="Expression parameter"]').selectOption('GNM_jaw_drop');await page.waitForTimeout(150)
  await setRange(paramRow('Jaw drop').locator('input.track'),0.8);await page.waitForTimeout(300)
  ok(Math.abs(((await state()).glb.morphs.GNM_jaw_drop||0)-0.8)<1e-6,'expression slider writes the GNM expression morph')
  ok((await canvas())!==exprBefore,'expression morph changes the rendered frame')
  await shot('base-1k-gnm-expression')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset expression',exact:true}).click();await page.waitForTimeout(200)
  ok(Object.keys((await state()).glb.morphs).length===0,'Reset expression clears expression and tongue morphs')

  // ---- GNM pose clip + export menu + dialog --------------------------------
  await click('.library-rail [data-id=Pose]');await page.waitForTimeout(250)
  await chip('Play').click();await page.waitForTimeout(800)
  const gnmPlaying=await state()
  ok(gnmPlaying.animating===true,'GNM variant plays the embedded clip')
  ok(gnmPlaying.headY>1.2&&gnmPlaying.headY<2.1,'played clip keeps the GNM rig at human height in metres',String(gnmPlaying.headY))
  await chip('Pause').click();await page.waitForTimeout(200)
  ok((await state()).animating===false,'GNM variant pauses the embedded clip')

  await page.evaluate(()=>window.humanoit.exportMenu());await page.waitForTimeout(200)
  const exportItems=await page.evaluate(()=>[...document.querySelectorAll('dialog[open] .action-row')].map(b=>b.querySelector('strong,b,h3,span')?.textContent?.trim()||b.textContent.trim()))
  ok(exportItems.length===2&&exportItems.every(text=>/^(Editable project|Viewport image)/.test(text)),'Local GLB Export menu lists project and PNG only',JSON.stringify(exportItems))
  await page.keyboard.press('Escape');await page.waitForTimeout(200)
  await page.evaluate(()=>window.humanoit.changeEngine());await page.waitForTimeout(250)
  const engines=await page.evaluate(()=>[...document.querySelectorAll('dialog[open] .action-row')].map(b=>b.textContent))
  ok(engines.length===5&&engines.some(text=>text.startsWith('Local GLB'))&&engines.some(text=>text.startsWith('DAZ Studio'))&&engines.some(text=>text.startsWith('Genesis 9'))&&engines.some(text=>text.startsWith('MetaHuman'))&&engines.some(text=>text.startsWith('Momentum')),'Choose a body engine lists Local GLB as a fifth engine',JSON.stringify(engines))
  await page.keyboard.press('Escape');await page.waitForTimeout(200)

  const pngDownload=page.waitForEvent('download',{timeout:30000})
  await page.evaluate(()=>window.humanoit.capture())
  const pngFile=await pngDownload
  const pngPath=out+'gnm-capture.png'
  await pngFile.saveAs(pngPath)
  ok((await stat(pngPath)).size>40000,'viewport PNG capture downloads a rendered image')

  // ---- ZIP + saved preset reload ------------------------------------------
  await click('.library-rail [data-id=Face]');await page.waitForTimeout(250)
  await page.locator('.tool-panel .subtabs button').filter({hasText:'Identity'}).first().click();await page.waitForTimeout(250)
  await page.locator('.tool-panel select[aria-label="Identity parameter"]').selectOption('GNM_Identity_head_007');await page.waitForTimeout(150)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),0.75);await page.waitForTimeout(250)
  const zipDownload=page.waitForEvent('download',{timeout:30000})
  await page.evaluate(()=>window.humanoit.downloadProject())
  const zipFile=await zipDownload
  const zipPath=out+'gnm-project.zip'
  await zipFile.saveAs(zipPath)
  const zipped=unzipSync(new Uint8Array(await readFile(zipPath)))
  const doc=JSON.parse(Buffer.from(zipped['project.json']).toString('utf8'))
  ok(doc.engine==='glb'&&doc.preset==='base_female_1k_gnm'&&doc.glb?.character==='base_female_1k_gnm'&&Math.abs((doc.glb.morphs.GNM_Identity_head_007||0)-0.75)<1e-6,'Downloaded project ZIP carries engine:glb and s.glb',JSON.stringify({engine:doc.engine,preset:doc.preset,morph:doc.glb?.morphs?.GNM_Identity_head_007}))
  await click('.library-rail [data-id=Presets]');await page.waitForTimeout(250)
  await page.getByRole('button',{name:'Save as preset',exact:true}).click()
  await wait(()=>window.humanoit.saveId&&!window.humanoit.loading)
  const savedId=await page.evaluate(()=>window.humanoit.saveId)
  await page.reload()
  await ready()
  const reopened=await state()
  ok(reopened.engine==='glb'&&reopened.preset==='base_female_1k_gnm'&&Math.abs((reopened.glb.morphs.GNM_Identity_head_007||0)-0.75)<1e-6&&reopened.character==='base_female_1k_gnm','saved project reopens with engine:glb and its morph state intact',JSON.stringify({engine:reopened.engine,preset:reopened.preset,morph:reopened.glb?.morphs?.GNM_Identity_head_007}))
  await shot('reopened')
  await page.evaluate(async id=>{const row=window.humanoit.saved.find(item=>item.id===id);if(row)await window.humanoit.deleteSaved(row)},savedId)

  ok(errors.length===0,'no console or page errors',errors.slice(0,3).join(' | '))
}catch(error){
  try{await shot('fail')}catch{}
  console.error('FAILED: '+error.message)
  if(errors.length)console.error('errors:',errors.slice(0,4).join(' | '))
  process.exitCode=1
}finally{
  await browser.close()
}
for(const r of results){if(r.ok)console.log('ok  '+r.label);else console.log('FAIL '+r.label+(r.detail?' : '+r.detail:''))}
console.log('\nglb engine QA: '+passed+' passed, '+failed+' failed')
if(failed)process.exitCode=1
