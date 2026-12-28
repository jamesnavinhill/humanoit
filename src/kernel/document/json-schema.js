// JSON Schema emission for docs, stores and external validators.
import {z} from 'zod'
import {CharacterDocumentSchema, DOCUMENT_SCHEMA_URL, SCHEMA_ID} from './schema.js'

const targets = new Set(['draft-2020-12', 'draft-7'])

export function characterJsonSchema({target = 'draft-7', io = 'input'} = {}) {
  if (!targets.has(target)) throw new Error('Unsupported JSON Schema target: ' + target)
  const schema = z.toJSONSchema(CharacterDocumentSchema, {target, io})
  return {$id: DOCUMENT_SCHEMA_URL, title: SCHEMA_ID, description: 'CharacterDocument v1 - neutral, versioned character description.', ...schema}
}

export function schemaJsonText(options) {
  return JSON.stringify(characterJsonSchema(options), null, 2) + '\n'
}
