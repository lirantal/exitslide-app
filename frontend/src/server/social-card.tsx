import { ImageResponse } from '@cf-wasm/og/workerd'
import { publicSessionSchema, sessionIdSchema } from '@exitslide/contracts'
import { requestBackend, type WorkerContext } from './backend'
import { socialHeight, socialWidth } from '../social-metadata'

const noStore = { 'Cache-Control': 'no-store' }

export function signInLinkPreview(request: Request) {
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/sign-in') return
  if (!/Slackbot-LinkExpanding|Discordbot|facebookexternalhit|LinkedInBot|Twitterbot|WhatsApp|TelegramBot/i.test(
    request.headers.get('User-Agent') ?? '',
  )) return
  return new Response(null, { status: 302, headers: { ...noStore, Location: '/' } })
}

export async function socialCardResponse(request: Request, backend: WorkerContext['backend']) {
  const match = /^\/s\/([^/]+)\/card\.png$/.exec(new URL(request.url).pathname)
  if (!match) return
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { ...noStore, Allow: 'GET, HEAD' } })
  }

  const fallback = () => new Response(null, { status: 302, headers: { ...noStore, Location: '/social-talk.png' } })
  const sessionId = sessionIdSchema.safeParse(match[1]).data
  if (!sessionId) return fallback()
  const result = await requestBackend(backend, '/public/sessions/' + sessionId, publicSessionSchema)
  if (!result.ok) return fallback()

  try {
    const title = result.data.title.replace(/\s+/gu, ' ')
    const fontSize = title.length <= 44 ? 76 : title.length <= 90 ? 62 : 44
    const card = await ImageResponse.async(
      <div style={{ display: 'flex', width: '100%', height: '100%', backgroundColor: '#19244e', color: '#fff', fontFamily: 'Noto Sans' }}>
        <div style={{ display: 'flex', position: 'absolute', top: 66, bottom: 66, left: 76, right: 76,
          flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 34 }}>
            <div style={{ display: 'flex', width: 47, height: 47, borderRadius: 12, border: '3px solid #d8dfff',
              justifyContent: 'flex-end', alignItems: 'flex-end', padding: 5 }}>
              <div style={{ width: 17, height: 17, borderRadius: 4, backgroundColor: '#d8dfff' }} />
            </div>
            ExitSlide
          </div>
          <div style={{ display: 'flex', fontSize, lineHeight: 1.15, overflowWrap: 'break-word', maxWidth: 1048 }}>
            {title}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 28, color: '#d8dfff' }}>
            <div style={{ width: 42, height: 3, backgroundColor: '#d8dfff' }} />
            Session slides and feedback
          </div>
        </div>
      </div>,
      { width: socialWidth, height: socialHeight, headers: noStore },
    )
    if (!card.ok) return fallback()
    const bytes = await card.arrayBuffer()
    return new Response(request.method === 'HEAD' ? null : bytes, { headers: card.headers })
  } catch {
    return fallback()
  }
}
