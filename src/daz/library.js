// Registry of characters present in the local DAZ character bridge. The
// engine loads the bridge manifest once and studio presets read this list.
const state={status:null,manifest:null,ids:[],byId:new Map()}
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)

export function setDazLibrary(status,manifest){
  state.status=status||{available:0,characters:[]}
  state.manifest=manifest||{characters:[]}
  const records=Array.isArray(state.manifest.characters)?state.manifest.characters:[]
  state.byId=new Map(records.filter(record=>record&&validId(record.id)).map(record=>[record.id,record]))
  state.ids=[...state.byId.keys()]
}
export function clearDazLibrary(){
  state.status=null;state.manifest=null;state.ids=[];state.byId=new Map()
}
export function dazIds(){return state.ids.slice()}
export function dazCharacter(id){return state.byId.get(id)||null}
export function dazName(id){return state.byId.get(id)?.name||null}
export function dazStatusInfo(){return state.status}
