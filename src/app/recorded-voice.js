import {ENGINE_GENESIS, ENGINE_GLB} from '../legacy/engine-ids.js'
// Recorded voice/audio handling shared by the Local GLB and Genesis engines.
// Audio is stored as a content-addressed project attachment using the same
// voice_<sha256> metadata contract as the native voice workflow, so project
// ZIP/save/reopen carry the recording with the character.
import {button,div,h,info,section,slider,span,titleRow,toggle} from './ui.js'
import {getAsset,saveAsset} from './storage.js'

const voiceEntry=ctx=>Object.entries(ctx.s.attachments||{}).find(([key])=>key.startsWith('voice_'))||null
const mimeFromName=name=>{
  const ext=String(name||'').toLowerCase().split('.').pop()
  return ext==='mp3'?'audio/mpeg':ext==='ogg'||ext==='oga'?'audio/ogg':ext==='m4a'||ext==='aac'?'audio/mp4':ext==='flac'?'audio/flac':'audio/wav'
}

export async function decodeVoiceFile(file){
  if(!file||!file.size)throw Error('Choose an audio recording first.')
  if(file.size>64*1024*1024)throw Error('Audio recordings must be 64 MB or smaller.')
  const bytes=new Uint8Array(await file.arrayBuffer())
  const Ctx=window.AudioContext||window.webkitAudioContext
  if(!Ctx)throw Error('Audio decoding is unavailable in this browser.')
  const ac=new Ctx()
  let buffer
  try{buffer=await ac.decodeAudioData(bytes.buffer.slice(0))}catch{throw Error('Could not decode that audio file. Use WAV, MP3, OGG or M4A.')}finally{try{await ac.close()}catch{}}
  if(!buffer.length||!(buffer.duration>=0.02))throw Error('The recording is too short.')
  if(buffer.duration>600)throw Error('Audio recordings must be 10 minutes or shorter.')
  const data=buffer.getChannelData(0)
  const peaks=new Array(96).fill(0)
  let top=0
  for(let i=0;i<data.length;i++){
    const j=Math.floor(i*peaks.length/data.length),v=Math.abs(data[i])
    if(v>peaks[j])peaks[j]=v
    if(v>top)top=v
  }
  if(!(top>1e-5))throw Error('The recording is silent. Choose a file with speech or sound.')
  const mime=/^audio\/[a-z0-9.+_-]{1,64}$/i.test(file.type||'')?file.type:mimeFromName(file.name)
  return {bytes,duration:buffer.duration,mime,peaks:peaks.map(v=>Math.round(100*Math.sqrt(v/top)))}
}

export async function ensureVoiceLoaded(ctx,statePath){
  const entry=voiceEntry(ctx)
  const figure=ctx.stage?.figure
  if(!entry||!figure?.setVoiceAudio)return
  const [key,item]=entry
  if(ctx.voiceLoadedId===item.id&&figure.voiceLoaded)return
  if(ctx.voiceLoadingId===item.id)return
  ctx.voiceLoadingId=item.id
  try{
    const bytes=await getAsset(item.id)
    if(ctx.voiceLoadedId===item.id&&figure.voiceLoaded)return
    if(ctx.voiceUrl){try{URL.revokeObjectURL(ctx.voiceUrl)}catch{}}
    const url=URL.createObjectURL(new Blob([bytes],{type:item.mime||'audio/wav'}))
    ctx.voiceUrl=url;ctx.voiceLoadedId=item.id
    figure.setVoiceAudio(url,item)
    ctx.refresh?.()
  }catch(error){
    ctx.notify?.(error?.message||'Voice audio could not be loaded.',true)
  }finally{
    if(ctx.voiceLoadingId===item.id)ctx.voiceLoadingId=null
  }
}

async function importVoice(ctx,statePath,file){
  try{
    const data=await decodeVoiceFile(file)
    const saved=await saveAsset(data.bytes,file.name)
    const item={id:saved.id,name:saved.name.slice(0,144),duration:Number(data.duration.toFixed(3)),mime:data.mime,peaks:data.peaks}
    const key='voice_'+saved.id
    ctx.edit(s=>{
      for(const old of Object.keys(s.attachments||{}))if(old.startsWith('voice_')&&old!==key)delete s.attachments[old]
      s.attachments[key]=item
      const voice=(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).voice
      voice.on=true;voice.offset=0
      if(!Number.isFinite(voice.volume))voice.volume=1
    },'commit',{panel:true})
    ctx.panel?.(true)
    await ensureVoiceLoaded(ctx,statePath)
    ctx.notify?.('Voice recording attached.')
  }catch(error){ctx.notify?.(error?.message||'Voice import failed.',true)}
}

function voiceBars(peaks){
  const wrap=div('voice-wave')
  wrap.style.cssText='display:flex;align-items:flex-end;gap:2px;height:42px;padding:6px 0'
  for(const p of peaks){
    const bar=span('voice-bar')
    bar.style.cssText='flex:1;min-width:2px;border-radius:1px;background:var(--accent,#d98a6a);height:'+Math.max(2,Math.round(Number(p)||0)*0.36)+'px'
    wrap.append(bar)
  }
  return wrap
}

