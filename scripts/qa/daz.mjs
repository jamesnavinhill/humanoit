// DAZ character bridge engine browser QA. Run against the local dev backend
// (`npm run dev:backend`) with at least Kat and Matt bridged:
//   node scripts/daz-bridge.mjs export --preset "<Kat for Genesis 9.duf>" --name Kat --id kat
// Pass HUMANOIT_URL to target another origin.
import {mkdir,stat,readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {unzipSync} from 'fflate'

const base=process.env.HUMANOIT_URL||'http://127.0.0.1:5848/'
const out='output/playwright/daz/'
await mkdir(out,{recursive:true})

const results=[]
let passed=0,failed=0
function ok(condition,label,detail=''){
  if(condition){passed++;results.push({ok:true,label});return true}
  failed++;results.push({ok:false,label,detail})
  throw Error(label+(detail?' : '+detail:''))
}
const status=await fetch(base+'api/humanoit/daz/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
if(!status?.characters?.some(item=>item.id==='kat')){
  console.error('DAZ bridge has no Kat character. Export one first (docs/daz-bridge.md).')
  process.exit(1)
}

const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',acceptDownloads:true})
page.setDefaultTimeout(90000)
const errors=[]
page.on('pageerror',e=>errors.push('pageerror: '+e.message))
page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text().slice(0,300))})
const shot=name=>page.screenshot({path:out+name+'.png'})
const wait=(fn,arg,timeout=90000)=>page.waitForFunction(fn,arg,{timeout})
const click=selector=>page.locator(selector).first().click()
const ready=()=>wait(()=>document.documentElement.dataset.ready==='true'&&window.humanoit&&!window.humanoit.loading&&window.humanoit.stage?.figure?.ready,null,120000)
const state=()=>page.evaluate(()=>{
  const h=window.humanoit,f=h.stage?.figure
  return {engine:h.s.engine,preset:h.s.preset,name:h.s.name,tab:h.tab,sub:h.sub,daz:h.s.daz,look:h.s.look,
    character:f?.character,ready:f?.ready,counts:f?.counts,morphCount:f?.morphNames?.length||0}
})
const canvas=()=>page.evaluate(()=>document.querySelector('.canvas-host canvas').toDataURL())
const setRange=(locator,value)=>locator.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))},value)
const paramRow=label=>page.locator('.tool-panel .param').filter({has:page.locator('.param-label',{hasText:label})}).first()
const chip=text=>page.locator('.tool-panel .chip').filter({hasText:text}).first()

