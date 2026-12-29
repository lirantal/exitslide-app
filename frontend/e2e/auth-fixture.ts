import { redirect } from '@tanstack/react-router'
import { createMiddleware, createServerFn } from '@tanstack/react-start'

export const authkitMiddleware = () => createMiddleware().server(({ next }) => next())

export const getAuth = createServerFn({ method: 'GET' }).handler(async () => {
  const { getCookie } = await import('@tanstack/react-start/server')
  const actor = getCookie('exitslide-test-user')
  const user = actor === 'user_first'
    ? { id: actor, email: 'speaker-one@example.com', firstName: 'Speaker', lastName: 'One' }
    : actor === 'user_second'
      ? { id: actor, email: 'speaker-two@example.com', firstName: 'Speaker', lastName: 'Two' }
      : null
  return { user }
})

export const getSignInUrl = async () => '/'
export const getSignUpUrl = async () => '/'
export function handleCallbackRoute() {
  return () => new Response(null, { status: 303, headers: { Location: '/dashboard' } })
}

export async function signOut(): Promise<never> {
  throw redirect({
    href: '/',
    headers: { 'Set-Cookie': 'exitslide-test-user=; Path=/; Max-Age=0; HttpOnly' },
  })
}
