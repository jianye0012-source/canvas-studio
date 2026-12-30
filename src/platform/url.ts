/** Whether two URLs share protocol, host and port. A prefix test is not enough: `http://host@evil.example` starts with `http://host`. */
export function sameOrigin(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin
  } catch {
    return false
  }
}

/** Whether a link or a navigation stays inside the app's own origin. */
export const inApp = (target: string, origin: string) => sameOrigin(target, origin)