try{
  await page.goto(base+'editor.html?qa=1&engine=daz&preset=kat')
  await ready()
  await page.evaluate(()=>document.fonts.ready)
  const info=await page.evaluate(()=>{
    const h=window.humanoit,f=h.stage.figure
    return {tabs:[...document.querySelectorAll('.library-rail .mode')].map(b=>b.dataset.id),
      counts:f.counts,joints:h.body.jointNames.length,parents:h.body.parents.length,
      morphs:f.morphNames.slice(),panelTitle:document.querySelector('.tool-panel .rail-title h2')?.textContent,
      params:document.querySelectorAll('.tool-panel .param').length,
      background:h.stage.renderer.domElement.parentElement.style.background.slice(0,26)}
  })
  ok(status.characters.some(item=>item.id==='kat')&&status.characters.some(item=>item.id==='matt'),'DAZ bridge serves bridged characters (Kat, Matt)')
  ok(JSON.stringify(info.tabs)===JSON.stringify(['Presets','Body','Face','Style']),'DAZ Studio tab list',JSON.stringify(info.tabs))
  const s0=await state()
  ok(s0.engine==='daz'&&s0.preset==='kat'&&s0.character==='kat'&&s0.name==='Kat 01','?engine=daz&preset=kat opens Kat 01')
  ok(info.counts.meshes===6&&info.counts.bones===143&&info.joints===143&&info.joints===info.parents,'Kat loads its bridged multi-mesh scene and 143-bone skeleton',JSON.stringify(info.counts))
  ok(info.counts.textures>=10&&info.morphs.length>=40,'authored textures and exported morph targets are present',JSON.stringify({textures:info.counts.textures,morphs:info.morphs.length}))
  ok(info.params===16&&['Arms length','Height','Feminine','Masculine'].every(label=>info.morphs.length>0),'Body panel lists exported proportion and shape morphs')
  ok(info.background.includes('radial-gradient'),'studio backdrop applied')
  await shot('kat')

  // ---- Body morphs --------------------------------------------------------
  await click('.library-rail [data-id=Body]');await page.waitForTimeout(300)
  const before=await canvas()
  await setRange(paramRow(/^Height$/).locator('input.track'),0.25);await page.waitForTimeout(300)
  const height=await state()
  ok(Math.abs((height.daz.morphs.body_bs_ProportionHeight||0)-0.25)<1e-6,'body morph slider writes s.daz.morphs',JSON.stringify(height.daz.morphs))
  const after=await canvas()
  ok(before!==after,'body morph changes the rendered frame')
  await page.getByRole('button',{name:/Undo/}).first().click();await page.waitForTimeout(300)
  ok(!((await state()).daz.morphs.body_bs_ProportionHeight>0),'undo restores the previous morph')
  await setRange(paramRow(/^Height$/).locator('input.track'),0.3);await page.waitForTimeout(200)
  await page.locator('.tool-panel').getByRole('button',{name:'Reset body',exact:true}).click();await page.waitForTimeout(200)
  ok(Object.keys((await state()).daz.morphs).length===0,'Reset body returns to the bridged shape')

  // ---- Face expressions ---------------------------------------------------
  await click('.library-rail [data-id=Face]');await page.waitForTimeout(400)
  const exprSelect=page.locator('.tool-panel select[aria-label="Expression parameter"]')
  const options=await exprSelect.locator('option').evaluateAll(list=>list.map(o=>o.value))
  ok(options.length>=20&&options.includes('facs_bs_EyeBlinkLeft')&&options.includes('facs_bs_MouthSmileLeft'),'Face panel lists exported FACS morphs',String(options.length))
  await exprSelect.selectOption('facs_bs_EyeBlinkLeft');await page.waitForTimeout(200)
  const faceBefore=await canvas()
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),0.8);await page.waitForTimeout(300)
  const faceState=await state()
  ok(Math.abs((faceState.daz.morphs.facs_bs_EyeBlinkLeft||0)-0.8)<1e-6,'expression slider writes the FACS morph')
  ok((await canvas())!==faceBefore,'expression morph changes the rendered frame')
  await page.evaluate(()=>window.humanoit.panel(true));await page.waitForTimeout(150)
  const activeChips=await page.locator('.tool-panel .chip').evaluateAll(list=>list.map(b=>b.textContent.trim()))
  ok(activeChips.some(text=>text.startsWith('Eye blink L 0.80')),'active expression chip appears',JSON.stringify(activeChips))
  await page.locator('.tool-panel').getByRole('button',{name:'Reset expression',exact:true}).click();await page.waitForTimeout(200)
  ok(!('facs_bs_EyeBlinkLeft' in (await state()).daz.morphs),'Reset expression clears expression morphs')
  // Smile + blink screenshot through the UI
  await exprSelect.selectOption('facs_bs_MouthSmileLeft');await page.waitForTimeout(120)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),0.7);await page.waitForTimeout(150)
  await exprSelect.selectOption('facs_bs_MouthSmileRight');await page.waitForTimeout(120)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),0.7);await page.waitForTimeout(150)
  await exprSelect.selectOption('facs_bs_EyeSquintLeft');await page.waitForTimeout(120)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),0.35);await page.waitForTimeout(150)
  await exprSelect.selectOption('facs_bs_EyeSquintRight');await page.waitForTimeout(120)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),0.35);await page.waitForTimeout(250)
  await page.evaluate(()=>window.humanoit.focus?.('head'));await page.waitForTimeout(500)
  await shot('kat-expression')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset expression',exact:true}).click();await page.waitForTimeout(200)

  // ---- Style: skin grade + scene -----------------------------------------
  await click('.library-rail [data-id=Style]');await page.waitForTimeout(300)
  const skinBefore=await canvas()
  await chip('Fair').click();await page.waitForTimeout(250)
  const skinState=await state()
  ok(Math.abs(skinState.daz.look.skin.tone+0.14)<1e-6&&Math.abs(skinState.daz.look.skin.warmth-0.05)<1e-6,'skin tone preset updates s.daz.look.skin')
  ok((await canvas())!==skinBefore,'skin grade changes the rendered frame')
  await setRange(paramRow('Gloss').locator('input.track'),1.3);await page.waitForTimeout(150)
  ok(Math.abs((await state()).daz.look.skin.gloss-1.3)<1e-6,'skin gloss stored')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset skin',exact:true}).click();await page.waitForTimeout(200)
  const skinReset=await state()
  ok(skinReset.daz.look.skin.tone===0&&skinReset.daz.look.skin.gloss===1,'Reset skin restores neutral grade')
  // Scene subtab
  await page.locator('.subtabs button').filter({hasText:'Scene'}).first().click();await page.waitForTimeout(200)
  const sceneSelect=page.locator('.tool-panel select[aria-label="Light"]')
  await sceneSelect.selectOption('daylight');await page.waitForTimeout(250)
  ok((await state()).look.light==='daylight','studio light choice stored')
  const sceneBefore=await canvas()
  await page.locator('.tool-panel .line').filter({hasText:'Wireframe'}).locator('input').click();await page.waitForTimeout(300)
  ok((await state()).look.shade==='wire','wireframe toggle stored')
  ok((await canvas())!==sceneBefore,'wireframe changes the rendered frame')
  await shot('kat-wire')
  await page.locator('.tool-panel .line').filter({hasText:'Wireframe'}).locator('input').click();await page.waitForTimeout(200)
  ok((await state()).look.shade==='studio','wireframe restores studio shading')
  await page.evaluate(()=>{window.humanoit.stage.frame()});await page.waitForTimeout(200)

  // ---- Presets: switching characters + refresh ---------------------------
  await click('.library-rail [data-id=Presets]');await page.waitForTimeout(500)
  const cards=await page.locator('.preset').evaluateAll(list=>list.map(b=>({key:b.dataset.key,label:b.querySelector('.preset-name')?.textContent})))
  ok(JSON.stringify(cards.map(c=>c.key))===JSON.stringify(['kat','matt']),'Presets pane lists bridged characters',JSON.stringify(cards))
  ok(await page.getByRole('button',{name:'Refresh bridge',exact:true}).count()===1,'Presets footer offers Refresh bridge')
  await page.locator('.preset[data-key=matt]').click()
  await wait(()=>window.humanoit.stage?.figure?.character==='matt'&&window.humanoit.stage.figure.ready&&!window.humanoit.loading,null,120000)
  await page.waitForTimeout(500)
  const matt=await state()
  ok(matt.engine==='daz'&&matt.preset==='matt'&&matt.daz.character==='matt'&&matt.name==='Matt 01','Matt opens with its own bridged character',JSON.stringify({preset:matt.preset,name:matt.name}))
  ok(matt.counts.meshes===6&&matt.counts.bones===143&&matt.morphCount>=38,'Matt scene carries skeleton and morph targets',JSON.stringify({counts:matt.counts,morphs:matt.morphCount}))
  await shot('matt')
  await page.getByRole('button',{name:'Refresh bridge',exact:true}).click();await page.waitForTimeout(800)
  ok((await state()).character==='matt','Refresh bridge keeps the open character')
  await page.locator('.preset[data-key=kat]').click()
  await wait(()=>window.humanoit.stage?.figure?.character==='kat'&&window.humanoit.stage.figure.ready&&!window.humanoit.loading,null,120000)
  await page.waitForTimeout(300)

  // ---- Export menu, engine dialog, PNG capture, project ZIP ---------------
  await page.evaluate(()=>window.humanoit.exportMenu());await page.waitForTimeout(200)
  const exportItems=await page.evaluate(()=>[...document.querySelectorAll('dialog[open] .action-row')].map(b=>b.querySelector('strong,b,h3,span')?.textContent?.trim()||b.textContent.trim()))
  ok(exportItems.length===2&&exportItems.every(text=>/^(Editable project|Viewport image)/.test(text)),'DAZ Studio Export menu lists project and PNG only',JSON.stringify(exportItems))
  await page.keyboard.press('Escape');await page.waitForTimeout(200)
  await page.evaluate(()=>window.humanoit.changeEngine());await page.waitForTimeout(250)
  const engines=await page.evaluate(()=>[...document.querySelectorAll('dialog[open] .action-row')].map(b=>b.textContent))
  ok(engines.length===5&&engines.some(text=>text.startsWith('DAZ Studio'))&&engines.some(text=>text.startsWith('Genesis 9'))&&engines.some(text=>text.startsWith('MetaHuman'))&&engines.some(text=>text.startsWith('Momentum'))&&engines.some(text=>text.startsWith('Local GLB')),'Choose a body engine lists DAZ Studio beside Genesis 9, MetaHuman, Momentum and Local GLB',JSON.stringify(engines))
  await page.keyboard.press('Escape');await page.waitForTimeout(200)
  const pngDownload=page.waitForEvent('download',{timeout:30000})
  await page.evaluate(()=>window.humanoit.capture())
  const pngFile=await pngDownload
  const pngPath=out+'kat-capture.png'
  await pngFile.saveAs(pngPath)
  ok((await stat(pngPath)).size>40000,'viewport PNG capture downloads a rendered image')

  // ---- Save as preset + reload --------------------------------------------
  await click('.library-rail [data-id=Body]');await page.waitForTimeout(250)
  await setRange(paramRow(/^Height$/).locator('input.track'),0.25);await page.waitForTimeout(250)
  const zipDownload=page.waitForEvent('download',{timeout:30000})
  await page.evaluate(()=>window.humanoit.downloadProject())
  const zipFile=await zipDownload
  const zipPath=out+'kat-project.zip'
  await zipFile.saveAs(zipPath)
  const zipped=unzipSync(new Uint8Array(await readFile(zipPath)))
  const doc=JSON.parse(Buffer.from(zipped['project.json']).toString('utf8'))
  ok(doc.engine==='daz'&&doc.preset==='kat'&&doc.daz?.character==='kat'&&Math.abs(doc.daz.morphs.body_bs_ProportionHeight-0.25)<1e-6,'Downloaded project ZIP carries engine:daz and s.daz')
  await click('.library-rail [data-id=Presets]');await page.waitForTimeout(250)
  await page.getByRole('button',{name:'Save as preset',exact:true}).click()
  await wait(()=>window.humanoit.saveId&&!window.humanoit.loading)
  const savedId=await page.evaluate(()=>window.humanoit.saveId)
  await page.reload()
  await ready()
  const reopened=await state()
  ok(reopened.engine==='daz'&&reopened.preset==='kat'&&Math.abs((reopened.daz.morphs.body_bs_ProportionHeight||0)-0.25)<1e-6&&reopened.character==='kat','saved project reopens with engine:daz and its state intact',JSON.stringify({engine:reopened.engine,preset:reopened.preset,height:reopened.daz?.morphs?.body_bs_ProportionHeight}))
  await shot('reopened')
  await page.evaluate(async id=>{
    const row=window.humanoit.saved.find(item=>item.id===id)
    if(row)await window.humanoit.deleteSaved(row)
  },savedId)

  ok(errors.length===0,'no console or page errors',errors.slice(0,3).join(' | '))
}catch(error){
  try{await shot('fail')}catch{}
  console.error('\nFAILED: '+error.message)
  if(errors.length)console.error('errors:',errors.slice(0,4).join('\n'))
  process.exitCode=1
}finally{
  await browser.close()
}
for(const r of results){if(r.ok)console.log('ok  '+r.label);else console.log('FAIL '+r.label+(r.detail?' : '+r.detail:''))}
console.log('\ndaz bridge QA: '+passed+' passed, '+failed+' failed')
if(failed)process.exitCode=1
