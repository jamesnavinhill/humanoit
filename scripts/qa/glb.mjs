// Local GLB character engine browser QA. Run against the local dev backend
// (`npm run dev:backend` with the local character package mounted) after
// installing all four Liminara characters:
//   node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_1k --replace
//   node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_1k_gnm --replace
//   node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_2k --replace
//   node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_2k_gnm --replace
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
const allIds=['base_female_1k','base_female_1k_gnm','base_female_2k','base_female_2k_gnm']
const status=await fetch(base+'api/humanoit/glb/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
if(!status||!allIds.every(id=>status.characters?.some(item=>item.id===id))){
  console.error('Local GLB library is missing Liminara characters. Install all four packs first.')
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
  let handScale=null,footScale=null,topVisible=null,hairLongVisible=null,browsVisible=null
  if(f?.model){
    const hand=f.model.getObjectByName('lHand_046'),foot=f.model.getObjectByName('lFoot_123')
    if(hand)handScale=hand.scale.x
    if(foot)footScale=foot.scale.x
    topVisible=f.model.getObjectByName('Liminara_Top')?.visible??null
    hairLongVisible=f.model.getObjectByName('Hair_Long')?.visible??null
    browsVisible=f.model.getObjectByName('Liminara_Brows01')?.visible??null
  }
  return {engine:h.s.engine,preset:h.s.preset,name:h.s.name,tab:h.tab,sub:h.sub,glb:h.s.glb,look:h.s.look,
    character:f?.character,ready:f?.ready,counts:f?.counts,morphCount:f?.morphNames?.length||0,
    clips:f?.clips||[],currentClip:f?.currentClip||'',animating:f?.animating,headY,actionTime:f?.actionTime||0,
    dynamics:f?.dynamicsActive||false,hairParts:f?.hairPartNames||[],garments:f?.garments||[],
    handScale,footScale,topVisible,hairLongVisible,browsVisible}
})
const canvas=()=>page.evaluate(()=>document.querySelector('.canvas-host canvas').toDataURL())
const setRange=(locator,value)=>locator.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))},value)
const esc=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const paramRow=label=>page.locator('.tool-panel .param').filter({has:page.locator('.param-label',{hasText:new RegExp('^'+esc(label)+'$')})}).first()
const setParam=async(label,value)=>{await setRange(paramRow(label).locator('input.track').first(),value);await page.waitForTimeout(220)}
const chip=text=>page.locator('.tool-panel .chip').filter({hasText:text}).first()
const chipExact=text=>page.locator('.tool-panel .chip').filter({hasText:new RegExp('^'+esc(text)+'$')}).first()
const tab=async id=>{await page.locator('.library-rail [data-id='+id+']').first().click();await page.waitForTimeout(300)}
const sub=async name=>{await page.locator('.tool-panel .subtabs button').filter({hasText:name}).first().click();await page.waitForTimeout(280)}
const pickSwatch=async(rowText,index)=>{const sw=page.locator('.tool-panel .color-row').filter({hasText:rowText}).first().locator('.swatch');await sw.nth(index).click();await page.waitForTimeout(250)}
const reloadCharacter=async(id)=>{await tab('Presets');await wait(wanted=>!!document.querySelector('.preset[data-key="'+wanted+'"]'),id);await page.locator('.preset[data-key="'+id+'"]').click();await wait(wanted=>window.humanoit.stage?.figure?.character===wanted&&window.humanoit.stage.figure.ready&&!window.humanoit.loading,id,120000);await page.waitForTimeout(500)}

