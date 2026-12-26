import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from 'crypto'
import type { PushSubscriptionInfo } from '../../shared/push'

// Web Push without a library: the message encrypted for one browser (RFC 8291, aes128gcm of RFC 8188) and the signature
// that says who sends it (VAPID, RFC 8292). The push service in the middle cannot read the message.

const CURVE = 'prime256v1'
const RECORD = 4096
export const MAX_PLAIN = 3000 // the services take 4096 bytes, encryption included

export interface VapidKeys {
  publicKey: string // base64url, uncompressed point (65 bytes)
  privateKey: string // base64url (32 bytes)
}

const b64 = (b: Buffer): string => b.toString('base64url')
const raw = (s: string): Buffer => Buffer.from(s, 'base64url')
const hmac = (key: Buffer, data: Buffer): Buffer => createHmac('sha256', key).update(data).digest()

export function newVapidKeys(): VapidKeys {
  const pair = createECDH(CURVE)
  const publicKey = b64(pair.generateKeys())
  return { publicKey, privateKey: b64(pad32(pair.getPrivateKey())) }
}
const pad32 = (b: Buffer): Buffer => Buffer.concat([Buffer.alloc(32 - b.length), b])

// A public key is a point of the curve, a secret 16 bytes: anything else would only fail later, at each alert
export function subscriptionIsValid(s: PushSubscriptionInfo): boolean {
  const point = raw(s.p256dh)
  if (point.length !== 65 || point[0] !== 4 || raw(s.auth).length !== 16) return false
  try {
    const pair = createECDH(CURVE)
    pair.generateKeys()
    pair.computeSecret(point)
    return true
  } catch {
    return false
  }
}

// `fixed`: the sender's one-time key and the salt, given by the example of the RFC only
export function encryptPush(
  text: string,
  to: Pick<PushSubscriptionInfo, 'p256dh' | 'auth'>,
  fixed?: { privateKey: string; salt: string }
): Buffer {
  const theirs = raw(to.p256dh)
  const pair = createECDH(CURVE)
  if (fixed) pair.setPrivateKey(raw(fixed.privateKey))
  else pair.generateKeys()
  const ours = pair.getPublicKey()
  const salt = fixed ? raw(fixed.salt) : randomBytes(16)
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours, Buffer.from([1])])
  const ikm = hmac(hmac(raw(to.auth), pair.computeSecret(theirs)), info)
  const prk = hmac(salt, ikm)
  const key = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16)
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12)
  const cipher = createCipheriv('aes-128-gcm', key, nonce)
  const sealed = Buffer.concat([
    cipher.update(Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([2])])), // 2: last record
    cipher.final(),
    cipher.getAuthTag()
  ])
  const size = Buffer.alloc(5)
  size.writeUInt32BE(RECORD)
  size[4] = ours.length
  return Buffer.concat([salt, size, ours, sealed])
}

// Good for 12 hours and for one push service. The contact is required by some services: none is given, on purpose.
export function vapidHeader(endpoint: string, keys: VapidKeys, now = Date.now()): string {
  const point = raw(keys.publicKey)
  const key = createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: b64(point.subarray(1, 33)),
      y: b64(point.subarray(33, 65)),
      d: keys.privateKey
    }
  })
  const part = (v: unknown): string => b64(Buffer.from(JSON.stringify(v)))
  const claims = {
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: 'mailto:noreply@example.com'
  }
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`
  const signature = b64(sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }))
  return `vapid t=${body}.${signature}, k=${keys.publicKey}`
}
