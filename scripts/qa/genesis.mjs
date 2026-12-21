// Genesis 9 engine browser QA. Run against the local dev backend
// (`npm run dev:backend` with the character package mounted) after importing a
// pack: `node scripts/packages.mjs import-genesis ../body-lab/out/genesis_pack`.
// Pass HUMANOIT_URL to target another origin.
import {mkdir,stat,readFile,rm} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {unzipSync} from 'fflate'

const base=process.env.HUMANOIT_URL||'http://127.0.0.1:5848/'
const out='output/playwright/genesis/'
await mkdir(out,{recursive:true})

const results=[]
let passed=0
function ok(condition,label,detail=''){
  if(condition){passed++;results.push({ok:true,label});return true}
  results.push({ok:false,label,detail})
  throw Error(label+(detail?' · '+detail:''))
}
const status=await fetch(base+'api/humanoit/genesis/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
if(!status?.installed){
  console.error('Genesis 9 pack is not installed. Build and import a pack first (docs/packages.md).')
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
  return {engine:h.s.engine,preset:h.s.preset,name:h.s.name,tab:h.tab,sub:h.sub,genesis:h.s.genesis,look:h.s.look,
    character:f?.character,ready:f?.ready,counts:f?.counts,eye:f?.eyeLabel,clothColor:f?.clothingColor,
    animating:f?.animating,actionTime:f?.actionTime,rootScale:f?.bodyRig?.rootScale()}
})
const canvas=()=>page.evaluate(()=>document.querySelector('.canvas-host canvas').toDataURL())
const setRange=(locator,value)=>locator.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))},value)
const paramRow=label=>page.locator('.tool-panel .param').filter({has:page.locator('.param-label',{hasText:label})}).first()
const chip=text=>page.locator('.tool-panel .chip').filter({hasText:text}).first()

