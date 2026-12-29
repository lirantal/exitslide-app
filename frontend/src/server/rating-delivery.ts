import { ratingSavedSchema, type RatingInput, type AnalyticsContext } from '@exitslide/contracts'
import { requestBackend, type Result, type WorkerContext } from './backend'
import { checkLimit, recordLimit, type LimitDecision } from './public-protection'

export const ratingRetryAfter = 60

function failedRatingLimit(decision: Exclude<LimitDecision, 'allowed'>) {
  return decision === 'throttled'
    ? { ok: false as const, status: 429, message: 'Too many ratings right now. Wait a minute and try again.' }
    : { ok: false as const, status: 503, message: 'Rating is temporarily unavailable. Try again.' }
}

export async function sendRating(
  context: WorkerContext,
  sessionId: string,
  clientIp: string,
  input: RatingInput,
  analytics?: AnalyticsContext,
): Promise<Result<{ status: 'saved' }>> {
  const { publicProtection } = context
  const network = await checkLimit(context.ratingLimiter, sessionId + ':' + clientIp)
  if (network !== 'allowed') {
    recordLimit(publicProtection, 'ratings', 'network_' + network)
    return failedRatingLimit(network)
  }

  if (publicProtection) {
    const session = await checkLimit(publicProtection.ratingSessions, sessionId)
    if (session !== 'allowed') {
      const enforcing = publicProtection.mode === 'enforce'
      recordLimit(publicProtection, 'ratings', (enforcing ? 'session_' : 'observe_session_') + session)
      if (enforcing) return failedRatingLimit(session)
    }
  }

  return requestBackend(context.backend, '/public/sessions/' + sessionId + '/ratings', ratingSavedSchema, {
    method: 'POST', body: input, analytics,
  })
}
