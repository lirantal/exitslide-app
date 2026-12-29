import { analyticsContextSchema, publicSessionWithMessageSchema, ratingInputSchema, sessionIdSchema, type RatingInput, type AnalyticsContext } from '@exitslide/contracts'
import { createServerFn } from '@tanstack/react-start'
import { getRequest, setResponseHeader, setResponseStatus } from '@tanstack/react-start/server'
import { requestBackend } from './backend'
import { ratingRetryAfter, sendRating } from './rating-delivery'

export const loadPublicSession = createServerFn({ method: 'GET' })
  .validator((value: unknown) => sessionIdSchema.parse(value))
  .handler(({ data, context }) => requestBackend(context.backend, '/public/sessions/' + data + '?includeMessage=1', publicSessionWithMessageSchema, {
    engagement: context.publicSessionVisit?.id === data ? context.publicSessionVisit.attribution : undefined,
  }))

export const submitRating = createServerFn({ method: 'POST' })
  .validator((value: { id: string; rating: RatingInput; analytics?: AnalyticsContext }) => ({
    id: sessionIdSchema.parse(value.id),
    rating: ratingInputSchema.parse(value.rating),
    analytics: analyticsContextSchema.optional().parse(value.analytics),
  }))
  .handler(async ({ data, context }) => {
    const result = await sendRating(context, data.id, getRequest().headers.get('CF-Connecting-IP') ?? 'unknown', data.rating, data.analytics)
    if (!result.ok && result.status === 429) {
      setResponseStatus(429)
      setResponseHeader('Retry-After', String(ratingRetryAfter))
    }
    return result
  })