try{
  await page.goto(base+'editor.html?qa=1&engine=genesis&preset=river')
  await ready()
  await page.evaluate(()=>document.fonts.ready)
  ok(status.characters.join(',')==='river,soline,dylan','pack manifest lists river, soline and dylan')
  const info=await page.evaluate(()=>{
    const h=window.humanoit,f=h.stage.figure
    const meshes=[];f.model.traverse(n=>{if(n.isMesh&&!n.userData?.isStrandHair)meshes.push(n.name)})
    return {tabs:[...document.querySelectorAll('.library-rail .mode')].map(b=>b.dataset.id),
      counts:f.counts,joints:h.body.jointNames.length,parents:h.body.parents.length,
      strands:f.strandHairMeshes.length,visibleStrands:f.strandHairMeshes.filter(m=>m.visible).length,
      clipInfo:f.clipInfo,meshSample:meshes.slice(0,4),panelTitle:document.querySelector('.tool-panel .rail-title h2')?.textContent,
      params:document.querySelectorAll('.tool-panel .param').length,background:h.stage.renderer.domElement.parentElement.style.background.slice(0,26)}
  })
  const initial=await state()
  ok(initial.engine==='genesis'&&initial.preset==='river'&&initial.name==='River 01','?engine=genesis&preset=river opens River 01')
  ok(JSON.stringify(info.tabs)===JSON.stringify(['Presets','Body','Face','Eyes','Hair','Style','Clothing','Pose']),'Genesis 9 tab list',JSON.stringify(info.tabs))
  ok(info.panelTitle==='Body'&&info.params===16,'body panel lists 16 official morphs',info.panelTitle+' '+info.params)
  ok(info.joints===138&&info.parents===138&&info.counts.bones===138,'138-bone official G9 skeleton',JSON.stringify(info.counts))
  ok(info.counts.meshes===14&&info.counts.materials>=20&&info.counts.textures>=20,'River multi-mesh scene with authored materials',JSON.stringify(info.counts))
  ok(info.strands===2&&info.visibleStrands===1,'strand hair styles loaded, one visible')
  ok(Math.abs(initial.rootScale-0.975)<1e-4,'character baseline Body_Height offset (-0.1) applied')
  ok(Math.abs(info.clipInfo.Walk.speed-1.488)<1e-3&&Math.abs(info.clipInfo.Run.speed-3.345)<1e-3&&info.clipInfo.Idle.kind==='idle','clip metadata loaded (Idle/Walk/Jog/Run)')
  const still1=await canvas();await page.waitForTimeout(350);const still2=await canvas()
  ok(still1===still2,'paused Idle frame is deterministic')
  await shot('river')

  // ---- Body ---------------------------------------------------------------
  const beforeBody=await state(),beforeCanvas=await canvas()
  await setRange(paramRow(/^Height$/).locator('input.track'),0.5)
  await page.waitForTimeout(250)
  const afterBody=await state(),afterCanvas=await canvas()
  ok(Math.abs(afterBody.genesis.body.Body_Height-0.5)<1e-6,'body morph slider writes s.genesis.body.Body_Height')
  ok(Math.abs(afterBody.rootScale-1.1)<1e-4,'DSF scale formula follows the morph',String(afterBody.rootScale))
  ok(beforeCanvas!==afterCanvas&&beforeBody.rootScale!==afterBody.rootScale,'body morph changes the rendered frame')
  await shot('river-body-height')
  await page.getByRole('button',{name:/Undo/}).first().click()
  await page.waitForTimeout(400)
  ok((await state()).genesis.body.Body_Height===0,'undo restores the previous body morph')
  await setRange(paramRow(/^Height$/).locator('input.track'),0.5);await page.waitForTimeout(200)
  await page.locator('.tool-panel').getByRole('button',{name:'Reset body',exact:true}).click();await page.waitForTimeout(250)
  ok((await state()).genesis.body.Body_Height===0,'Reset body returns to neutral')

  // ---- Face ---------------------------------------------------------------
  await click('.library-rail [data-id=Face]');await page.waitForTimeout(250)
  ok((await state()).sub==='Identity','Face tab opens Identity')
  const groupChips=await page.locator('.tool-panel .chip').allTextContents()
  ok(['Eyes','Head','Teeth'].every(name=>groupChips.includes(name)),'identity groups Eyes/Head/Teeth',JSON.stringify(groupChips))
  await chip(/^Head$/).click();await page.waitForTimeout(200)
  const idSelect=page.locator('.tool-panel select[aria-label="Identity parameter"]')
  ok(await idSelect.locator('option').count()===170,'170 GNM head identity PCs listed')
  await idSelect.selectOption({index:7});await page.waitForTimeout(150)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),1.2);await page.waitForTimeout(200)
  const identity=await state()
  const identityKeys=Object.keys(identity.genesis.face.identity)
  ok(identityKeys.length===1&&Math.abs(Object.values(identity.genesis.face.identity)[0]-1.2)<1e-6&&identityKeys[0].startsWith('GNM_Identity_head_'),'identity PC strength stored',JSON.stringify(identity.genesis.face.identity))
  await page.evaluate(()=>window.humanoit.panel(true));await page.waitForTimeout(150)
  ok((await page.locator('.tool-panel .chip').allTextContents()).some(text=>text.includes('1.20')),'active identity chips update')
  await shot('river-identity')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset identity',exact:true}).click();await page.waitForTimeout(200)
  ok(Object.keys((await state()).genesis.face.identity).length===0,'Reset identity clears identity PCs')
  await click('.subtabs [data-id=Expression]');await page.waitForTimeout(250)
  ok((await state()).sub==='Expression','Expression subtab opens')
  const exprChips=await page.locator('.tool-panel .chip').allTextContents()
  ok(['Neutral','Smile','Laugh','Surprised','Annoyed','EyeBlinkL','EyeBlinkR'].every(name=>exprChips.includes(name)),'G9 expression chips present')
  await chip(/^Smile$/).click();await page.waitForTimeout(200)
  ok((await state()).genesis.face.expressionChip==='Smile','G9 expression chip sets s.genesis.face.expressionChip')
  const exprSelect=page.locator('.tool-panel select[aria-label="GNM expression"]')
  ok(await exprSelect.locator('option').count()>=60,'GNM expression PCs listed')
  await exprSelect.selectOption('GNM_jaw_thrust');await page.waitForTimeout(150)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),0.8);await page.waitForTimeout(200)
  ok(Math.abs((((await state()).genesis.face.expression.GNM_jaw_thrust)??0)-0.8)<1e-6,'GNM expression strength stored')
  const tongueRows=await page.locator('.tool-panel .param-label').allTextContents()
  ok(['out','left','right','up','down'].every(name=>tongueRows.includes(name)),'five tongue morph sliders present')
  await shot('river-expression')

  // ---- Eyes ---------------------------------------------------------------
  await click('.library-rail [data-id=Eyes]');await page.waitForTimeout(250)
  const irisChips=(await page.locator('.tool-panel .chip').allTextContents()).slice(0,8)
  ok(JSON.stringify(irisChips)===JSON.stringify(['Black','Blue','Blue Alt','Brown','Green','Grey','Amber','Hazel']),'River authored iris presets',JSON.stringify(irisChips))
  await chip(/^Green$/).click()
  await wait(()=>window.humanoit.stage.figure.eyeLabel==='Green')
  ok((await state()).genesis.eyes==='Green','iris map swap recorded and loaded')
  await setRange(paramRow('Iris hue').locator('input.track'),90);await page.waitForTimeout(150)
  ok(Math.abs((await state()).genesis.look.eye.hue-90)<1e-6,'iris hue grade stored')
  await click('.subtabs [data-id=Gaze]');await page.waitForTimeout(200)
  await setRange(page.locator('.tool-panel .param').first().locator('input.track'),20);await page.waitForTimeout(150)
  ok(Math.abs((await state()).genesis.face.gaze.yaw-20)<1e-6,'gaze yaw stored')
  await page.locator('.tool-panel').getByRole('button',{name:'Center gaze',exact:true}).click();await page.waitForTimeout(150)
  ok((await state()).genesis.face.gaze.yaw===0,'Center gaze resets gaze')
  await page.getByRole('button',{name:'Frame both eyes',exact:true}).click();await page.waitForTimeout(500)
  ok(await page.evaluate(()=>window.humanoit.crop==='eyes'),'eyes crop frames the G9 eye joints')
  await shot('river-eyes')
  await page.evaluate(()=>window.humanoit.focus('full'));await page.waitForTimeout(350)

  // ---- Hair ---------------------------------------------------------------
  await click('.library-rail [data-id=Hair]');await page.waitForTimeout(250)
  await chip(/^Pixie$/).click();await page.waitForTimeout(200)
  ok((await state()).genesis.hair.style==='Pixie','Pixie hairstyle selected')
  ok((await page.evaluate(()=>window.humanoit.stage.figure.strandHairMeshes.filter(m=>m.visible).map(m=>m.name).join()))==='river Pixie strands','strand visibility follows style')
  await chip(/^Off$/).click();await page.waitForTimeout(150)
  ok((await page.evaluate(()=>window.humanoit.stage.figure.strandHairMeshes.filter(m=>m.visible).length))===0,'hair Off hides strand meshes')
  await chip(/^On$/).click();await page.waitForTimeout(150)
  await chip(/^Black$/).click();await page.waitForTimeout(150)
  ok((await state()).genesis.hair.color==='#080402','hair colour chip stored')
  await page.locator('.tool-panel input[type=color]').evaluate(el=>{el.value='#336699';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))})
  await page.waitForTimeout(150)
  ok((await state()).genesis.hair.color==='#336699','custom hair colour stored')
  await setRange(paramRow('Sway').locator('input.track'),0.04);await page.waitForTimeout(150)
  ok(Math.abs((await state()).genesis.look.hair.sway-0.04)<1e-6,'hair sway stored')
  await shot('river-pixie')
  await chip(/^Ponytail$/).click();await page.waitForTimeout(150)
  ok((await state()).genesis.hair.style==='Ponytail','Ponytail hairstyle restored')

  // ---- Style --------------------------------------------------------------
  await click('.library-rail [data-id=Style]');await page.waitForTimeout(250)
  await chip(/^Warm$/).click();await page.waitForTimeout(200)
  const skin=(await state()).genesis.look.skin
  ok(Math.abs(skin.tone+0.04)<1e-6&&Math.abs(skin.warmth-0.1)<1e-6,'skin tone preset applies the shader grade')
  await setRange(paramRow('Gloss').locator('input.track'),1.3);await page.waitForTimeout(150)
  ok(Math.abs((await state()).genesis.look.skin.gloss-1.3)<1e-6,'skin gloss stored')
  const skinShot=await canvas()
  await click('.subtabs [data-id=Scene]');await page.waitForTimeout(200)
  await page.locator('.tool-panel .toggle',{hasText:'Wireframe'}).locator('input').check();await page.waitForTimeout(200)
  ok((await state()).look.shade==='wire'&&await page.evaluate(()=>{let wire=false;window.humanoit.stage.figure.model.traverse(n=>{if(n.isMesh&&!n.userData?.isStrandHair&&n.material?.wireframe)wire=true});return wire}),'Wireframe viewport mode enables material wireframe')
  ok(skinShot!==await canvas(),'viewport mode changes the rendered frame')
  await shot('river-wire')
  await page.locator('.tool-panel .toggle',{hasText:'Wireframe'}).locator('input').uncheck();await page.waitForTimeout(200)
  ok((await state()).look.shade==='studio','wireframe off restores studio mode')

  // ---- Clothing -----------------------------------------------------------
  await click('.library-rail [data-id=Clothing]');await page.waitForTimeout(250)
  const beforeCloth=await canvas()
  await chip(/^Red$/).first().click()
  await wait(()=>window.humanoit.stage.figure.clothingColor==='Red')
  ok((await state()).genesis.clothing.color==='Red','authored garment colour map loads')
  ok(beforeCloth!==await canvas(),'garment colour changes the outfit')
  await chip(/^Base$/).click();await page.waitForTimeout(200)
  ok((await state()).genesis.clothing.on===false&&await page.evaluate(()=>window.humanoit.stage.figure.clothingMeshes.every(m=>!m.visible)),'Base hides clothing meshes')
  await chip(/^Dressed$/).click();await page.waitForTimeout(200)
  await chip(/^Necklace$/).click();await page.waitForTimeout(200)
  ok((await state()).genesis.clothing.accessories.Necklace===false&&await page.evaluate(()=>window.humanoit.stage.figure.accessoryMeshes.Necklace.every(m=>!m.visible)),'accessory toggle hides the necklace')
  await page.locator('.tool-panel input[type=color]').evaluate(el=>{el.value='#2255aa';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))})
  await setRange(paramRow('Dye strength').locator('input.track'),0.6);await page.waitForTimeout(200)
  ok((await state()).genesis.look.dye.strength===0.6,'per-garment dye strength stored')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset outfit',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).genesis.clothing.color==='White'&&(await state()).genesis.look.dye.strength===0,'Reset outfit restores colour and dye')

  // ---- Pose / motion ------------------------------------------------------
  await click('.library-rail [data-id=Pose]');await page.waitForTimeout(250)
  ok((await state()).sub==='Motion','Pose tab opens Motion')
  await chip(/^Walk$/).click()
  await wait(()=>window.humanoit.stage.figure.animating)
  await page.waitForTimeout(600)
  const walking=await state()
  ok(walking.genesis.motion.clip==='Walk'&&walking.animating&&walking.actionTime>0.2,'Walk clip plays',String(walking.actionTime))
  await shot('river-walk')
  await chip(/^Pause$/).click();await page.waitForTimeout(200)
  ok(!(await state()).animating,'Pause stops clip playback')
  await setRange(paramRow('Speed').locator('input.track'),0.8);await page.waitForTimeout(150)
  ok(Math.abs((await state()).genesis.motion.speed-0.8)<1e-6,'motion speed stored')
  await chip(/^Idle$/).click();await page.waitForTimeout(150)
  await page.locator('.tool-panel').getByRole('button',{name:'Reset motion',exact:true}).click();await page.waitForTimeout(200)
  const resetMotion=await state()
  ok(resetMotion.genesis.motion.clip==='Idle'&&resetMotion.genesis.motion.speed===1&&!resetMotion.animating,'Reset motion returns to paused Idle')

  // ---- Presets, character switching --------------------------------------
  await click('.library-rail [data-id=Presets]');await page.waitForTimeout(600)
  const cards=await page.locator('.preset').evaluateAll(list=>list.map(b=>({key:b.dataset.key,label:b.querySelector('.preset-name')?.textContent,img:b.querySelector('img')?.naturalWidth||0})))
  ok(JSON.stringify(cards.map(c=>c.key))===JSON.stringify(['river','soline','dylan']),'Presets pane lists River, Soline, Dylan',JSON.stringify(cards))
  ok(cards.every(c=>c.img>0),'preset thumbnails load from the local pack')
  await page.locator('.preset[data-key=soline]').click()
  await wait(()=>window.humanoit.stage?.figure?.character==='soline'&&window.humanoit.stage.figure.ready&&!window.humanoit.loading)
  await page.waitForTimeout(500)
  const soline=await state()
  ok(soline.engine==='genesis'&&soline.preset==='soline'&&soline.genesis.character==='soline'&&soline.counts.meshes===14,'Soline opens with its 14-mesh scene',JSON.stringify(soline.counts))
  ok(Object.keys(soline.genesis.clothing.accessories).includes('Stockings')&&soline.genesis.eyes==='Brown','Soline defaults restored')
  await shot('soline')
  await click('.library-rail [data-id=Presets]');await page.waitForTimeout(300)
  await page.locator('.preset[data-key=dylan]').click()
  await wait(()=>window.humanoit.stage?.figure?.character==='dylan'&&window.humanoit.stage.figure.ready&&!window.humanoit.loading)
  await page.waitForTimeout(500)
  const dylan=await state()
  ok(dylan.preset==='dylan'&&dylan.genesis.character==='dylan'&&dylan.counts.meshes===13,'Dylan opens with its 13-mesh scene',JSON.stringify(dylan.counts))
  ok(Object.keys(dylan.genesis.clothing.accessories).includes('Boots')&&dylan.clothColor==='White','Dylan defaults restored')
  await shot('dylan')
  await page.locator('.preset[data-key=river]').click()
  await wait(()=>window.humanoit.stage?.figure?.character==='river'&&window.humanoit.stage.figure.ready&&!window.humanoit.loading)
  await page.waitForTimeout(300)

  // ---- Custom clip authoring on the G9 skeleton ----------------------------
  await click('.library-rail [data-id=Pose]');await page.waitForTimeout(300)
  const g9ClipCount=await page.evaluate(()=>Object.keys(window.humanoit.stage.figure.clipInfo).length)
  await page.locator('.tool-panel').getByRole('button',{name:'Add authored clip',exact:true}).click();await page.waitForTimeout(350)
  const g9Authored=await state()
  const g9ClipInfo=await page.evaluate(()=>({clips:Object.keys(window.humanoit.stage.figure.clipInfo),names:window.humanoit.stage.figure.customClipNames}))
  ok(g9Authored.genesis.motion.customClips.length===1&&g9Authored.genesis.motion.customClips[0].name==='Custom 1'&&g9ClipInfo.clips.includes('Custom 1')&&g9ClipInfo.clips.length===g9ClipCount+1,'Genesis Pose authors a custom clip on the G9 skeleton',JSON.stringify(g9ClipInfo))
  const g9Before=await canvas()
  await page.locator('.tool-panel .line').filter({has:page.locator('.line-actions')}).filter({hasText:'Custom 1'}).locator('.chip').first().click();await page.waitForTimeout(650)
  const g9Play=await state()
  ok(g9Play.animating===true&&g9Authored.genesis.motion.clip==='Custom 1'&&(await canvas())!==g9Before,'authored G9 clip plays on the character rig',JSON.stringify({clip:g9Authored.genesis.motion.clip,time:g9Play.actionTime}))
  await page.locator('.tool-panel').getByRole('button',{name:'Remove',exact:true}).first().click();await page.waitForTimeout(250)
  ok((await state()).genesis.motion.customClips.length===0,'authored G9 clip can be removed')

  // ---- Export menu, engine dialog, PNG capture, project ZIP ---------------
  await page.evaluate(()=>window.humanoit.exportMenu());await page.waitForTimeout(200)
  const exportItems=await page.evaluate(()=>[...document.querySelectorAll('dialog[open] .action-row')].map(b=>b.querySelector('strong,b,h3,span')?.textContent?.trim()||b.textContent.trim()))
  ok(exportItems.length===3&&exportItems.some(text=>/^Rigged model/.test(text))&&exportItems.some(text=>/^Editable project/.test(text))&&exportItems.some(text=>/^Viewport image/.test(text)),'Genesis Export menu lists rigged model, editable project and viewport image',JSON.stringify(exportItems))
  const g9Download=page.waitForEvent('download',{timeout:180000})
  await page.locator('dialog[open] .action-row').filter({hasText:/^Rigged model/}).first().click()
  await page.locator('dialog.license-dialog button[value=agree]').click()
  const g9File=await g9Download
  const g9Path=out+'river-rigged.glb'
  await g9File.saveAs(g9Path)
  const g9Bytes=await readFile(g9Path)
  const g9JsonLen=g9Bytes.readUInt32LE(12)
  const g9Doc=JSON.parse(g9Bytes.subarray(20,20+g9JsonLen).toString('utf8'))
  const g9AnimNames=(g9Doc.animations||[]).map(a=>a.name)
  ok(g9Bytes.readUInt32LE(0)===0x46546c67&&g9Doc.skins?.length>=10&&g9Doc.meshes?.length>=10&&['Idle','Walk','Jog','Run'].every(name=>g9AnimNames.includes(name)),'G9 rigged GLB export is valid and embeds its clips',JSON.stringify({bytes:g9Bytes.length,meshes:g9Doc.meshes?.length,skins:g9Doc.skins?.length,anims:g9AnimNames}))
  await rm(g9Path,{force:true})
  await page.keyboard.press('Escape');await page.waitForTimeout(200)
  await page.evaluate(()=>window.humanoit.changeEngine());await page.waitForTimeout(250)
  const engines=await page.evaluate(()=>[...document.querySelectorAll('dialog[open] .action-row')].map(b=>b.textContent))
  ok(engines.length===5&&engines.some(text=>text.startsWith('Genesis 9'))&&engines.some(text=>text.startsWith('MetaHuman'))&&engines.some(text=>text.startsWith('Momentum'))&&engines.some(text=>text.startsWith('DAZ Studio'))&&engines.some(text=>text.startsWith('Local GLB')),'Choose a body engine lists Genesis 9 beside MetaHuman, Momentum, DAZ Studio and Local GLB',JSON.stringify(engines))
  await page.keyboard.press('Escape');await page.waitForTimeout(200)
  const pngDownload=page.waitForEvent('download',{timeout:30000})
  await page.evaluate(()=>window.humanoit.capture())
  const pngFile=await pngDownload
  const pngPath=out+'river-capture.png'
  await pngFile.saveAs(pngPath)
  ok((await stat(pngPath)).size>40000,'viewport PNG capture downloads a rendered image')
  const zipDownload=page.waitForEvent('download',{timeout:30000})
  await page.evaluate(()=>window.humanoit.downloadProject())
  const zipFile=await zipDownload
  const zipPath=out+'river-project.zip'
  await zipFile.saveAs(zipPath)
  const zipped=unzipSync(new Uint8Array(await readFile(zipPath)))
  const doc=JSON.parse(Buffer.from(zipped['project.json']).toString('utf8'))
  ok(doc.engine==='genesis'&&doc.preset==='river'&&doc.genesis?.character==='river','Downloaded project ZIP carries engine:genesis and s.genesis')

  // ---- Settings -> Packages ---------------------------------------------~
  await page.evaluate(()=>{window.humanoit.preferences('packages');return true})
  await page.waitForTimeout(1800)
  const packageRows=await page.evaluate(()=>[...document.querySelectorAll('.package-inventory li')].map(li=>li.textContent.replace(/\s+/g,' ').trim()))
  ok(packageRows.some(text=>text.startsWith('Genesis 9 characters')&&text.includes('Installed')),'Settings -> Packages shows Genesis 9 installed',JSON.stringify(packageRows.slice(-4)))
  await page.keyboard.press('Escape');await page.waitForTimeout(250)

  // ---- Save as preset + reload --------------------------------------------
  await click('.library-rail [data-id=Body]');await page.waitForTimeout(250)
  await setRange(paramRow(/^Height$/).locator('input.track'),0.25);await page.waitForTimeout(250)
  await click('.library-rail [data-id=Presets]');await page.waitForTimeout(250)
  await page.getByRole('button',{name:'Save as preset',exact:true}).click()
  await wait(()=>window.humanoit.saveId&&!window.humanoit.loading)
  const savedId=await page.evaluate(()=>window.humanoit.saveId)
  await page.reload()
  await ready()
  const reopened=await state()
  ok(reopened.engine==='genesis'&&reopened.preset==='river'&&Math.abs(reopened.genesis.body.Body_Height-0.25)<1e-6&&reopened.character==='river','saved project reopens with engine:genesis and its state intact',JSON.stringify({engine:reopened.engine,preset:reopened.preset,height:reopened.genesis?.body?.Body_Height}))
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
  for(const row of results)console.log((row.ok?'ok  ':'FAIL')+' '+row.label)
  console.log(`\ngenesis QA: ${passed} passed, ${results.length-passed} failed`)
  await browser.close()
}