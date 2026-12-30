import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Encrypts API keys before they reach the database. */
export interface SecretBox {
  kind: string
  encrypt(plain: string): string
  decrypt(sealed: string): string
}

const PREFIX = 'v1:'

/** AES-256-GCM with a random key kept beside the data: used when no OS keychain is available (standalone server). */
export function fileSecretBox(dataDir: string): SecretBox {
  const file = join(dataDir, '.secret-key')
  let key: Buffer
  if (existsSync(file)) {
    key = Buffer.from(readFileSync(file, 'utf8').trim(), 'base64')
    if (key.length !== 32) throw new Error(`密钥文件损坏（${file}）：请备份后删除，重新填写渠道密钥`)
  } else {
    key = randomBytes(32)
    writeFileSync(file, key.toString('base64'), { mode: 0o600 })
  }
  return {
    kind: 'file',
    encrypt(plain) {
      if (!plain) return ''
      const iv = randomBytes(12)
      const c = createCipheriv('aes-256-gcm', key, iv)
      const body = Buffer.concat([c.update(plain, 'utf8'), c.final()])
      return PREFIX + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64')
    },
    decrypt(sealed) {
      if (!sealed) return ''
      if (!sealed.startsWith(PREFIX)) return ''
      try {
        const raw = Buffer.from(sealed.slice(PREFIX.length), 'base64')
        if (raw.length < 29) return ''
        const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12))
        d.setAuthTag(raw.subarray(12, 28))
        return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')
      } catch {
        // a truncated or re-encrypted key reads as empty: the channel asks for the key again instead of failing every request
        return ''
      }
    },
  }
}

/** Wraps Electron's safeStorage (DPAPI on Windows, libsecret / kwallet on Linux); falls back to the file box when it is unavailable. */
export function keychainSecretBox(safe: { isEncryptionAvailable(): boolean; encryptString(s: string): Buffer; decryptString(b: Buffer): string; getSelectedStorageBackend?: () => string }, fallback: SecretBox): SecretBox {
  const backend = safe.getSelectedStorageBackend?.() ?? ''
  if (!safe.isEncryptionAvailable() || backend === 'basic_text') return fallback
  return {
    kind: 'keychain',
    encrypt(plain) {
      return plain ? 'k1:' + safe.encryptString(plain).toString('base64') : ''
    },
    decrypt(sealed) {
      if (!sealed) return ''
      if (sealed.startsWith('k1:')) {
        try { return safe.decryptString(Buffer.from(sealed.slice(3), 'base64')) } catch { return '' }
      }
      return fallback.decrypt(sealed)
    },
  }
}