try{
  const manifest=await fetch(base+'api/humanoit/glb/manifest',{cache:'no-store'}).then(r=>r.json())
  const rec=id=>manifest.characters.find(item=>item.id===id)
  ok(status.available===4&&allIds.every(id=>status.characters.some(item=>item.id===id)),'Local GLB library lists all four Liminara characters',JSON.stringify(status.characters.map(item=>item.id)))
  ok(rec('base_female_1k').morphs.length===0&&rec('base_female_1k_gnm').morphs.length===321&&rec('base_female_2k').morphs.length===0&&rec('base_female_2k_gnm').morphs.length===321,'manifest carries morph metadata for both 1k and 2k GNM variants')
  const clipNames=['Idle','Jog','Run','Sexy Poses','Walk']
  ok(allIds.every(id=>{const clips=rec(id).clips||[];return clips.length===5&&clipNames.every(name=>clips.some(c=>c.name===name&&c.loop===true&&c.duration>0))&&rec(id).thumb}),'all four records carry the five embedded clips and thumbnail',JSON.stringify(rec('base_female_1k').clips))
  const clipDurations=Object.fromEntries(rec('base_female_1k').clips.map(c=>[c.name,c.duration]))
  ok(clipDurations.Idle===5.75&&clipDurations.Walk===0.958&&clipDurations.Jog===0.833&&clipDurations.Run===0.708&&clipDurations['Sexy Poses']===8,'the retargeted Idle, Walk, Jog and Run clips keep their authored durations',JSON.stringify(clipDurations))
  ok(rec('base_female_1k').stats?.triangles===236091&&rec('base_female_1k_gnm').stats?.triangles===270729&&rec('base_female_2k').stats?.meshes===29&&rec('base_female_2k_gnm').stats?.materials===27,'manifest stats distinguish clothed base and GNM variants at 1k and 2k')
  const thumbRes=await fetch(base+'api/humanoit/glb/file/base_female_1k_gnm/thumb.png')
  ok(thumbRes.ok&&(await thumbRes.arrayBuffer()).byteLength>2000,'thumbnails are served from the local library')

  // ---- Base 1k load, tabs, top-bar toggles --------------------------------
  await page.goto(base+'editor.html?qa=1&engine=glb&preset=base_female_1k')
  await ready()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(400)
  const info=await page.evaluate(()=>{
    const h=window.humanoit,f=h.stage.figure
    const hair=document.querySelector('.show-hair input'),cloth=document.querySelector('.show-clothes input')
    return {tabs:[...document.querySelectorAll('.library-rail .mode')].map(b=>b.dataset.id),
      counts:f.counts,joints:h.body.jointNames.length,parents:h.body.parents.length,morphs:f.morphNames.slice(),
      panelTitle:document.querySelector('.tool-panel .rail-title h2')?.textContent,
      background:h.stage.renderer.domElement.parentElement.style.background.slice(0,26),
      hairHidden:hair?.disabled,hairChecked:hair?.checked,clothDisabled:cloth?.disabled,clothChecked:cloth?.checked}
  })
  ok(JSON.stringify(info.tabs)===JSON.stringify(['Presets','Body','Face','Eyes','Hair','Hands','Feet','Style','Clothing','Pose','Dynamics','Animation']),'Local GLB tab list covers the full native tool set',JSON.stringify(info.tabs))
  const s0=await state()
  ok(s0.engine==='glb'&&s0.preset==='base_female_1k'&&s0.character==='base_female_1k'&&s0.name==='Base Female 1k 01','?engine=glb&preset=base_female_1k opens the 1k character',JSON.stringify({engine:s0.engine,preset:s0.preset,name:s0.name}))
  ok(info.counts.meshes===30&&info.counts.bones===188&&info.joints===188&&info.joints===info.parents&&info.counts.triangles===236091,'Base Female 1k loads its clothed 188-bone scene',JSON.stringify(info.counts))
  ok(info.counts.materials===29&&info.counts.textures===76&&info.morphs.length===0,'Base Female 1k carries its authored materials, maps and no morphs',JSON.stringify({materials:info.counts.materials,textures:info.counts.textures}))
  ok(clipNames.every(name=>s0.clips.includes(name))&&s0.clips.length===5,'embedded Idle, Walk, Jog, Run and Sexy Poses clips are present',JSON.stringify(s0.clips))
  ok(s0.hairParts.length===5&&s0.garments.length===4,'hair parts and four garments are detected',JSON.stringify({hair:s0.hairParts,garments:s0.garments.map(g=>g.id)}))
  ok(info.background.includes('radial-gradient'),'studio backdrop applied')
  ok(info.hairHidden===false&&info.hairChecked===true&&info.clothDisabled===false&&info.clothChecked===true,'top-bar hair and clothing toggles are live for Local GLB',JSON.stringify(info))
  await shot('base-1k')
  await page.evaluate(()=>window.humanoit.focus?.('head',false));await page.waitForTimeout(300);await shot('base-1k-head');await page.evaluate(()=>window.humanoit.focus?.('full',false));await page.waitForTimeout(300)

  const beforeClothToggle=await canvas()
  await page.locator('.show-clothes input').click();await page.waitForTimeout(250)
  const clothesOff=await state()
  ok(clothesOff.glb.clothing.on===false&&clothesOff.topVisible===false&&(await canvas())!==beforeClothToggle,'top-bar clothing toggle hides every garment and changes the frame')
  await page.locator('.show-clothes input').click();await page.waitForTimeout(220)
  await page.locator('.show-hair input').click();await page.waitForTimeout(250)
  const hairOff=await state()
  ok(hairOff.glb.hair.on===false&&hairOff.hairLongVisible===false,'top-bar hair toggle hides the hair meshes')
  await page.locator('.show-hair input').click();await page.waitForTimeout(220)
  ok((await state()).glb.hair.on===true&&(await state()).hairLongVisible===true,'top-bar toggles restore hair and clothing')

  // ---- Pose: embedded clip playback, transport, skeleton -------------------
  await tab('Pose')
  ok((await state()).sub==='Preview'&&(await page.locator('.tool-panel .chip-grid[aria-label="Quick clips"] .chip').count())===5,'Pose Preview exposes all five quick clip chips')
  await sub('Motion')
  const clipOptions=await page.locator('.tool-panel select[aria-label="Animation clip"] option').evaluateAll(list=>list.map(o=>o.value))
  ok(clipOptions.length===5&&clipNames.every(name=>clipOptions.includes(name)),'Pose Motion lists all embedded clips',JSON.stringify(clipOptions))
  await page.locator('.tool-panel select[aria-label="Animation clip"]').selectOption('Sexy Poses');await page.waitForTimeout(250)
  const clipBefore=await canvas()
  await chipExact('Play').click();await page.waitForTimeout(900)
  const playing=await state()
  ok(playing.glb.motion.playing===true&&playing.animating===true&&playing.glb.motion.clip==='Sexy Poses','Play starts the embedded clip',JSON.stringify(playing.glb.motion))
  ok(playing.headY>1.2&&playing.headY<2.1,'played clip keeps the rig at human height in metres',String(playing.headY))
  ok((await canvas())!==clipBefore,'playing clip changes the rendered frame')
  await chipExact('Pause').click();await page.waitForTimeout(300)
  const paused=await state()
  ok(paused.glb.motion.playing===false&&paused.animating===false&&paused.actionTime>0,'Pause stops clip playback and freezes the frame',JSON.stringify({motion:paused.glb.motion,time:paused.actionTime}))
  await setParam('Time',1.5)
  const sought=await state()
  ok(Math.abs(sought.glb.motion.time-1.5)<1e-6&&Math.abs(sought.actionTime-1.5)<0.05,'Motion Time slider seeks the paused clip',JSON.stringify({time:sought.actionTime}))
  await setParam('Speed',1.25)
  ok(Math.abs((await state()).glb.motion.speed-1.25)<1e-6,'Motion Speed slider writes s.glb.motion.speed')
  await page.locator('.tool-panel .line').filter({hasText:'Loop clip'}).locator('input').click();await page.waitForTimeout(220)
  ok((await state()).glb.motion.loop===false,'Loop toggle writes s.glb.motion.loop')
  await page.locator('.tool-panel .line').filter({hasText:'Loop clip'}).locator('input').click();await page.waitForTimeout(200)
  await chipExact('Rest').click();await page.waitForTimeout(220)
  ok((await state()).glb.motion.clip===''&&(await state()).glb.motion.playing===false,'Rest chip returns to the rest pose')
  await page.locator('.tool-panel select[aria-label="Animation clip"]').selectOption('Walk');await page.waitForTimeout(250)
  const walkBefore=await canvas()
  await chipExact('Play').click();await page.waitForTimeout(650)
  const walkPlay=await state()
  ok(walkPlay.glb.motion.clip==='Walk'&&walkPlay.animating===true&&(await canvas())!==walkBefore,'Walk clip plays on the character rig')
  await chipExact('Pause').click();await page.waitForTimeout(200)
  await chipExact('Rest').click();await page.waitForTimeout(200)
  await sub('Skeleton')
  const skeleton=await page.locator('.tool-panel .fields').innerText()
  ok(/188 joints/.test(skeleton)&&/Root/.test(skeleton),'Pose Skeleton reports the authored rig joints')

  // ---- Animation library pages -------------------------------------------
  await tab('Animation')
  ok((await state()).sub==='Library','Animation opens on Library')
  await chipExact('Jog').click();await page.waitForTimeout(600)
  ok((await state()).animating===true&&(await state()).glb.motion.playing===true&&(await state()).glb.motion.clip==='Jog','Animation Library starts an embedded clip')
  await chipExact('Pause').click();await page.waitForTimeout(200)
  await sub('Voice');ok(/not embedded/i.test(await page.locator('.tool-panel .fields').innerText()),'Animation Voice page renders')
  await sub('Contacts');ok(/contact/i.test(await page.locator('.tool-panel .fields').innerText()),'Animation Contacts page renders')
  await sub('Bake');ok((await page.getByRole('button',{name:'Download project (.zip)',exact:true}).count())===1,'Animation Bake page offers project export')
  await tab('Pose');await sub('Motion');await chipExact('Rest').click();await page.waitForTimeout(200)

  // ---- Style: skin grade + scene -----------------------------------------
  await tab('Style')
  const skinBefore=await canvas()
  await chipExact('Fair').click();await page.waitForTimeout(250)
  const skinState=await state()
  ok(Math.abs(skinState.glb.look.skin.tone+0.14)<1e-6&&Math.abs(skinState.glb.look.skin.warmth-0.05)<1e-6,'skin tone preset updates s.glb.look.skin')
  ok((await canvas())!==skinBefore,'skin grade changes the rendered frame')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset skin',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.look.skin.tone===0&&(await state()).glb.look.skin.gloss===1,'Reset skin restores neutral grade')
  await sub('Scene')
  await page.locator('.tool-panel select[aria-label="Light"]').selectOption('daylight');await page.waitForTimeout(200)
  ok((await state()).look.light==='daylight','studio light choice stored')
  const wireBefore=await canvas()
  await page.locator('.tool-panel .line').filter({hasText:'Wireframe'}).locator('input').click();await page.waitForTimeout(300)
  ok((await state()).look.shade==='wire','wireframe toggle stored')
  ok((await canvas())!==wireBefore,'wireframe changes the rendered frame')
  await page.locator('.tool-panel .line').filter({hasText:'Wireframe'}).locator('input').click();await page.waitForTimeout(200)
  ok((await state()).look.shade==='studio','wireframe restores studio shading')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset scene',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).look.light==='nocturne'&&(await state()).look.shade==='studio','Reset scene restores studio look')

  // ---- Hair on base -------------------------------------------------------
  await tab('Hair')
  const hairVisibility=await page.locator('.tool-panel .chip-grid[aria-label="Hair visibility"] .chip').allInnerTexts()
  const hairChips=await page.locator('.tool-panel .chip-grid[aria-label="Hair parts"] .chip').allInnerTexts()
  ok(['On','Off'].every(name=>hairVisibility.map(t=>t.trim()).includes(name))&&['Cap','Front','Long','Mid','Thin'].every(name=>hairChips.map(t=>t.trim()).includes(name)),'Hair Hairstyle exposes visibility and all five hair parts',JSON.stringify({hairVisibility,hairChips}))
  const hairPartBefore=await canvas()
  await chipExact('Long').click();await page.waitForTimeout(250)
  ok((await state()).glb.hair.parts.Hair_Long===false&&(await state()).hairLongVisible===false&&(await canvas())!==hairPartBefore,'hair part chip hides one hair mesh')
  await pickSwatch('Hair colour',6)
  ok((await state()).glb.hair.color==='#e59cc8','hair colour swatch writes s.glb.hair.color')
  await setParam('Gloss',1.5)
  ok(Math.abs((await state()).glb.hair.gloss-1.5)<1e-6,'hair gloss slider writes s.glb.hair.gloss')
  await sub('Brows & lashes')
  await page.locator('.tool-panel .line').filter({hasText:'Show brows'}).locator('input').click();await page.waitForTimeout(220)
  ok((await state()).glb.hair.brows===false&&(await state()).browsVisible===false,'Brows & lashes hides brows')
  await page.locator('.tool-panel .line').filter({hasText:'Show lashes'}).locator('input').click();await page.waitForTimeout(220)
  ok((await state()).glb.hair.lashes===false,'Brows & lashes hides lashes')
  await pickSwatch('Brow colour',2)
  ok((await state()).glb.hair.browColor==='#6b2f1c','brow colour swatch writes s.glb.hair.browColor')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset brows & lashes',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.hair.brows===true&&(await state()).glb.hair.lashes===true&&(await state()).glb.hair.browColor==='#000000','Reset brows & lashes restores defaults')
  await sub('Hairstyle')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset hair',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.hair.color==='#ffffff'&&Object.keys((await state()).glb.hair.parts).length===0&&(await state()).glb.hair.on===true,'Reset hair restores all hair state')

  // ---- Hands / Feet -------------------------------------------------------
  await tab('Hands')
  await setParam('Hand size',1.2)
  const handState=await state()
  ok(Math.abs(handState.glb.shape.hands-1.2)<1e-6&&Math.abs(handState.handScale-1.2)<1e-5,'Hand size slider writes shape.hands and scales the hand bone')
  await sub('Pose')
  const fingerBefore=await page.evaluate(()=>window.humanoit.stage.figure.model.getObjectByName('lIndex1_051')?.quaternion.toArray())
  await setParam('Fingers curl',1)
  const fingerAfter=await page.evaluate(()=>window.humanoit.stage.figure.model.getObjectByName('lIndex1_051')?.quaternion.toArray())
  ok((await state()).glb.pose.fingers===1&&JSON.stringify(fingerBefore)!==JSON.stringify(fingerAfter),'Fingers curl rotates finger bones')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset fingers',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.pose.fingers===0,'Reset fingers relaxes the pose')
  await tab('Feet')
  await setParam('Foot size',0.85)
  ok(Math.abs((await state()).glb.shape.feet-0.85)<1e-6,'Foot size slider writes shape.feet')
  await sub('Pose')
  const toeName=await page.evaluate(()=>{let n=null;window.humanoit.stage.figure.model.traverse(o=>{if(!n&&o.isBone&&/^lToe/.test(o.name))n=o.name});return n})
  const toeBefore=await page.evaluate(name=>window.humanoit.stage.figure.model.getObjectByName(name)?.quaternion.toArray(),toeName)
  await setParam('Toes curl',0.8)
  const toeAfter=await page.evaluate(name=>window.humanoit.stage.figure.model.getObjectByName(name)?.quaternion.toArray(),toeName)
  ok((await state()).glb.pose.toes===0.8&&JSON.stringify(toeBefore)!==JSON.stringify(toeAfter),'Toes curl rotates toe bones')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset toes',exact:true}).click();await page.waitForTimeout(200)
  await sub('Shape')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset feet',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.shape.feet===1&&(await state()).glb.pose.toes===0,'Reset feet restores foot shape and pose')

  // ---- Clothing on base ---------------------------------------------------
  await tab('Clothing')
  const garmentChips=await page.locator('.tool-panel .chip-grid[aria-label="Garments"] .chip').allInnerTexts()
  ok(['Top','Shorts','Leggings','Boots'].every(name=>garmentChips.map(t=>t.trim()).includes(name)),'Clothing lists all four garments',JSON.stringify(garmentChips))
  const clothBefore=await canvas()
  await chipExact('Top').click();await page.waitForTimeout(250)
  ok((await state()).glb.clothing.garments.top===false&&(await state()).topVisible===false&&(await canvas())!==clothBefore,'garment chip hides one garment')
  await chipExact('Top').click();await page.waitForTimeout(220)
  await pickSwatch('Top Top colour',4)
  ok((await state()).glb.clothing.colors.Cloth_Top==='#a5323c','garment colour swatch overrides Cloth_Top')
  const clothColor=await page.evaluate(()=>{let c=null;window.humanoit.stage.figure.model.traverse(n=>{if(n.isMesh)for(const m of [n.material].flat())if(m?.name==='Cloth_Top')c='#'+m.color.getHexString()});return c})
  ok(clothColor==='#a5323c','garment colour reaches the authored material',String(clothColor))
  await pickSwatch('Boots Sole colour',0)
  ok((await state()).glb.clothing.colors.Cloth_Sole==='#1b1b1f','second material slot of multi-material boots can be coloured')
  await setParam('Dye strength',0.6)
  await setParam('Fabric roughness',0.75)
  const dye=await state()
  ok(Math.abs(dye.glb.look.dye.strength-0.6)<1e-6&&Math.abs(dye.glb.look.dye.roughness-0.75)<1e-6,'Fabric dye and roughness sliders update s.glb.look.dye')
  await chipExact('Base').click();await page.waitForTimeout(250)
  ok((await state()).glb.clothing.on===false&&(await state()).topVisible===false,'Base chip removes the outfit')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset outfit',exact:true}).click();await page.waitForTimeout(250)
  const outfit=await state()
  ok(outfit.glb.clothing.on===true&&Object.keys(outfit.glb.clothing.colors).length===0&&outfit.glb.look.dye.strength===0&&outfit.topVisible===true,'Reset outfit restores dressed state, colours and dye')
  const clothColorAfter=await page.evaluate(()=>{let c=null;window.humanoit.stage.figure.model.traverse(n=>{if(n.isMesh)for(const m of [n.material].flat())if(m?.name==='Cloth_Top')c='#'+m.color.getHexString()});return c})
  ok(clothColorAfter==='#c96f7f','Reset outfit restores authored garment colour',String(clothColorAfter))

  // ---- Dynamics -----------------------------------------------------------
  await tab('Dynamics')
  const dynBefore=await canvas()
  await setParam('Hair sway',0.8)
  await page.waitForTimeout(750)
  const dyn=await state()
  ok(Math.abs(dyn.glb.dynamics.hairSway-0.8)<1e-6&&dyn.dynamics===true&&(await canvas())!==dynBefore,'Secondary hair sway animates the live hair meshes')
  await setParam('Cloth sway',0.6)
  ok((await state()).glb.dynamics.clothSway===0.6,'Cloth sway slider writes dynamics.clothSway')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset dynamics',exact:true}).click();await page.waitForTimeout(300)
  ok((await state()).glb.dynamics.hairSway===0&&(await state()).dynamics===false,'Reset dynamics stops secondary motion')

  // ---- Presets: switch to 1k GNM variant ----------------------------------
  await tab('Presets');await page.waitForTimeout(400)
  const cards=await page.evaluate(()=>[...document.querySelectorAll('.preset')].map(b=>({key:b.dataset.key,label:b.querySelector('.preset-name')?.textContent,thumb:!!b.querySelector('img')})))
  ok(JSON.stringify(cards.map(c=>c.key))===JSON.stringify(allIds)&&cards.every(c=>c.thumb),'Presets pane lists all four Liminara characters with thumbnails',JSON.stringify(cards))
  ok(await page.getByRole('button',{name:'Refresh library',exact:true}).count()===1,'Presets footer offers Refresh library')
  await reloadCharacter('base_female_1k_gnm')
  const gnm=await state()
  ok(gnm.engine==='glb'&&gnm.preset==='base_female_1k_gnm'&&gnm.glb.character==='base_female_1k_gnm'&&gnm.name==='Base Female 1k GNM 01','Base Female 1k GNM opens from the preset card',JSON.stringify({preset:gnm.preset,name:gnm.name}))
  ok(gnm.counts.meshes===28&&gnm.counts.bones===188&&gnm.counts.materials===27&&gnm.counts.textures===70&&gnm.counts.triangles===270729&&gnm.morphCount===321,'GNM variant loads its 28-part 27-material scene with 321 morph targets',JSON.stringify({counts:gnm.counts,morphs:gnm.morphCount}))
  ok(gnm.garments.length===4&&gnm.hairParts.length===5,'GNM variant keeps clothing and hair metadata')
  await shot('base-1k-gnm')
  await page.evaluate(()=>window.humanoit.focus?.('head',false))

  // ---- Face: identity and expression -------------------------------------
  await tab('Face')
  const faceInfo=await page.evaluate(()=>({sub:document.querySelector('.tool-panel .subtabs [aria-pressed=true]')?.textContent,chips:[...document.querySelectorAll('.tool-panel .chip')].map(c=>c.textContent),opts:document.querySelectorAll('.tool-panel select[aria-label="Identity parameter"] option').length}))
  ok(faceInfo.sub==='Identity'&&faceInfo.opts===170&&['Head','Teeth','Eyes'].every(g=>faceInfo.chips.includes(g)),'Face Identity exposes GNM groups with 170 head PCs',JSON.stringify({sub:faceInfo.sub,opts:faceInfo.opts,chips:faceInfo.chips.slice(0,6)}))
  const idBefore=await canvas()
  await page.locator('.tool-panel select[aria-label="Identity parameter"]').selectOption('GNM_Identity_head_007');await page.waitForTimeout(200)
  await setRange(paramRow('Head 007').locator('input.track'),1.5);await page.waitForTimeout(350)
  ok(Math.abs(((await state()).glb.morphs.GNM_Identity_head_007||0)-1.5)<1e-6,'identity slider writes s.glb.morphs')
  ok((await canvas())!==idBefore,'identity morph changes the rendered frame')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset identity',exact:true}).click();await page.waitForTimeout(200)
  ok(!('GNM_Identity_head_007' in (await state()).glb.morphs),'Reset identity clears identity morphs')
  await sub('Expression')
  const exprInfo=await page.evaluate(()=>({opts:document.querySelectorAll('.tool-panel select[aria-label="Expression parameter"] option').length,params:document.querySelectorAll('.tool-panel .param').length,presets:[...document.querySelectorAll('.tool-panel .chip')].slice(0,11).map(c=>c.textContent)}))
  ok(exprInfo.opts===63&&exprInfo.params===6&&exprInfo.presets.includes('Smile')&&exprInfo.presets.includes('EyeBlinkL'),'Expression panel exposes 63 FACS morphs, 5 tongue sliders and native presets',JSON.stringify(exprInfo))
  const exprBefore=await canvas()
  await chipExact('Smile').click();await page.waitForTimeout(300)
  const smiled=await state()
  ok(smiled.glb.face.expressionChip==='Smile'&&(smiled.glb.morphs.GNM_lip_corner_puller_l||0)>0.5,'expression preset writes its GNM morph set and chip')
  ok((await canvas())!==exprBefore,'expression preset changes the rendered frame')
  await shot('base-1k-gnm-expression-smile')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset expression',exact:true}).click();await page.waitForTimeout(200)
  ok(Object.keys((await state()).glb.morphs).length===0&&(await state()).glb.face.expressionChip==='Neutral','Reset expression clears morphs and returns to Neutral')
  await page.locator('.tool-panel select[aria-label="Expression parameter"]').selectOption('GNM_jaw_drop');await page.waitForTimeout(150)
  const jawBefore=await canvas()
  await setParam('Jaw drop',0.8)
  ok(Math.abs(((await state()).glb.morphs.GNM_jaw_drop||0)-0.8)<1e-6,'expression slider writes the GNM expression morph')
  ok((await canvas())!==jawBefore,'expression morph changes the rendered frame')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset expression',exact:true}).click();await page.waitForTimeout(200)

  // ---- Eyes: iris, lash tint, gaze ---------------------------------------
  await tab('Eyes')
  const hueBefore=await canvas()
  await setParam('Iris hue',90)
  ok((await state()).glb.look.eye.hue===90&&(await canvas())!==hueBefore,'iris hue slider grades the authored iris map')
  await setParam('Pupil',1.5)
  await setParam('Wetness',0.85)
  await chipExact('Brown').click();await page.waitForTimeout(200)
  const eyeLook=await state()
  ok(eyeLook.glb.look.eye.pupil===1.5&&eyeLook.glb.look.eye.wetness===0.85&&eyeLook.glb.look.eye.lash==='Brown','pupil, wetness and lash tint controls update s.glb.look.eye')
  await sub('Gaze')
  const eyeQ0=await page.evaluate(()=>window.humanoit.stage.figure.model.getObjectByName('lEye_0165')?.quaternion.toArray())
  await setParam('Gaze H',20)
  const eyeQ1=await page.evaluate(()=>window.humanoit.stage.figure.model.getObjectByName('lEye_0165')?.quaternion.toArray())
  ok((await state()).glb.face.gaze.yaw===20&&JSON.stringify(eyeQ0)!==JSON.stringify(eyeQ1),'Gaze H rotates the character eye bones')
  await page.locator('.tool-panel').getByRole('button',{name:'Center gaze',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.face.gaze.yaw===0&&(await state()).glb.face.gaze.pitch===0,'Center gaze restores eye direction')
  await sub('Iris')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset eyes',exact:true}).click();await page.waitForTimeout(200)
  const eyeReset=await state()
  ok(eyeReset.glb.look.eye.hue===0&&eyeReset.glb.look.eye.lash==='Black'&&eyeReset.glb.look.eye.wetness===0.5,'Reset eyes restores neutral iris, wetness and lash tint')

  // ---- GNM hair and pose clip --------------------------------------------
  await tab('Hair')
  await chipExact('Mid').click();await page.waitForTimeout(200)
  await pickSwatch('Hair colour',6)
  const hairPink=await state()
  ok(hairPink.glb.hair.parts.Hair_Mid===false&&hairPink.glb.hair.color==='#e59cc8','GNM hair parts and colour controls work')
  await page.locator('.tool-panel').getByRole('button',{name:'Reset hair',exact:true}).click();await page.waitForTimeout(200)
  ok((await state()).glb.hair.color==='#ffffff'&&Object.keys((await state()).glb.hair.parts).length===0,'Reset hair restores GNM hair')
  await tab('Pose');await sub('Motion');await chipExact('Play').click();await page.waitForTimeout(800)
  const gnmPlaying=await state()
  ok(gnmPlaying.animating===true,'GNM variant plays the embedded clip')
  ok(gnmPlaying.headY>1.2&&gnmPlaying.headY<2.1,'played clip keeps the GNM rig at human height in metres',String(gnmPlaying.headY))
  await chipExact('Pause').click();await page.waitForTimeout(200)
  ok((await state()).animating===false,'GNM variant pauses the embedded clip')

  // ---- 2k variant loads ---------------------------------------------------
  await reloadCharacter('base_female_2k_gnm')
  const gnm2k=await state()
  ok(gnm2k.character==='base_female_2k_gnm'&&gnm2k.preset==='base_female_2k_gnm'&&gnm2k.counts.triangles===270729&&gnm2k.counts.materials===27&&gnm2k.morphCount===321,'Base Female 2k GNM opens with its 321 morphs and GNM materials',JSON.stringify({character:gnm2k.character,counts:gnm2k.counts,morphs:gnm2k.morphCount}))
  await shot('base-2k-gnm')
  await reloadCharacter('base_female_2k')
  const base2k=await state()
  ok(base2k.character==='base_female_2k'&&base2k.counts.triangles===236091&&base2k.counts.materials===29&&base2k.garments.length===4,'Base Female 2k opens with its clothed authored materials',JSON.stringify({character:base2k.character,counts:base2k.counts}))
  await shot('base-2k')
  await reloadCharacter('base_female_1k_gnm')

  // ---- Export menu, engine picker, PNG capture ---------------------------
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

  // ---- ZIP + saved preset reload with full v2 state ----------------------
  await tab('Face');await sub('Identity')
  await page.locator('.tool-panel select[aria-label="Identity parameter"]').selectOption('GNM_Identity_head_007');await page.waitForTimeout(150)
  await setParam('Head 007',0.75)
  await tab('Eyes');await sub('Iris');await setParam('Iris hue',30);await chipExact('Auburn').click();await page.waitForTimeout(150)
  await sub('Gaze');await setParam('Gaze H',10)
  await tab('Hair');await pickSwatch('Hair colour',6);await chipExact('Front').click();await page.waitForTimeout(150)
  await tab('Hands');await setParam('Hand size',1.15)
  await tab('Clothing');await pickSwatch('Top Top colour',4);await setParam('Dye strength',0.5)
  await tab('Dynamics');await setParam('Hair sway',0.4)
  const zipDownload=page.waitForEvent('download',{timeout:30000})
  await page.evaluate(()=>window.humanoit.downloadProject())
  const zipFile=await zipDownload
  const zipPath=out+'gnm-project.zip'
  await zipFile.saveAs(zipPath)
  const zipped=unzipSync(new Uint8Array(await readFile(zipPath)))
  const doc=JSON.parse(Buffer.from(zipped['project.json']).toString('utf8'))
  ok(doc.engine==='glb'&&doc.preset==='base_female_1k_gnm'&&doc.glb?.character==='base_female_1k_gnm'&&Math.abs((doc.glb.morphs.GNM_Identity_head_007||0)-0.75)<1e-6,'Downloaded project ZIP carries engine:glb and s.glb',JSON.stringify({engine:doc.engine,preset:doc.preset,morph:doc.glb?.morphs?.GNM_Identity_head_007}))
  ok(doc.glb?.hair?.color==='#e59cc8'&&doc.glb?.clothing?.colors?.Cloth_Top==='#a5323c'&&doc.glb?.face?.gaze?.yaw===10&&doc.glb?.shape?.hands===1.15&&doc.glb?.dynamics?.hairSway===0.4&&doc.glb?.look?.eye?.hue===30&&doc.glb?.look?.eye?.lash==='Auburn'&&doc.glb?.look?.dye?.strength===0.5,'Downloaded project ZIP carries hair, clothing, gaze, shape, dynamics, eye and dye state',JSON.stringify({hair:doc.glb?.hair?.color,colors:doc.glb?.clothing?.colors,gaze:doc.glb?.face?.gaze,shape:doc.glb?.shape}))
  await tab('Presets');await page.waitForTimeout(250)
  await page.getByRole('button',{name:'Save as preset',exact:true}).click()
  await wait(()=>window.humanoit.saveId&&!window.humanoit.loading)
  const savedId=await page.evaluate(()=>window.humanoit.saveId)
  await page.reload()
  await ready()
  const reopened=await state()
  ok(reopened.engine==='glb'&&reopened.preset==='base_female_1k_gnm'&&Math.abs((reopened.glb.morphs.GNM_Identity_head_007||0)-0.75)<1e-6&&reopened.character==='base_female_1k_gnm','saved project reopens with engine:glb and its morph state intact',JSON.stringify({engine:reopened.engine,preset:reopened.preset,morph:reopened.glb?.morphs?.GNM_Identity_head_007}))
  ok(reopened.glb.hair.color==='#e59cc8'&&reopened.glb.hair.parts.Hair_Front===false&&reopened.glb.clothing.colors.Cloth_Top==='#a5323c'&&reopened.glb.face.gaze.yaw===10&&reopened.glb.shape.hands===1.15&&reopened.glb.dynamics.hairSway===0.4&&reopened.glb.look.eye.hue===30&&reopened.glb.look.eye.lash==='Auburn'&&reopened.glb.look.dye.strength===0.5,'saved project reopens with hair, clothing, gaze, shape, dynamics, eye and dye state intact',JSON.stringify({hair:reopened.glb.hair,colors:reopened.glb.clothing.colors,gaze:reopened.glb.face.gaze}))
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
