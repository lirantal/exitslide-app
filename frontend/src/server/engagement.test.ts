import { engagementHeader } from '@exitslide/contracts'
import { expect, test, vi } from 'vitest'
import { publicSessionVisit, slideRedirect } from './engagement'
import type { PublicProtection } from './public-protection'

test('view and slide measurement limits stay separate, and throttled measurement never prevents the redirect', async () => {
  const id = crypto.randomUUID()
  const url = 'https://app.exitslide.test/s/' + id
  const limit = vi.fn(async ({ key }: { key: string }) => ({ success: key.startsWith('slide_clicks:') }))
  const writeDataPoint = vi.fn()
  const protection = { mode: 'enforce', ratingSessions: { limit }, navigation: { limit }, dataset: { writeDataPoint } } satisfies PublicProtection
  const fetch = vi.fn<(request: Request) => Promise<Response>>(async () =>
    new Response(null, { status: 302, headers: { Location: 'https://example.com/slides' } }))

  expect(await publicSessionVisit(new Request(url), protection)).toBeUndefined()
  expect(limit).toHaveBeenCalledWith({ key: 'session_views:' + id })
  expect(writeDataPoint).toHaveBeenCalledWith({ indexes: ['session_views'], blobs: ['throttled'] })

  expect((await slideRedirect(new Request(url + '/slides'), { fetch }, protection))?.headers.get('Location')).toBe('https://example.com/slides')
  expect(limit).toHaveBeenCalledWith({ key: 'slide_clicks:' + id })
  expect(fetch.mock.calls[0][0].headers.get(engagementHeader)).toBe('unknown')

  limit.mockRejectedValueOnce(new Error('Measurement limiter unavailable'))
  expect((await slideRedirect(new Request(url + '/slides'), { fetch }, protection))?.status).toBe(302)
  expect(fetch.mock.calls[1][0].headers.has(engagementHeader)).toBe(false)
  expect(writeDataPoint).toHaveBeenCalledWith({ indexes: ['slide_clicks'], blobs: ['unavailable'] })
})

test('automated requests bypass measurement without spending a budget or blocking slide access', async () => {
  const id = crypto.randomUUID()
  const url = 'https://app.exitslide.test/s/' + id
  const limit = vi.fn()
  const protection = { mode: 'enforce', ratingSessions: { limit }, navigation: { limit } } satisfies PublicProtection
  const fetch = vi.fn<(request: Request) => Promise<Response>>(async () =>
    new Response(null, { status: 302, headers: { Location: 'https://example.com/slides' } }))
  const bot = { headers: { 'User-Agent': 'Googlebot' } }

  const verified = Object.assign(new Request(url), { cf: { botManagement: { verifiedBot: true } } })
  expect(await publicSessionVisit(verified, protection)).toBeUndefined()
  expect(await publicSessionVisit(new Request(url, { headers: { 'Sec-Purpose': 'prefetch' } }), protection)).toBeUndefined()
  expect((await slideRedirect(new Request(url + '/slides', bot), { fetch }, protection))?.status).toBe(302)
  expect(fetch.mock.calls[0][0].headers.has(engagementHeader)).toBe(false)
  expect(limit).not.toHaveBeenCalled()
})
