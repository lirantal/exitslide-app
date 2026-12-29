import { actorHeader, sessionPageSchema, sessionSchema, sessionSummaryPageSchema } from '@exitslide/contracts'
import { expect, test, vi } from 'vitest'
import app from '../src/index'
import { integrationDatabase } from './d1'

const database = integrationDatabase()
const path = '/sessions'
const host = 'https://example.com/slides'
const request = (url: string, owner?: string, method = 'GET', payload?: unknown) =>
  app.request(url, {
    method,
    headers: owner ? { [actorHeader]: owner, 'Content-Type': 'application/json' } : {},
    body: payload === undefined ? undefined : JSON.stringify(payload),
  }, { DB: database() })

async function create(owner: string) {
  const response = await request(path, owner, 'POST', { title: '  Practical D1  ', slideUrl: host })
  expect(response.status).toBe(201)
  return sessionSchema.parse(await response.json())
}

test('requires an authenticated owner and returns an empty owner list', async () => {
  expect((await request(path)).status).toBe(401)
  expect(await (await request(path, 'user_new')).json()).toEqual({ items: [], nextCursor: null })
})

test('validates inputs, trims the title, and lets the owner open the Session', async () => {
  for (const slideUrl of ['http://example.com/', 'https://u:p@example.com/', 'javascript:alert(1)', 'https:/example.com']) {
    const response = await request(path, 'user_valid', 'POST', { title: 'Slides', slideUrl })
    expect(response.status).toBe(422)
  }
  expect((await request(path, 'user_valid', 'POST', { title: ' ', slideUrl: host })).status).toBe(422)
  const session = await create('user_valid')
  expect(session.title).toBe('Practical D1')
  expect(await (await request(path + '/' + session.id, 'user_valid')).json()).toEqual(session)
})

test('scopes reads and mutations to the owner and keeps the same ID and ratings on edit', async () => {
  const session = await create('user_owner')
  const url = path + '/' + session.id
  await database().prepare('INSERT INTO ratings VALUES (?, ?, ?, ?)').bind(session.id, crypto.randomUUID(), 4, session.createdAt).run()
  const payload = { title: 'Updated', slideUrl: 'https://example.com/updated' }
  expect((await request(url, 'user_other')).status).toBe(404)
  expect((await request(url, 'user_other', 'PATCH', payload)).status).toBe(404)
  expect((await request(url, 'user_other', 'DELETE')).status).toBe(404)

  const edited = await request(url, 'user_owner', 'PATCH', payload)
  expect(await edited.json()).toEqual({ ...session, ...payload })
  expect(await database().prepare('SELECT score FROM ratings WHERE session_id = ?').bind(session.id).first('score')).toBe(4)

  expect((await request(url, 'user_owner', 'DELETE')).status).toBe(204)
  expect((await request(url, 'user_owner')).status).toBe(404)
  expect(await database().prepare('SELECT score FROM ratings WHERE session_id = ?').bind(session.id).first()).toBeNull()
  expect(await database().prepare('SELECT id FROM session_links WHERE id = ?').bind(session.id).first('id')).toBe(session.id)
  const uuid = vi.spyOn(crypto, 'randomUUID').mockReturnValueOnce(session.id as ReturnType<typeof crypto.randomUUID>)
  try {
    expect((await request(path, 'user_owner', 'POST', payload)).status).toBe(503)
    expect((await request(url, 'user_owner')).status).toBe(404)
  } finally {
    uuid.mockRestore()
  }
})

