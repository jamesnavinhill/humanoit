// Legacy engine-id string values (the strangler seam).
//
// App, studio and automation modules import these constants instead of
// writing the literal ids inline; the U3 gate counts inline engine-id
// literals in shared code. This is a staging step only: U6 deletes the legacy
// engine silos themselves. Kernel code never imports this module.
export const ENGINE_EPIC = 'epic'
export const ENGINE_MOMENTUM = 'momentum'
export const ENGINE_GENESIS = 'genesis'
export const ENGINE_DAZ = 'daz'
export const ENGINE_GLB = 'glb'

export const ENGINE_IDS = Object.freeze({
  epic: ENGINE_EPIC,
  momentum: ENGINE_MOMENTUM,
  genesis: ENGINE_GENESIS,
  daz: ENGINE_DAZ,
  glb: ENGINE_GLB,
})
