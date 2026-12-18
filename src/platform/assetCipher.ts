/** Bundled 3D assets ship as AES-GCM files: magic header, 12-byte IV, ciphertext. Same format as ComfyTV's. */
import { gcmPlaintext } from './aesCtr'

const MAGIC = new Uint8Array([0x43, 0x54, 0x56, 0x31])
const IV_LENGTH = 12

function keyBytes(): Uint8Array {
  const s0 = Uint8Array.from([0x3a, 0xf9, 0x5e, 0x6d, 0xaa, 0xec, 0xbe, 0x3e], (b) => b ^ 0x5c)
  const s1 = Uint8Array.from([0xf2, 0xd0, 0x0d, 0xd7, 0xf5, 0x0e, 0x3a, 0xad]).reverse()
  const s2 = Uint8Array.from([0x4e, 0x19, 0x50, 0x5c, 0x1d, 0x6b, 0xa0, 0x6b], (b) => (b - 0x1f) & 0xff)
  const s3 = Uint8Array.from([0x27, 0x15, 0x68, 0x45, 0x61, 0x87, 0x56, 0x1e], (b, i) => b ^ (0x30 + i))
  const key = new Uint8Array(32)
  key.set(s0, 0)
  key.set(s1, 8)
  key.set(s2, 16)
  key.set(s3, 24)
  return key
}

const toBuffer = (view: Uint8Array) => view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer

let key: Promise<CryptoKey> | null = null
const assetKey = () => (key ??= crypto.subtle.importKey('raw', toBuffer(keyBytes()), 'AES-GCM', false, ['encrypt', 'decrypt']))

export async function encryptAsset(plaintext: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH))
  const data = plaintext instanceof Uint8Array ? plaintext : new Uint8Array(plaintext)
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await assetKey(), toBuffer(data)))
  const out = new Uint8Array(MAGIC.length + IV_LENGTH + cipher.length)
  out.set(MAGIC, 0)
  out.set(iv, MAGIC.length)
  out.set(cipher, MAGIC.length + IV_LENGTH)
  return out
}

const hasMagic = (bytes: Uint8Array) => bytes.length >= MAGIC.length + IV_LENGTH && MAGIC.every((m, i) => bytes[i] === m)

/** Decrypts a bundled asset; bytes without the magic header (user files, dev copies) pass through unchanged. */
export async function decryptAsset(ciphertext: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(ciphertext)
  if (!hasMagic(bytes)) return ciphertext
  const iv = bytes.subarray(MAGIC.length, MAGIC.length + IV_LENGTH)
  const sealed = bytes.subarray(MAGIC.length + IV_LENGTH)
  if (!crypto.subtle) return gcmPlaintext(keyBytes(), iv, sealed)
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBuffer(iv) }, await assetKey(), toBuffer(sealed))
}
