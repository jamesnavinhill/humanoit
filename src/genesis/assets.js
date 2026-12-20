// Genesis 9 local pack reader. Every asset is fetched from the verified
// local pack route (services/genesis-service.mjs) under /api/humanoit/genesis.
export const genesisBase=(import.meta.env?.BASE_URL||'./')+'api/humanoit/genesis/'
export const genesisPackError='Genesis 9 pack is not installed. Build it with body-lab/scripts/package_genesis_pack.py and run node scripts/packages.mjs import-genesis <pack-dir>.'

export function genesisFileUrl(rel){
  return genesisBase+'file/'+String(rel).split('/').map(encodeURIComponent).join('/')
}

let statusPromise=null
let manifestPromise=null
const caches=new Map()

export function resetGenesisAssets(){
  statusPromise=null;manifestPromise=null;caches.clear()
}

export async function genesisStatus(){
  if(!statusPromise)statusPromise=fetch(genesisBase+'status',{cache:'no-store'})
    .then(async response=>{
      if(!response.ok)throw Error(genesisPackError)
      const data=await response.json()
      if(!data.installed)throw Error(genesisPackError)
      return data
    }).catch(error=>{statusPromise=null;throw error?.message==='Failed to fetch'?Error(genesisPackError):error})
  return statusPromise
}

export async function genesisManifest(){
  if(!manifestPromise)manifestPromise=genesisStatus().then(()=>fetch(genesisBase+'manifest',{cache:'no-store'}))
    .then(async response=>{if(!response.ok)throw Error(genesisPackError);return response.json()})
    .catch(error=>{manifestPromise=null;throw error})
  return manifestPromise
}

async function readGenesisBytes(rel,{signal}={}){
  const key=rel
  if(!signal&&caches.has(key))return caches.get(key)
  const response=await fetch(genesisFileUrl(rel),{signal,cache:'no-store'})
  if(!response.ok)throw Error('Genesis 9 pack file unavailable: '+rel)
  const buffer=await response.arrayBuffer()
  if(!signal)caches.set(key,buffer)
  return buffer
}

export async function genesisJSON(rel,options){
  const cached=caches.get(rel)
  if(cached)return cached
  const bytes=await readGenesisBytes(rel,options)
  const value=JSON.parse(new TextDecoder().decode(bytes))
  if(!options?.signal)caches.set(rel,value)
  return value
}

export async function genesisBytes(rel,options){
  return readGenesisBytes(rel,options)
}

export async function genesisText(rel,options){
  return new TextDecoder().decode(await readGenesisBytes(rel,options))
}