test('stores an optional bounded message and preserves it for legacy edits', async () => {
  const owner = 'user_message'
  const session = await create(owner)
  const detail = path + '/' + session.id + '?includeMessage=1'
  const publicPath = '/public/sessions/' + session.id
  const payload = { title: session.title, slideUrl: host }
  expect(await (await request(detail, owner)).json()).toEqual({ ...session, message: null })
  expect((await request(detail, owner, 'PATCH', { ...payload, message: 'a'.repeat(1501) })).status).toBe(422)
  expect((await request(detail, 'user_other', 'PATCH', { ...payload, message: 'Other text' })).status).toBe(404)
  const message = 'Thanks for joining!\n\nSlides are linked above.'
  expect((await request(detail, owner, 'PATCH', { ...payload, message })).status).toBe(200)
  expect(await (await request(path + '/' + session.id, owner, 'PATCH', { ...payload, title: 'Edited' })).json())
    .toEqual({ ...session, title: 'Edited' })
  expect(await (await request(publicPath + '?includeMessage=1')).json()).toEqual({ title: 'Edited', message })
  expect(await (await request(publicPath)).json()).toEqual({ title: 'Edited' })
  expect((await request(detail, owner, 'PATCH', { ...payload, message: '   ' })).status).toBe(200)
  expect(await (await request(publicPath + '?includeMessage=1')).json()).toEqual({ title: session.title, message: null })
})

test('pages deterministically over timestamps shared by multiple Sessions', async () => {
  const owner = 'user_paging'
  const timestamp = '2025-06-01T12:00:00.000Z'
  const ids = Array.from({ length: 21 }, () => crypto.randomUUID()).sort().reverse()
  await database().batch(ids.flatMap(id => [
    database().prepare('INSERT INTO session_links VALUES (?)').bind(id),
    database().prepare('INSERT INTO sessions (id, owner_id, title, slide_url, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, owner, 'Session', host, timestamp),
  ]))
  const first = sessionPageSchema.parse(await (await request(path, owner)).json())
  expect(first.items.map(item => item.id)).toEqual(ids.slice(0, 20))
  const next = path + '?cursor=' + first.nextCursor
  expect((await request(next, 'user_other')).status).toBe(422)
  const last = sessionPageSchema.parse(await (await request(next, owner)).json())
  expect(last.items.map(item => item.id)).toEqual(ids.slice(20))
  expect(last.nextCursor).toBeNull()
})

test('summarizes each owned session and keeps the list available if an aggregate fails', async () => {
  const owner = 'user_summary'
  const active = await create(owner)
  const empty = await create(owner)
  const privateSession = await create('user_other')
  const db = database()
  await db.batch([
    ...[3, 4].map(score => db.prepare('INSERT INTO ratings VALUES (?, ?, ?, ?)')
      .bind(active.id, crypto.randomUUID(), score, active.createdAt)),
    db.prepare('INSERT INTO ratings VALUES (?, ?, ?, ?)')
      .bind(privateSession.id, crypto.randomUUID(), 5, active.createdAt),
    ...['visit', 'visit', 'slide_click'].map(type => db.prepare('INSERT INTO engagement_events VALUES (?, ?, ?, ?, NULL)')
      .bind(crypto.randomUUID(), active.id, type, active.createdAt)),
  ])
  expect(sessionPageSchema.parse(await (await request(path, owner)).json()).items).toHaveLength(2)
  const summary = path + '?summary=1'
  expect((await request(summary)).status).toBe(401)
  const page = sessionSummaryPageSchema.parse(await (await request(summary, owner)).json())
  expect(page.items).toHaveLength(2)
  expect(page.items).toEqual(expect.arrayContaining([
    { ...active, metrics: { ratings: { count: 2, average: 3.5 }, engagement: { visits: 2, slideClicks: 1 } } },
    { ...empty, metrics: { ratings: { count: 0, average: null }, engagement: { visits: 0, slideClicks: 0 } } },
  ]))

  const missingEngagement = {
    prepare: (query: string) => {
      if (query.includes('"engagement_events"')) throw new Error('Engagement query unavailable')
      return db.prepare(query)
    },
  } as D1Database
  const partial = await app.request(summary, { headers: { [actorHeader]: owner } }, { DB: missingEngagement })
  expect(partial.status).toBe(200)
  expect(sessionSummaryPageSchema.parse(await partial.json()).items).toContainEqual({
    ...active, metrics: { ratings: { count: 2, average: 3.5 }, engagement: null },
  })
})
