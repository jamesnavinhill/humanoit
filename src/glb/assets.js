// Local GLB character library reader. Routes are served by the Vite dev backend
// (services/glb-service.mjs) locally and through the paired production Companion
// in the static web build from PrivateAssets/Bridge/Glb.
import {web} from '../platform/host.js'
import {localFetch} from '../platform/companion.js'

export const glbBase=(import.meta.env?.BASE_URL||'./')+'api/humanoit/glb/'
export const glbLibraryError='The Local GLB character library is not reachable. Start the editor backend (or connect Humanoit Companion in the web app) and refresh the library.'

export function glbFileUrl(id,rel){
  return glbBase+'file/'+encodeURIComponent(id)+'/'+String(rel).split('/').map(encodeURIComponent).join('/')
}

function glbFetch(path,options={}){
  if(web)return localFetch('glb','/api/humanoit/glb/'+path,options,{interactive:false})
  return fetch(glbBase+path,options)
}

let statusPromise=null,manifestPromise=null
export function resetGlbAssets(){statusPromise=null;manifestPromise=null}

export async function glbStatus(){
  if(!statusPromise)statusPromise=glbFetch('status',{cache:'no-store'})
    .then(async response=>{
      if(!response.ok)throw Error(glbLibraryError)
      const data=await response.json()
      if(!Array.isArray(data.characters))return {available:0,characters:[]}
      return data
    }).catch(error=>{statusPromise=null;throw error?.message==='Failed to fetch'?Error(glbLibraryError):error})
  return statusPromise
}

export async function glbManifest(){
  if(!manifestPromise)manifestPromise=glbStatus().then(()=>glbFetch('manifest',{cache:'no-store'}))
    .then(async response=>{if(!response.ok)throw Error(glbLibraryError);return response.json()})
    .catch(error=>{manifestPromise=null;throw error})
  return manifestPromise
}

const thumbUrls=new Map()
export async function glbThumbnailUrl(id){
  if(!web||typeof id!=='string'||!id)return null
  if(thumbUrls.has(id))return thumbUrls.get(id)
  try{
    const response=await glbFetch('file/'+encodeURIComponent(id)+'/thumb.png',{cache:'no-store'})
    if(!response.ok)return null
    const url=URL.createObjectURL(await response.blob())
    thumbUrls.set(id,url)
    return url
  }catch{return null}
}

export async function glbCharacterBytes(id,{signal}={}){
  if(typeof id!=='string'||!id)throw Error('No Local GLB character is selected.')
  const response=await glbFetch('file/'+encodeURIComponent(id)+'/character.glb',{signal,cache:'no-store'})
  if(!response.ok)throw Error('Local GLB character file is unavailable: '+id)
  return response.arrayBuffer()
}
