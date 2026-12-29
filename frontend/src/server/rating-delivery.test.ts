import { actorHeader } from '@exitslide/contracts'
import { expect, test, vi } from 'vitest'
import { sendRating } from './rating-delivery'
import type { PublicProtection } from './public-protection'

test('a throttled rating never reaches the backend', async () => {
  const fetch = vi.fn()
  const limit = vi.fn().mockResolvedValue({ success: false })
  const id = crypto.randomUUID()
  const response = await sendRating({ backend: { fetch }, ratingLimiter: { limit } }, id, '198.51.100.1',
    { score: 3, submissionId: crypto.randomUUID() })

  expect(limit).toHaveBeenCalledWith({ key: id + ':198.51.100.1' })
  expect(response).toMatchObject({ ok: false, status: 429 })
  expect(fetch).not.toHaveBeenCalled()
})

test('forwards an anonymous rating and preserves the same score and token when retried', async () => {
  const id = crypto.randomUUID()
  const input = { score: 4, submissionId: crypto.randomUUID() }
  const fetch = vi.fn(async (request: Request) => {
    expect(request.method).toBe('POST')
    expect(request.headers.has(actorHeader)).toBe(false)
    expect(request.headers.has('CF-Connecting-IP')).toBe(false)
    expect(await request.json()).toEqual(input)
    return Response.json({ status: 'saved' })
  }).mockRejectedValueOnce(new TypeError('network error'))
  const context = { backend: { fetch }, ratingLimiter: { limit: vi.fn().mockResolvedValue({ success: true }) } }

  expect(await sendRating(context, id, '198.51.100.1', input)).toMatchObject({ ok: false, status: 503 })
  expect(await sendRating(context, id, '198.51.100.1', input)).toMatchObject({ ok: true })
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('admits a conference burst from one network and isolates a full session from other sessions', async () => {
  function bucket(maximum: number) {
    const counts = new Map<string, number>()
    return { limit: async ({ key }: { key: string }) => {
      const next = (counts.get(key) ?? 0) + 1
      counts.set(key, next)
      return { success: next <= maximum }
    } }
  }

  const fetch = vi.fn(async () => Response.json({ status: 'saved' }))
  const writeDataPoint = vi.fn()
  const context = {
    backend: { fetch }, ratingLimiter: bucket(300),
    publicProtection: {
      mode: 'enforce', ratingSessions: bucket(275), navigation: bucket(1500), dataset: { writeDataPoint },
    } satisfies PublicProtection,
  }
  const session = crypto.randomUUID()
  const network = '198.51.100.1'
  const rate = (id: string, ip: string) => sendRating(context, id, ip, { score: 4, submissionId: crypto.randomUUID() })
  const audience = await Promise.all(Array.from({ length: 250 }, () => rate(session, network)))
  expect(audience.every(result => result.ok)).toBe(true)

  // Another group can use the remaining session budget from a different network.
  const anotherGroup = await Promise.all(Array.from({ length: 25 }, () => rate(session, '203.0.113.1')))
  expect(anotherGroup.every(result => result.ok)).toBe(true)
  expect(await rate(session, network)).toMatchObject({ ok: false, status: 429 })
  expect(writeDataPoint).toHaveBeenCalledWith({ indexes: ['ratings'], blobs: ['session_throttled'] })
  expect(fetch).toHaveBeenCalledTimes(275)
  expect(await rate(crypto.randomUUID(), network)).toMatchObject({ ok: true })
})

test('observes new limits without rejecting ratings and fails closed when enforcing and the limiter is unavailable', async () => {
  const fetch = vi.fn(async () => Response.json({ status: 'saved' }))
  const limit = vi.fn().mockResolvedValue({ success: true })
  const writeDataPoint = vi.fn(() => { throw new Error('Offline telemetry') })
  const ratingSessions = { limit: vi.fn().mockResolvedValueOnce({ success: false }).mockRejectedValueOnce(new Error('Offline limiter')) }
  const protection = { ratingSessions, navigation: { limit }, dataset: { writeDataPoint } }
  const context = { backend: { fetch }, ratingLimiter: { limit } }
  const session = crypto.randomUUID()
  const input = { score: 4, submissionId: crypto.randomUUID() }
  const ip = '198.51.100.2'

  expect(await sendRating({ ...context, publicProtection: { ...protection, mode: 'observe' } }, session, ip, input))
    .toMatchObject({ ok: true })
  expect(writeDataPoint).toHaveBeenCalledWith({ indexes: ['ratings'], blobs: ['observe_session_throttled'] })
  expect(await sendRating({ ...context, publicProtection: { ...protection, mode: 'enforce' } }, session, ip, input))
    .toMatchObject({ ok: false, status: 503 })
  expect(fetch).toHaveBeenCalledTimes(1)
})
