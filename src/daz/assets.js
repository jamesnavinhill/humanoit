// DAZ character bridge reader. Routes are served by the local backend
// (services/daz-service.mjs) from the bridge library under PrivateAssets.
export const dazBase=(import.meta.env?.BASE_URL||'./')+'api/humanoit/daz/'
export const dazBridgeError='The DAZ character bridge is not reachable. Start the editor backend and refresh the bridge.'

export function dazFileUrl(id,rel){
  return dazBase+'file/'+encodeURIComponent(id)+'/'+String(rel).split('/').map(encodeURIComponent).join('/')
}

let statusPromise=null,manifestPromise=null
export function resetDazAssets(){statusPromise=null;manifestPromise=null}

export async function dazStatus(){
  if(!statusPromise)statusPromise=fetch(dazBase+'status',{cache:'no-store'})
    .then(async response=>{
      if(!response.ok)throw Error(dazBridgeError)
      const data=await response.json()
      if(!Array.isArray(data.characters))return {available:0,characters:[]}
      return data
    }).catch(error=>{statusPromise=null;throw error?.message==='Failed to fetch'?Error(dazBridgeError):error})
  return statusPromise
}

export async function dazManifest(){
  if(!manifestPromise)manifestPromise=dazStatus().then(()=>fetch(dazBase+'manifest',{cache:'no-store'}))
    .then(async response=>{if(!response.ok)throw Error(dazBridgeError);return response.json()})
    .catch(error=>{manifestPromise=null;throw error})
  return manifestPromise
}

export async function dazCharacterBytes(id,{signal}={}){
  if(typeof id!=='string'||!id)throw Error('No DAZ bridge character is selected.')
  const response=await fetch(dazFileUrl(id,'character.glb'),{signal,cache:'no-store'})
  if(!response.ok)throw Error('DAZ bridge character file is unavailable: '+id)
  return response.arrayBuffer()
}
