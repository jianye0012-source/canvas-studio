/**
 * What an MCP server started by this app inherits from its own environment. A child process needs the
 * basics (PATH, home, Windows system dirs) and nothing else: the app's own provider keys and other
 * credentials are not part of an MCP server's contract.
 */
const KEEP = /^(PATH|HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|TEMP|TMP|TMPDIR|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES|PROGRAMFILES\(X86\)|SHELL|LANG|LANGUAGE|LC_[A-Z]+|TZ|USER|USERNAME|LOGNAME|PWD|TERM|XDG_[A-Z_]+)$/i

/** The environment for one stdio MCP server: the basics from this process, plus what the user typed for it. */
export function mcpEnv(base: Record<string, string | undefined>, extra?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(base)) if (value !== undefined && KEEP.test(key)) out[key] = value
  // the server's own settings come last, so a user can override even a kept name
  return { ...out, ...(extra ?? {}) }
}
