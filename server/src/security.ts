import { randomBytes } from 'node:crypto'

type Bucket = { startedAt: number; count: number }

/** Small per-socket sliding-window guard for client-originated Socket.IO events. */
export class SocketRateLimiter {
  private readonly buckets = new Map<string, Bucket>()

  constructor(
    private readonly limit = 80,
    private readonly windowMs = 10_000,
  ) {
    if (!Number.isInteger(limit) || limit < 1 || windowMs < 1) {
      throw new Error('Rate limit ayarları pozitif olmalıdır.')
    }
  }

  allow(key: string, now = Date.now()): boolean {
    const current = this.buckets.get(key)
    if (!current || now - current.startedAt >= this.windowMs || now < current.startedAt) {
      this.buckets.set(key, { startedAt: now, count: 1 })
      return true
    }
    if (current.count >= this.limit) return false
    current.count += 1
    return true
  }

  forget(key: string) {
    this.buckets.delete(key)
  }
}

/** 192-bit opaque token used to reclaim a disconnected seat. */
export function createSeatToken() {
  return randomBytes(24).toString('base64url')
}

export function isSeatExpired(disconnectedAt: number | null, now: number, ttlMs: number) {
  return disconnectedAt !== null && now - disconnectedAt > ttlMs
}
