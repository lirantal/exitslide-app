import { expect, test } from '@playwright/test'

test('speaker shares slides, receives one retried rating, edits and retires the Session', async ({ page, browser, baseURL }) => {
  const origin = baseURL!
  const owner = page.context()
  const attendee = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  const secondSpeaker = await browser.newContext()
  for (const context of [owner, attendee, secondSpeaker]) {
    await context.route('https://static.cloudflareinsights.com/**', route => route.abort())
  }
  await owner.addCookies([{ name: 'exitslide-test-user', value: 'user_first', url: origin }])
  await secondSpeaker.addCookies([{ name: 'exitslide-test-user', value: 'user_second', url: origin }])

  try {
    await page.goto('/dashboard')
    await expect(page).toHaveTitle('Speaker dashboard | ExitSlide')
    await expect(page.getByText('You haven’t created a Session yet.')).toBeVisible()
    await page.getByRole('link', { name: 'New Session' }).click()
    await expect(page).toHaveTitle('New Session | ExitSlide')
    await page.getByLabel('Session title').fill('Practical Session')
    const slideUrl = page.getByLabel('Slide URL')
    await slideUrl.fill('http://example.com/slides')
    await page.getByRole('button', { name: 'Publish Session' }).click()
    await expect(slideUrl).toBeFocused()
    await expect(slideUrl).toHaveAttribute('aria-invalid', 'true')
    await expect(slideUrl).toHaveAccessibleDescription('Enter a valid HTTPS slide URL without embedded credentials.')
    await expect(page.getByLabel('Session title')).toHaveValue('Practical Session')

    await slideUrl.fill('https://example.com/slides')
    await expect(slideUrl).not.toHaveAttribute('aria-invalid', 'true')
    await expect(slideUrl).not.toHaveAttribute('aria-describedby', /.+/)
    await page.getByRole('button', { name: 'Publish Session' }).click()
    await expect(page).toHaveTitle('Session details | ExitSlide')
    await expect(page.getByRole('heading', { name: 'Practical Session' })).toBeVisible()
    await expect(page.getByText('No feedback yet.')).toBeVisible()
    const url = await page.getByLabel('Public Session link').inputValue()
    expect(url).toMatch(/\/s\/[a-f0-9-]+$/)
    const slidesPath = new URL(url).pathname + '/slides'
    const privateUrl = page.url()

    const outsider = await secondSpeaker.newPage()
    await outsider.goto(privateUrl)
    await expect(outsider.getByRole('alert')).toHaveText('Session unavailable.')
    await expect(outsider.getByRole('heading', { name: 'Engagement' })).toHaveCount(0)
    await outsider.goto(url)
    await expect(outsider).toHaveTitle('Session slides and feedback | ExitSlide')
    await expect(outsider.getByRole('group', { name: 'Rate this Session', exact: true })).toBeVisible()
    await expect(outsider.getByRole('link', { name: /Get slides/ })).toBeVisible()

    const publicPage = await attendee.newPage()
    const submissions: Array<string | null> = []
    let finishFirstSave!: () => void
    const holdFirstSave = new Promise<void>(resolve => { finishFirstSave = resolve })
    await publicPage.route('**/_serverFn/**', async route => {
      if (route.request().method() !== 'POST') return route.continue()
      submissions.push(route.request().postData())
      if (submissions.length !== 1) return route.continue()
      await holdFirstSave
      await route.fetch()
      await route.abort('failed')
    })
    const publicResponse = await publicPage.goto(url)
    expect(publicResponse?.headers()['cache-control']).toBe('no-store')
    expect(await publicResponse?.text()).not.toContain('https://example.com/slides')
    await expect(publicPage.getByRole('link', { name: /Get slides/ })).toHaveAttribute('href', slidesPath)
    await expect(publicPage.getByRole('button', { name: 'Submit rating' })).toHaveCount(0)
    expect((await attendee.request.get(url, { headers: { 'Sec-Purpose': 'prefetch' } })).ok()).toBe(true)
    const bot = await attendee.request.get(slidesPath, {
      headers: { 'User-Agent': 'Googlebot' }, maxRedirects: 0,
    })
    expect(bot.status()).toBe(302)
    expect(bot.headers()['cache-control']).toBe('no-store')
    expect(bot.headers().location).toBe('https://example.com/slides')
    expect((await attendee.request.head(slidesPath, { maxRedirects: 0 })).status()).toBe(302)
    const redirectPromise = attendee.waitForEvent('response', {
      predicate: response => response.url() === origin + slidesPath,
    })
    const popupPromise = publicPage.waitForEvent('popup')
    await publicPage.getByRole('link', { name: /Get slides/ }).click()
    const redirect = await redirectPromise
    expect(redirect.status()).toBe(302)
    expect(redirect.headers().location).toBe('https://example.com/slides')
    const popup = await popupPromise
    await popup.close()
    await publicPage.bringToFront()

    const fourStars = publicPage.getByRole('button', { name: '4 stars' })
    const fiveStars = publicPage.getByRole('button', { name: '5 stars' })
    await expect(fourStars).toBeEnabled()
    await fourStars.focus()
    await fiveStars.hover()
    expect(submissions).toHaveLength(0)
    try {
      await fourStars.tap()
      await expect(publicPage.getByRole('status')).toHaveText('Saving your rating…')
      await expect(fourStars).toHaveAttribute('aria-pressed', 'true')
      await expect(fiveStars).toBeDisabled()
      await expect.poll(() => submissions.length).toBe(1)
    } finally {
      finishFirstSave()
    }
    await expect(publicPage.getByRole('button', { name: 'Retry rating' })).toBeVisible()
    await expect(fourStars).toHaveAttribute('aria-pressed', 'true')
    await expect(fiveStars).toBeDisabled()
    await publicPage.getByRole('button', { name: 'Retry rating' }).click()
    await expect(publicPage.getByRole('status')).toHaveText('Thanks for your feedback.')
    await expect(fourStars).toBeDisabled()
    await expect(fourStars).toHaveAttribute('aria-pressed', 'true')
    expect(submissions).toHaveLength(2)
    expect(submissions[1]).toBe(submissions[0])

    await page.reload()
    await expect(page.getByText('4 out of 5')).toHaveCount(1)
    const engagement = page.getByRole('region', { name: 'Engagement' })
    await expect(engagement.getByRole('definition')).toHaveText(['2', '1'])
    await expect(engagement.getByRole('table', { name: 'Daily activity (UTC)' })).toBeVisible()
    await engagement.getByLabel('Through (UTC)').fill('2000-01-01')
    await engagement.getByRole('button', { name: 'Apply dates' }).click()
    await expect(engagement.getByText('No activity in this date range.')).toBeVisible()
    await expect(engagement.getByRole('definition')).toHaveText(['0', '0'])
    await engagement.getByRole('link', { name: 'Clear dates' }).click()
    await expect(engagement.getByRole('definition')).toHaveText(['2', '1'])
    await expect(publicPage.getByText('4 out of 5')).toHaveCount(0)
    await page.getByText('Edit Session', { exact: true }).click()
    await page.getByLabel('Session title').fill('Updated Session')
    await page.getByLabel('Slide URL').fill('https://example.com/updated')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('heading', { name: 'Updated Session' })).toBeVisible()
    await expect(page.getByLabel('Public Session link')).toHaveValue(url)
    await expect(page.getByText('4 out of 5')).toHaveCount(1)
    await publicPage.reload()
    await expect(publicPage.getByRole('heading', { name: 'Updated Session' })).toBeVisible()
    await expect(publicPage.getByRole('link', { name: /Get slides/ })).toHaveAttribute('href', slidesPath)
    const updated = await attendee.request.get(slidesPath, { maxRedirects: 0 })
    expect(updated.status()).toBe(302)
    expect(updated.headers().location).toBe('https://example.com/updated')

    page.once('dialog', dialog => dialog.dismiss())
    await page.getByRole('button', { name: 'Delete Session' }).click()
    await expect(page.getByRole('heading', { name: 'Updated Session' })).toBeVisible()
    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Delete Session' }).click()
    await expect(page.getByText('You haven’t created a Session yet.')).toBeVisible()

    await expect(fourStars).toBeEnabled()
    await fourStars.press('Space')
    await expect(publicPage.getByRole('alert')).toHaveText('Session unavailable.')
    const retired = await publicPage.reload()
    expect(retired?.status()).toBe(404)
    expect((await attendee.request.get(slidesPath, { maxRedirects: 0 })).status()).toBe(404)
    await expect(publicPage.getByRole('heading', { name: 'This Session is unavailable' })).toBeVisible()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
    expect((await page.request.get('/dashboard', { maxRedirects: 0 })).status()).toBe(307)
  } finally {
    await attendee.close()
    await secondSpeaker.close()
  }
})
