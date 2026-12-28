// Cross-family animation retarget through the VRM humanoid hub (U5/M6):
// animation tracks are remapped from one skeleton to another by VRM humanoid
// bone name. Tracks whose bone has no counterpart in the target are dropped
// with a loss note; the target skeleton's rest pose is preserved (tracks
// carry local transforms, so only the node reference changes).
export function retargetClip(clip, {sourceHumanoid = {}, targetHumanoid = {}} = {}) {
  const reverse = new Map()
  for (const [bone, node] of Object.entries(sourceHumanoid)) {
    if (!reverse.has(node)) reverse.set(node, bone)
  }
  const tracks = []
  const dropped = []
  const loss = []
  for (const track of clip?.tracks ?? []) {
    const bone = reverse.get(track.node)
    if (!bone) {
      dropped.push({node: track.node, path: track.path, reason: 'source node has no humanoid mapping'})
      continue
    }
    const targetNode = targetHumanoid[bone]
    if (!targetNode) {
      dropped.push({node: track.node, path: track.path, reason: 'humanoid bone ' + bone + ' is not present on the target skeleton'})
      continue
    }
    tracks.push({...track, node: targetNode, humanoidBone: bone})
  }
  if (dropped.length) loss.push(dropped.length + ' of ' + (clip?.tracks?.length ?? 0) + ' tracks dropped: ' + dropped.slice(0, 3).map(item => item.node).join(', ') + (dropped.length > 3 ? ', ...' : ''))
  return {
    clip: {...(clip ?? {}), tracks},
    stats: {
      sourceTracks: clip?.tracks?.length ?? 0,
      retargeted: tracks.length,
      dropped: dropped.length,
      bonesMapped: new Set(tracks.map(track => track.humanoidBone)).size,
      bonesTotal: Object.keys(targetHumanoid).length,
    },
    dropped,
    loss,
  }
}

export function retargetCoverage(sourceHumanoid = {}, targetHumanoid = {}) {
  const shared = Object.keys(sourceHumanoid).filter(bone => targetHumanoid[bone])
  const sourceOnly = Object.keys(sourceHumanoid).filter(bone => !targetHumanoid[bone])
  const targetOnly = Object.keys(targetHumanoid).filter(bone => !sourceHumanoid[bone])
  return {
    shared, sourceOnly, targetOnly,
    coverage: shared.length / Math.max(1, Object.keys(targetHumanoid).length),
  }
}
