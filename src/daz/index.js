// DAZ Studio engine entry for Humanoit. loadDaz() reads the local DAZ
// character bridge library and returns the engine object consumed by
// getEngine('daz') / createStage().
import {dazStatus,dazManifest,resetDazAssets} from './assets.js'
import {setDazLibrary,dazIds,dazName} from './library.js'
import {defaultDazState,normalizeDazState} from './state.js'
import {dazFrame} from './solver.js'

function namesFor(ids){return Object.fromEntries(ids.map(id=>[id,dazName(id)||id]))}

export async function loadDaz({onProgress}={}){
  onProgress?.(0.2)
  const [status,manifest]=await Promise.all([dazStatus(),dazManifest()])
  setDazLibrary(status,manifest)
  onProgress?.(1)
  const root={
    engine:'daz',
    status,
    manifest,
    characters:dazIds(),
    names:namesFor(dazIds()),
    presets:dazIds(),
    controls:[],
    defaults:{},
    poses:{},
    jointNames:[],
    parents:[],
    character:null,
    defaultState:defaultDazState,
    normalizeState:normalizeDazState,
    evaluate(state){return dazFrame(root,state,null)},
    async refresh(){
      resetDazAssets()
      const [nextStatus,nextManifest]=await Promise.all([dazStatus(),dazManifest()])
      setDazLibrary(nextStatus,nextManifest)
      root.status=nextStatus;root.manifest=nextManifest
      root.characters=dazIds();root.names=namesFor(root.characters);root.presets=dazIds()
      return root
    },
  }
  return root
}
