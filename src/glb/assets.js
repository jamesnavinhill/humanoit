// Local GLB character library reader. Routes are served by the local backend
// (services/glb-service.mjs) from PrivateAssets/Bridge/Glb.
export const glbBase=(import.meta.env?.BASE_URL||'./')+'api/humanoit/glb/'
export const glbLibraryError='The Local GLB character library is not reachable. Start the editor backend and refresh the library.'

export function glbFileUrl(id,rel){
  return glbBase+'file/'+encodeURIComponent(id)+'/'+String(rel).split('/').map(encodeURIComponent).join('/')
}

let statusPromise=null,manifestPromise=null
export function resetGlbAssets(){statusPromise=null;manifestPromise=null}

export async function glbStatus(){
  if(!statusPromise)statusPromise=fetch(glbBase+'status',{cache:'no-store'})
    .then(async response=>{
      if(!response.ok)throw Error(glbLibraryError)
      const data=await response.json()
      if(!Array.isArray(data.characters))return {available:0,characters:[]}
      return data
    }).catch(error=>{statusPromise=null;throw error?.message==='Failed to fetch'?Error(glbLibraryError):error})
  return statusPromise
}

export async function glbManifest(){
  if(!manifestPromise)manifestPromise=glbStatus().then(()=>fetch(glbBase+'manifest',{cache:'no-store'}))
    .then(async response=>{if(!response.ok)throw Error(glbLibraryError);return response.json()})
    .catch(error=>{manifestPromise=null;throw error})
  return manifestPromise
}

export async function glbCharacterBytes(id,{signal}={}){
  if(typeof id!=='string'||!id)throw Error('No Local GLB character is selected.')
  const response=await fetch(glbFileUrl(id,'character.glb'),{signal,cache:'no-store'})
  if(!response.ok)throw Error('Local GLB character file is unavailable: '+id)
  return response.arrayBuffer()
}
