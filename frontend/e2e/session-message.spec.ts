import { expect, test } from '@playwright/test'

test('a speaker can publish, edit, and clear a safely rendered attendee message', async ({ page, browser, baseURL }) => {
  await page.context().addCookies([{ name: 'exitslide-test-user', value: 'user_second', url: baseURL! }])
  const attendee = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await attendee.route('https://static.cloudflareinsights.com/**', route => route.abort())
  try {
    await page.goto('/dashboard/new')
    await page.getByLabel('Session title').fill('Follow-up links')
    await page.getByLabel('Slide URL').fill('https://example.com/slides')
    const editor = page.getByLabel('Public message (optional)')
    await expect(editor).toHaveAttribute('maxlength', '1500')
    await expect(editor).toHaveAccessibleDescription(/visible to everyone with the session link/)
    const longUrl = 'https://example.com/notes/' + 'abcdef'.repeat(30)
    const message = `Thanks for coming! <strong>See you next time</strong>\n\nVisit ${longUrl} or http://example.com and email speaker@example.com.\nIgnore javascript:alert(1).`
    await editor.fill(message)
    await page.getByRole('button', { name: 'Publish Session' }).click()
    const attendeeUrl = await page.getByLabel('Public Session link').inputValue()

    await attendee.goto(attendeeUrl)
    const note = attendee.getByRole('region', { name: 'Message from the speaker' })
    await expect(note).toContainText('<strong>See you next time</strong>')
    await expect(note.locator('strong')).toHaveCount(0)
    await expect(note.getByRole('link', { name: longUrl })).toHaveAttribute('href', longUrl)
    await expect(note.getByRole('link', { name: 'http://example.com' })).toHaveAttribute('href', 'http://example.com')
    await expect(note.getByRole('link', { name: 'speaker@example.com' })).toHaveAttribute('href', 'mailto:speaker@example.com')
    await expect(note.getByRole('link')).toHaveCount(3)
    await expect(note.locator('p')).toHaveCSS('white-space', 'pre-wrap')
    expect(await attendee.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
    await expect(attendee.getByRole('link', { name: /Get slides/ })).toBeVisible()

    await page.getByText('Edit Session', { exact: true }).click()
    await expect(editor).toHaveValue(message)
    await editor.fill('Updated message')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('status')).toHaveText('Changes saved.')
    await attendee.reload()
    await expect(note).toContainText('Updated message')

    await editor.clear()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('status')).toHaveText('Changes saved.')
    await attendee.reload()
    await expect(note).toHaveCount(0)
  } finally {
    await attendee.close()
  }
})
