export type RateLimiter = { limit(options: { key: string }): Promise<{ success: boolean }> }
export type PublicSurface = 'ratings' | 'session_views' | 'slide_clicks'
export type LimitDecision = 'allowed' | 'throttled' | 'unavailable'

export type AbuseDataset = {
  writeDataPoint(point: { indexes: [PublicSurface]; blobs: [string] }): void
}

export interface PublicProtection {
  mode: 'observe' | 'enforce'
  ratingSessions: RateLimiter
  navigation: RateLimiter
  dataset?: AbuseDataset
}

export async function checkLimit(limiter: RateLimiter, key: string): Promise<LimitDecision> {
  try {
    return (await limiter.limit({ key })).success ? 'allowed' : 'throttled'
  } catch {
    return 'unavailable'
  }
}

export function recordLimit(protection: PublicProtection | undefined, surface: PublicSurface, outcome: string) {
  try {
    protection?.dataset?.writeDataPoint({ indexes: [surface], blobs: [outcome] })
  } catch {
    // A telemetry failure never changes the request outcome.
  }
}
