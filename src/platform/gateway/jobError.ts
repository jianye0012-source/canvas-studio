/** A failure reported by the server for a task. */
export class JobError extends Error {
  constructor(message: string, readonly machine: string = 'local') {
    super(message)
  }
}

export const machineOf = (_promptId: string) => 'local'
