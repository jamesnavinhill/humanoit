// Local GLB character engine entry for Humanoit. loadGlb() reads the local
// GLB character library and returns the engine object consumed by
// getEngine('glb') / createStage().
import {glbStatus,glbManifest,resetGlbAssets} from './assets.js'
import {setGlbLibrary,glbIds,glbName,glbCharacter} from './library.js'
import {defaultGlbState,normalizeGlbState} from './state.js'
import {glbFrame} from './solver.js'

function namesFor(ids){return Object.fromEntries(ids.map(id=>[id,glbName(id)||id]))}

export async function loadGlb({onProgress}={}){
  onProgress?.(0.2)
  const [status,manifest]=await Promise.all([glbStatus(),glbManifest()])
  setGlbLibrary(status,manifest)
  onProgress?.(1)
  const root={
    engine:'glb',
    status,
    manifest,
    characters:glbIds(),
    names:namesFor(glbIds()),
    presets:glbIds(),
    controls:[],
    defaults:{},
    poses:{},
    jointNames:[],
    parents:[],
    character:null,
    defaultState:defaultGlbState,
    normalizeState:normalizeGlbState,
    characterConfig:glbCharacter,
    evaluate(state){return glbFrame(root,state,null)},
    async refresh(){
      resetGlbAssets()
      const [nextStatus,nextManifest]=await Promise.all([glbStatus(),glbManifest()])
      setGlbLibrary(nextStatus,nextManifest)
      root.status=nextStatus;root.manifest=nextManifest
      root.characters=glbIds();root.names=namesFor(root.characters);root.presets=glbIds()
      return root
    },
  }
  return root
}
