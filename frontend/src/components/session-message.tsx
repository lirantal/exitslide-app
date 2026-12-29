import { find } from 'linkifyjs'
import type { ReactNode } from 'react'

export function SessionMessage({ message }: { message: string }) {
  const content: ReactNode[] = []
  let offset = 0
  for (const match of find(message)) {
    const isEmail = match.type === 'email' && match.href.startsWith('mailto:')
    const isWebLink = match.type === 'url' && /^https?:\/\//i.test(match.value) && /^https?:\/\//i.test(match.href)
    if (!isEmail && !isWebLink) continue
    content.push(message.slice(offset, match.start))
    content.push(<a key={match.start} className="app-link" href={match.href}>{match.value}</a>)
    offset = match.end
  }
  content.push(message.slice(offset))

  return (
    <section className="surface grid gap-2 p-4 sm:p-5" aria-labelledby="session-message-heading">
      <h2 id="session-message-heading" className="text-lg font-semibold">Message from the speaker</h2>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-700">{content}</p>
    </section>
  )
}
