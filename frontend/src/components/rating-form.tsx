import type { RatingInput } from '@exitslide/contracts'
import { useServerFn } from '@tanstack/react-start'
import { useEffect, useRef, useState } from 'react'
import { submitRating } from '../server/public-sessions'
import { Button } from './ui/button'
import { serverAnalyticsContext } from '../analytics/product-analytics'

type RatingState =
  | { kind: 'ready' }
  | { kind: 'sending' }
  | { kind: 'saved' }
  | { kind: 'retry' | 'unavailable'; message: string }

export function RatingForm({ sessionId }: { sessionId: string }) {
  const send = useServerFn(submitRating)
  const [ready, setReady] = useState(false)
  const [selected, setSelected] = useState<number>()
  const [state, setState] = useState<RatingState>({ kind: 'ready' })
  const attempt = useRef<RatingInput | undefined>(undefined)
  const busy = useRef(false)

  useEffect(() => setReady(true), [])

  async function submit(rating: RatingInput) {
    if (busy.current) return
    busy.current = true
    setState({ kind: 'sending' })

    try {
      const result = await send({ data: { id: sessionId, rating, analytics: serverAnalyticsContext() } })
      if (result.ok) setState({ kind: 'saved' })
      else if (result.status === 404 || result.status === 409) {
        setState({ kind: 'unavailable', message: result.message })
      } else setState({ kind: 'retry', message: result.message })
    } catch {
      setState({ kind: 'retry', message: 'Couldn’t confirm your rating. Try again.' })
    } finally {
      busy.current = false
    }
  }

  function choose(score: number) {
    if (!ready || attempt.current) return
    const rating = { score, submissionId: crypto.randomUUID() }
    attempt.current = rating
    setSelected(score)
    void submit(rating)
  }

  return (
    <div className="surface grid gap-4 p-4 sm:p-5">
      <fieldset disabled={!ready || state.kind !== 'ready'} className="min-w-0">
        <legend className="mb-3 text-lg font-semibold">Rate this Session <span className="text-sm font-normal text-slate-600">(optional)</span></legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-1.5">
          {[1, 2, 3, 4, 5].map(score => (
            <button key={score} type="button" onClick={() => choose(score)}
              aria-label={score === 1 ? '1 star' : score + ' stars'} aria-pressed={selected === score}
              className={
                'grid min-h-11 place-items-center rounded-lg border text-2xl enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
                ((selected ?? 0) >= score ? 'border-amber-500 bg-amber-50 text-amber-800' : 'border-border bg-slate-50 text-slate-600')
              }><span aria-hidden="true">{(selected ?? 0) >= score ? '★' : '☆'}</span></button>
          ))}
        </div>
      </fieldset>
      <p role="status" className={state.kind === 'saved' ? 'rounded-lg bg-emerald-50 px-3 py-2 font-medium text-emerald-900' : 'empty:sr-only'}>
        {state.kind === 'sending' && 'Saving your rating…'}
        {state.kind === 'saved' && 'Thanks for your feedback.'}
      </p>
      {(state.kind === 'retry' || state.kind === 'unavailable') && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{state.message}</p>}
      {state.kind === 'retry' && (
        <Button type="button" variant="outline" className="w-full" onClick={() => {
          if (attempt.current) void submit(attempt.current)
        }}>Retry rating</Button>
      )}
    </div>
  )
}