function speechPreview(ctx,ui){
  const draft=ui.voice??={text:'Hello, welcome to Humanoit.',rate:1,pitch:1}
  ui.voice=draft
  const area=h('textarea','voice-line')
  area.rows=3;area.value=draft.text;area.setAttribute('aria-label','Voice line')
  area.oninput=()=>{draft.text=area.value}
  const speak=()=>{
    try{
      if(typeof window==='undefined'||!window.speechSynthesis){ctx.notify?.('Speech synthesis is unavailable in this browser.');return}
      window.speechSynthesis.cancel()
      const u=new SpeechSynthesisUtterance(String(draft.text||'').trim()||'Hello, welcome to Humanoit.')
      u.rate=Math.min(2,Math.max(0.5,Number(draft.rate)||1))
      u.pitch=Math.min(2,Math.max(0,Number(draft.pitch)||1))
      window.speechSynthesis.speak(u)
    }catch(error){ctx.notify?.(error.message||'Voice preview failed',true)}
  }
  return section(ctx,'Speech preview',[
    h('label','line',span('line-label','Line'),area),
    slider(ctx,{id:'voice-tts-rate',label:'Rate',unit:'x',step:0.05,min:0.5,max:2},()=>draft.rate,(value)=>draft.rate=Number(value)||1,{places:2}),
    slider(ctx,{id:'voice-tts-pitch',label:'Pitch',unit:'x',step:0.05,min:0,max:2},()=>draft.pitch,(value)=>draft.pitch=Number(value)||1,{places:2}),
    div('line-actions',
      button('Speak with clip',()=>{
        ctx.edit(s=>{const m=(statePathRef===ENGINE_GLB?s.glb:s.genesis).motion;if(!m.clip)m.clip=statePathRef===ENGINE_GLB?'':m.clip;m.playing=true},'commit',{panel:true})
        speak()
      },'Play','secondary fill'),
      button('Stop voice',()=>{
        try{window.speechSynthesis?.cancel()}catch{}
        ctx.edit(s=>{s[statePathRef].motion.playing=false},'commit',{panel:true})
      },'Square','secondary fill')),
    info('Browser speech synthesis can preview a line alongside the character clip.'),
  ],true)
}
let statePathRef=ENGINE_GLB

export function voiceLibraryPanel(ctx,statePath){
  statePathRef=statePath
  const container=div('param-body')
  const entry=voiceEntry(ctx)
  if(entry)ensureVoiceLoaded(ctx,statePath)
  const item=entry?.[1]||null
  const key=entry?.[0]||null
  const g=()=>statePath===ENGINE_GLB?ctx.s.glb:statePath===ENGINE_GENESIS?ctx.s.genesis:ctx.s.daz
  const reset=()=>ctx.edit(s=>{const v=(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).voice;v.volume=1;v.offset=0;v.loop=false;v.on=true},'commit',{panel:true})
  container.append(div('pad stack',titleRow('Voice',button('Reset voice',reset,'RotateCcw','link'))))
  const input=h('input');input.type='file';input.accept='audio/*,.wav,.mp3,.ogg,.m4a,.aac,.flac';input.setAttribute('aria-label','Import voice audio')
  input.onchange=()=>{const file=input.files?.[0];if(file)importVoice(ctx,statePath,file);input.value=''}
  container.append(section(ctx,'Recorded audio',[
    h('label','line',span('line-label','Import audio'),input),
    ...(item?[
      h('div','line',span('line-label','Recording'),span('hint',item.name+' · '+Number(item.duration).toFixed(2)+' s · '+(item.mime||'audio'))),
      voiceBars(item.peaks||[]),
      h('div','line',span('line-label','Playback'),toggle('Play audio with clip',g().voice.on!==false,on=>ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).voice.on=on},'commit',{panel:true}))),
      slider(ctx,{id:'voice-volume',label:'Volume',unit:'',step:0.01,min:0,max:1},()=>g().voice.volume,(value,phase)=>ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).voice.volume=Number(value)||0},phase),{places:2}),
      slider(ctx,{id:'voice-offset',label:'Offset',unit:'s',step:0.05,min:0,max:Math.max(0.05,Number(item.duration)||0.05)},()=>g().voice.offset,(value,phase)=>ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).voice.offset=Number(value)||0},phase),{places:2}),
      h('div','line',span('line-label','Loop audio'),toggle('Loop recorded audio',g().voice.loop===true,on=>ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).voice.loop=on},'commit',{panel:true}))),
      div('line-actions',
        button('Play with clip',()=>ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).motion.playing=true},'commit',{panel:true}),'Play','secondary fill'),
        button('Restart voice',()=>ctx.edit(s=>{const root=statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz;root.voice.offset=0;root.voice.on=true;root.motion.playing=true},'commit',{panel:true}),'RotateCcw','secondary fill'),
        button('Pause',()=>ctx.edit(s=>{(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).motion.playing=false},'commit',{panel:true}),'Pause','secondary fill'),
        button('Remove voice',()=>{
          if(entry){const current=Object.entries(ctx.s.attachments||{}).find(([k])=>'voice_'+ctx.s.attachments[k]?.id===key)}
          const figure=ctx.stage?.figure
          try{ctx.stage.figure?.setVoiceAudio?.(null,null)}catch{}
          if(ctx.voiceUrl){try{URL.revokeObjectURL(ctx.voiceUrl)}catch{};ctx.voiceUrl=null;ctx.voiceLoadedId=null}
          ctx.edit(s=>{delete s.attachments[key];(statePath===ENGINE_GLB?s.glb:statePath===ENGINE_GENESIS?s.genesis:s.daz).voice.on=false},'commit',{panel:true})
        },'Trash2','link')),
    ]:[info('No recording attached. Import WAV, MP3, OGG or M4A audio to play it with the character clip. The recording is saved in the project and carried in project ZIP exports.')]),
  ],true))
  const ui=statePath===ENGINE_GLB?(ctx.glbUi??={}):statePath===ENGINE_GENESIS?(ctx.genesisUi??={}):(ctx.dazUi??={})
  container.append(speechPreview(ctx,ui))
  return container
}
