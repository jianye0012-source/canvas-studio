import { describe, expect, it } from 'vitest'

import { decryptAsset, encryptAsset } from './assetCipher'

const buffer = (view: Uint8Array) => view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer
const text = (data: ArrayBuffer) => new TextDecoder().decode(data)

describe('asset cipher', () => {
  it('round-trips bytes behind the CTV1 header and a fresh IV', async () => {
    const plain = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 0, 1, 2, 254, 255])
    const a = await encryptAsset(plain)
    const b = await encryptAsset(plain.buffer)
    expect([...a.subarray(0, 4)]).toEqual([0x43, 0x54, 0x56, 0x31])
    expect(a.length).toBe(4 + 12 + plain.length + 16)
    expect([...a]).not.toEqual([...b])
    expect([...new Uint8Array(await decryptAsset(buffer(a)))]).toEqual([...plain])
    expect([...new Uint8Array(await decryptAsset(buffer(b)))]).toEqual([...plain])
  })

  it('decrypts in its own code where the browser gives no Web Crypto, as on a plain-HTTP LAN address', async () => {
    const plain = Uint8Array.from({ length: 1000 }, (_, i) => (i * 31 + 7) & 0xff)
    const cipher = await encryptAsset(plain)
    const subtle = Object.getOwnPropertyDescriptor(crypto, 'subtle') ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(crypto), 'subtle')!
    Object.defineProperty(crypto, 'subtle', { value: undefined, configurable: true })
    try {
      expect([...new Uint8Array(await decryptAsset(buffer(cipher)))]).toEqual([...plain])
      await expect(decryptAsset(buffer(cipher.subarray(0, 20)))).rejects.toBeTruthy()
    } finally {
      Object.defineProperty(crypto, 'subtle', subtle)
    }
  })

  it('passes plaintext through', async () => {
    const plain = new TextEncoder().encode('{"characters":[]}')
    expect(text(await decryptAsset(buffer(plain)))).toBe('{"characters":[]}')
    expect(text(await decryptAsset(buffer(new TextEncoder().encode('CTV1'))))).toBe('CTV1')
  })

  it('rejects tampered or cut-off ciphertext', async () => {
    const cipher = await encryptAsset(new TextEncoder().encode('secret'))
    const flipped = cipher.slice()
    flipped[flipped.length - 1] ^= 0xff
    await expect(decryptAsset(buffer(flipped))).rejects.toBeTruthy()
    await expect(decryptAsset(buffer(cipher.subarray(0, 20)))).rejects.toBeTruthy()
  })
})
