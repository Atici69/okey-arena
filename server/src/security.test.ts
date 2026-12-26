import assert from 'node:assert/strict'
import test from 'node:test'
import { createSeatToken, isSeatExpired, SocketRateLimiter } from './security'

test('seat token is an opaque 192-bit base64url value', () => {
  const token = createSeatToken()
  assert.match(token, /^[A-Za-z0-9_-]{32}$/)
  assert.notEqual(token, createSeatToken())
})

test('disconnected seat expires only after its grace period', () => {
  assert.equal(isSeatExpired(null, 200_000, 120_000), false)
  assert.equal(isSeatExpired(80_000, 200_000, 120_000), false)
  assert.equal(isSeatExpired(79_999, 200_000, 120_000), true)
})

test('socket limiter blocks bursts and resets after the window', () => {
  const limiter = new SocketRateLimiter(2, 1_000)
  assert.equal(limiter.allow('socket-a', 10_000), true)
  assert.equal(limiter.allow('socket-a', 10_100), true)
  assert.equal(limiter.allow('socket-a', 10_200), false)
  assert.equal(limiter.allow('socket-a', 11_000), true)
  limiter.forget('socket-a')
  assert.equal(limiter.allow('socket-a', 11_001), true)
})

test('socket limiter rejects invalid configuration', () => {
  assert.throws(() => new SocketRateLimiter(0, 1_000))
  assert.throws(() => new SocketRateLimiter(1, 0))
})
