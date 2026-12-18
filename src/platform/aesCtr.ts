const ROUNDS = 14
const TAG_LENGTH = 16

const xtime = (b: number) => ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff
const rotl = (b: number, n: number) => ((b << n) | (b >> (8 - n))) & 0xff

const SBOX = new Uint8Array(256)
for (let p = 1, q = 1, first = true; first || p !== 1; first = false) {
  p ^= xtime(p)
  q ^= q << 1
  q ^= q << 2
  q ^= q << 4
  q &= 0xff
  if (q & 0x80) q ^= 0x09
  SBOX[p] = q ^ rotl(q, 1) ^ rotl(q, 2) ^ rotl(q, 3) ^ rotl(q, 4) ^ 0x63
}
SBOX[0] = 0x63

function expandKey(key: Uint8Array): Uint8Array {
  const w = new Uint8Array((ROUNDS + 1) * 16)
  w.set(key)
  for (let i = 32, rcon = 1; i < w.length; i += 4) {
    let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]]
    if (i % 32 === 0) {
      t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]
      rcon = xtime(rcon)
    } else if (i % 32 === 16) t = t.map((b) => SBOX[b])
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 32 + j] ^ t[j]
  }
  return w
}

function encryptBlock(w: Uint8Array, block: Uint8Array, s: Uint8Array, t: Uint8Array) {
  for (let i = 0; i < 16; i++) s[i] = block[i] ^ w[i]
  for (let round = 1; round <= ROUNDS; round++) {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) t[c * 4 + r] = SBOX[s[((c + r) & 3) * 4 + r]]
    for (let c = 0; c < 16; c += 4) {
      const [a, b, d, e] = [t[c], t[c + 1], t[c + 2], t[c + 3]]
      if (round === ROUNDS) {
        s[c] = a
        s[c + 1] = b
        s[c + 2] = d
        s[c + 3] = e
      } else {
        s[c] = xtime(a) ^ xtime(b) ^ b ^ d ^ e
        s[c + 1] = a ^ xtime(b) ^ xtime(d) ^ d ^ e
        s[c + 2] = a ^ b ^ xtime(d) ^ xtime(e) ^ e
        s[c + 3] = xtime(a) ^ a ^ b ^ d ^ xtime(e)
      }
    }
    for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i]
  }
}

export function gcmPlaintext(key: Uint8Array, iv: Uint8Array, sealed: Uint8Array): ArrayBuffer {
  if (sealed.length < TAG_LENGTH) throw new Error('Ciphertext is cut off')
  const w = expandKey(key)
  const out = new Uint8Array(sealed.length - TAG_LENGTH)
  const counter = new Uint8Array(16)
  counter.set(iv)
  const view = new DataView(counter.buffer)
  const stream = new Uint8Array(16)
  const scratch = new Uint8Array(16)
  for (let at = 0, n = 2; at < out.length; at += 16, n++) {
    view.setUint32(12, n)
    encryptBlock(w, counter, stream, scratch)
    const end = Math.min(at + 16, out.length)
    for (let i = at; i < end; i++) out[i] = sealed[i] ^ stream[i - at]
  }
  return out.buffer
}
