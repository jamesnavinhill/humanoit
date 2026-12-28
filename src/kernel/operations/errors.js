export const OperationErrorCodes = Object.freeze({
  NOT_FOUND: 'operation_not_found',
  INVALID_INPUT: 'invalid_input',
  INVALID_OUTPUT: 'invalid_output',
  NOT_IMPLEMENTED: 'not_implemented',
  ADAPTER_MISSING: 'adapter_missing',
  CONFLICT: 'conflict',
  FORBIDDEN: 'forbidden',
  INTERNAL: 'internal',
})

export class OperationError extends Error {
  constructor(code, message, details) {
    super(message)
    this.name = 'OperationError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export function operationIssues(error) {
  return (error?.issues ?? []).map(issue => ({path: issue.path.join('.'), message: issue.message}))
}
