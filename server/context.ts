import type { ServerConfig, Paths } from './config'
import type { Db } from './db'
import type { Hub } from './hub'
import type { SecretBox } from './secrets'

/** What every route module gets: config, paths, the database, the page socket hub and the secret box. */
export interface Ctx {
  cfg: ServerConfig
  paths: Paths
  db: Db
  hub: Hub
  secrets: SecretBox
  /** the address pages and MCP clients reach this server on, e.g. http://127.0.0.1:8189 */
  origin: () => string
}
