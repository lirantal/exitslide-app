import { expect, test } from '@playwright/test'

test('the app root redirects only when the speaker has a valid session', async ({ page, baseURL }) => {
  await page.route('https://static.cloudflareinsights.com/**', route => route.abort())
  const signIn = page.getByRole('link', { name: 'Sign in', exact: true })

  expect((await page.goto('/'))?.status()).toBe(200)
  await expect(signIn).toBeVisible()

  await page.context().addCookies([{ name: 'exitslide-test-user', value: 'expired', url: baseURL! }])
  expect((await page.goto('/'))?.status()).toBe(200)
  await expect(signIn).toBeVisible()

  await page.context().addCookies([{ name: 'exitslide-test-user', value: 'user_first', url: baseURL! }])
  const redirect = await page.request.get('/', { maxRedirects: 0 })
  expect(redirect.status()).toBe(307)
  expect(new URL(redirect.headers().location, baseURL).pathname).toBe('/dashboard')
  expect(redirect.headers()['cache-control']).toBe('no-store')

  await page.goto('/')
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: 'Speaker dashboard' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(new URL('/', baseURL).href)
  await expect(signIn).toBeVisible()
})
