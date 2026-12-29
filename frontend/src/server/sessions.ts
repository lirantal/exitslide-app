import { analyticsContextSchema, deleteSessionInputSchema, engagementRangeSchema, engagementReportSchema, ratingPageSchema, sessionIdSchema, sessionPageSchema, sessionWithMessageInputSchema, sessionWithMessageSchema, type EngagementRange, type SessionWithMessageInput } from '@exitslide/contracts'
import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { getAuth } from '@workos/authkit-tanstack-react-start'
import { requestBackend } from './backend'
import { sessionSummaryPageSchema } from '@exitslide/contracts'

async function requireOwner() {
  const { user } = await getAuth()
  if (!user) throw redirect({ href: '/sign-in' })
  return user.id
}

const sessionPath = (id: string) => '/sessions/' + id
const withCursor = (path: string, cursor?: string) => cursor ? path + '?cursor=' + cursor : path
const withMessage = (path: string) => path + '?includeMessage=1'

// A frontend rollback or a partially deployed stack can still receive the original list response.
const dashboardPageSchema = sessionSummaryPageSchema.or(sessionPageSchema.transform(page => ({
  ...page,
  items: page.items.map(session => ({ ...session, metrics: { ratings: null, engagement: null } })),
})))

export const listSessions = createServerFn({ method: 'GET' })
  .validator((value: unknown) => sessionIdSchema.optional().parse(value))
  .handler(async ({ data, context }) => {
    const query = new URLSearchParams({ summary: '1' })
    if (data) query.set('cursor', data)
    return requestBackend(context.backend, '/sessions?' + query, dashboardPageSchema, { owner: await requireOwner() })
  })

export const loadSession = createServerFn({ method: 'GET' })
  .validator((value: unknown) => sessionIdSchema.parse(value))
  .handler(async ({ data, context }) => {
    const owner = await requireOwner()
    const session = await requestBackend(context.backend, withMessage(sessionPath(data)), sessionWithMessageSchema, { owner })
    if (!session.ok) return session
    const publicUrl = new URL('/s/' + session.data.id, getRequest().url).href
    return { ok: true as const, data: { session: session.data, publicUrl } }
  })

export const listRatings = createServerFn({ method: 'GET' })
  .validator((value: { id: string; cursor?: string }) => ({
    id: sessionIdSchema.parse(value.id),
    cursor: sessionIdSchema.optional().parse(value.cursor),
  }))
  .handler(async ({ data, context }) => requestBackend(
    context.backend, withCursor(sessionPath(data.id) + '/ratings', data.cursor), ratingPageSchema,
    { owner: await requireOwner() },
  ))

export const loadEngagement = createServerFn({ method: 'GET' })
  .validator((value: { id: string; range: EngagementRange }) => ({
    id: sessionIdSchema.parse(value.id),
    range: engagementRangeSchema.parse(value.range),
  }))
  .handler(async ({ data, context }) => {
    const query = new URLSearchParams()
    if (data.range.from) query.set('from', data.range.from)
    if (data.range.to) query.set('to', data.range.to)
    return requestBackend(
      context.backend, sessionPath(data.id) + '/engagement' + (query.size ? '?' + query : ''),
      engagementReportSchema, { owner: await requireOwner() },
    )
  })

export const createSession = createServerFn({ method: 'POST' })
  .validator((value: unknown) => sessionWithMessageInputSchema.extend({ analytics: analyticsContextSchema.optional() }).parse(value))
  .handler(async ({ data: { analytics, ...input }, context }) => requestBackend(context.backend, withMessage('/sessions'), sessionWithMessageSchema, {
    method: 'POST', owner: await requireOwner(), body: input, analytics,
  }))

export const updateSession = createServerFn({ method: 'POST' })
  .validator(({ id, analytics, ...input }: SessionWithMessageInput & { id: string; analytics?: unknown }) => ({
    id: sessionIdSchema.parse(id),
    input: sessionWithMessageInputSchema.parse(input),
    analytics: analyticsContextSchema.optional().parse(analytics),
  }))
  .handler(async ({ data, context }) => requestBackend(context.backend, withMessage(sessionPath(data.id)), sessionWithMessageSchema, {
    method: 'PATCH', owner: await requireOwner(), body: data.input, analytics: data.analytics,
  }))

export const deleteSession = createServerFn({ method: 'POST' })
  .validator((value: unknown) => deleteSessionInputSchema.parse(value))
  .handler(async ({ data, context }) => requestBackend(context.backend, sessionPath(data.id), { parse: () => null }, {
    method: 'DELETE', owner: await requireOwner(), analytics: data.analytics,
  }))
