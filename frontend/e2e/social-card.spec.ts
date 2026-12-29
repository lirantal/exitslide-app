import { expect, test, type APIResponse } from '@playwright/test'

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

async function expectSocialPng(response: APIResponse) {
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('image/png')
  const bytes = await response.body()
  expect(bytes.subarray(0, 8)).toEqual(pngSignature)
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630])
  return bytes
}

test('share crawlers receive branded images and retired talks only have a generic fallback', async ({ page, request, baseURL }) => {
  const crawler = { 'User-Agent': 'Slackbot-LinkExpanding 1.0' }
  const entry = await request.get('/sign-in', { headers: crawler, maxRedirects: 0 })
  expect(entry.status()).toBe(302)
  expect(entry.headers().location).toBe('/')
  const home = await request.get('/', { headers: crawler })
  expect(await home.text()).toContain('content="https://app.exitslide.top/social-speaker.png"')
  await expectSocialPng(await request.get('/social-speaker.png'))

  await page.context().addCookies([{ name: 'exitslide-test-user', value: 'user_second', url: baseURL! }])
  await page.goto('/dashboard/new')
  const title = 'Designing for long-lived products across changing platforms and teams, with lessons from years of accessibility work, community feedback, and testing'
  await page.getByLabel('Session title').fill(title)
  await page.getByLabel('Slide URL').fill('https://example.com/opaque-slides')
  await page.getByRole('button', { name: 'Publish Session' }).click()
  const url = new URL(await page.getByLabel('Public Session link').inputValue())
  const imagePath = url.pathname + '/card.png'
  const html = await (await request.get(url.href, { headers: crawler })).text()
  expect(html).toContain(`property="og:title" content="${title}"`)
  expect(html).toContain(`property="og:image" content="https://app.exitslide.top${imagePath}"`)
  expect(html).toContain(`property="og:image:alt" content="ExitSlide session card for ${title}"`)
  expect(html).not.toContain('opaque-slides')
  const cardResponse = await request.get(imagePath, { maxRedirects: 0 })
  const talkCard = await expectSocialPng(cardResponse)
  expect(cardResponse.headers()['cache-control']).toBe('no-store')

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Delete Session' }).click()
  await expect(page.getByRole('heading', { name: 'Speaker dashboard' })).toBeVisible()
  const fallback = await request.get(imagePath, { maxRedirects: 0 })
  expect(fallback.status()).toBe(302)
  expect(fallback.headers().location).toBe('/social-talk.png')
  expect(fallback.headers()['cache-control']).toBe('no-store')
  expect(await expectSocialPng(await request.get(fallback.headers().location))).not.toEqual(talkCard)
  const deleted = await request.get(url.href, { headers: crawler })
  expect(deleted.status()).toBe(404)
  expect(await deleted.text()).not.toContain(title)
})
