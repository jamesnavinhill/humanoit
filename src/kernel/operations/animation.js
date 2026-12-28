// Animation operations (U5/M6): cross-family retarget through the VRM
// humanoid hub. Pure data remapping; the renderer adapter applies the
// retargeted tracks to the target skeleton.
import {z} from 'zod'
import {defineOperation} from './registry.js'
import {OperationError, OperationErrorCodes} from './errors.js'
import {retargetClip, retargetCoverage} from '../standards/retarget.js'

const HumanoidMap = z.record(z.string().max(60), z.string().max(120))
const TrackSchema = z.strictObject({
  node: z.string().max(120),
  path: z.enum(['position', 'rotation', 'scale', 'weights']),
  times: z.array(z.number().finite()).max(4096),
  values: z.array(z.number().finite()).max(65536),
  humanoidBone: z.string().max(60).optional(),
})
const ClipSchema = z.strictObject({
  name: z.string().max(120),
  duration: z.number().finite().nonnegative(),
  fps: z.number().finite().positive().optional(),
  loop: z.boolean().optional(),
  inPlace: z.boolean().optional(),
  tracks: z.array(TrackSchema).max(4096),
})

export function createAnimationOperations() {
  return [
    defineOperation({
      id: 'anim.retarget',
      title: 'Retarget a clip across skeleton families',
      description: 'Remap animation tracks from a source skeleton to a target skeleton by VRM humanoid bone name. Unmapped tracks are dropped with a loss report.',
      capability: 'animation',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({
        clip: ClipSchema,
        sourceHumanoid: HumanoidMap,
        targetHumanoid: HumanoidMap,
      }),
      output: z.strictObject({
        clip: ClipSchema,
        stats: z.strictObject({
          sourceTracks: z.number().int().nonnegative(),
          retargeted: z.number().int().nonnegative(),
          dropped: z.number().int().nonnegative(),
          bonesMapped: z.number().int().nonnegative(),
          bonesTotal: z.number().int().nonnegative(),
        }),
        dropped: z.array(z.strictObject({node: z.string(), path: z.string(), reason: z.string()})),
        loss: z.array(z.string()),
        coverage: z.strictObject({
          shared: z.array(z.string()),
          sourceOnly: z.array(z.string()),
          targetOnly: z.array(z.string()),
          coverage: z.number().finite(),
        }),
      }),
      handler(args) {
        if (!Object.keys(args.sourceHumanoid).length || !Object.keys(args.targetHumanoid).length) {
          throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Both humanoid maps are required', [{path: 'humanoid', message: 'sourceHumanoid and targetHumanoid must be non-empty'}])
        }
        const {clip, stats, dropped, loss} = retargetClip(args.clip, {sourceHumanoid: args.sourceHumanoid, targetHumanoid: args.targetHumanoid})
        return {clip, stats, dropped, loss, coverage: retargetCoverage(args.sourceHumanoid, args.targetHumanoid)}
      },
    }),
  ]
}
