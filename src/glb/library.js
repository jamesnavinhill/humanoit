// Registry of characters present in the Local GLB character library. The
// engine loads the library manifest once and studio presets read this list.
const state={status:null,manifest:null,ids:[],byId:new Map()}
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)

export function setGlbLibrary(status,manifest){
  state.status=status||{available:0,characters:[]}
  state.manifest=manifest||{characters:[]}
  const records=Array.isArray(state.manifest.characters)?state.manifest.characters:[]
  state.byId=new Map(records.filter(record=>record&&validId(record.id)).map(record=>[record.id,record]))
  state.ids=[...state.byId.keys()]
}
export function clearGlbLibrary(){
  state.status=null;state.manifest=null;state.ids=[];state.byId=new Map()
}
export function glbIds(){return state.ids.slice()}
export function glbCharacter(id){return state.byId.get(id)||null}
export function glbName(id){return state.byId.get(id)?.name||null}
export function glbStatusInfo(){return state.status}
