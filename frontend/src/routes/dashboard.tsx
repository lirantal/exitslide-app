import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getAuth } from '@workos/authkit-tanstack-react-start'
import { Button } from '../components/ui/button'
import { Wordmark } from '../components/wordmark'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'
import { ProductAnalytics } from '../components/product-analytics'
import { clearAnalyticsOnSignOut } from '../analytics/product-analytics'

const isSignedIn = createServerFn({ method: 'GET' }).handler(async () => {
  const { user } = await getAuth()
  return Boolean(user)
})

export const Route = createFileRoute('/dashboard')({
  head: () => ({ meta: [{ title: 'Speaker dashboard | ExitSlide' }] }),
  beforeLoad: async () => {
    if (!(await isSignedIn())) {
      throw redirect({ href: '/sign-in' })
    }
  },
  headers: () => ({ 'Cache-Control': 'no-store' }),
  component: Dashboard,
})

function Dashboard() {
  const pathname = useRouterState({ select: state => state.location.pathname.replace(/\/$/, '') })
  const settings = pathname === '/dashboard/settings'
  const [menuReady, setMenuReady] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menu = useRef<HTMLButtonElement>(null)
  const navId = useId()
  useEffect(() => setMenuReady(true), [])

  function closeMenu() {
    if (!menuOpen) return
    setMenuOpen(false)
    menu.current?.focus()
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <header className="border-b border-border bg-background px-4 md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:overflow-y-auto md:border-e md:border-b-0 md:px-5" onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) {
          event.preventDefault()
          closeMenu()
        }
      }}>
        <div className="flex min-h-16 items-center justify-between gap-2 md:min-h-24">
          <Link to="/dashboard" search={{}} activeOptions={{ exact: true }} onClick={closeMenu} className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <Wordmark />
          </Link>
          <Button ref={menu} type="button" variant="outline" className="md:hidden" disabled={!menuReady} aria-expanded={menuOpen}
            aria-controls={navId} onClick={() => setMenuOpen(open => !open)}>{menuOpen ? 'Close menu' : 'Menu'}</Button>
        </div>
        <div id={navId} className={(menuOpen ? 'flex' : 'hidden') + ' flex-1 flex-col gap-4 pb-4 md:flex md:pb-6'}>
          <nav aria-label="Speaker navigation" className="grid gap-1">
            <Link to="/dashboard" search={{}} activeOptions={{ exact: true, includeSearch: false }} onClick={closeMenu} className="speaker-nav-link"
              aria-current={settings ? undefined : pathname === '/dashboard' ? 'page' : 'location'}>Sessions</Link>
            <Link to="/dashboard/settings" onClick={closeMenu} className="speaker-nav-link"
              aria-current={settings ? 'page' : undefined}>Account settings</Link>
          </nav>
          <form action="/sign-out" method="post" onSubmit={clearAnalyticsOnSignOut} className="border-t border-border pt-4 md:mt-auto">
            <Button type="submit" variant="outline" className="w-full md:justify-start">Sign out</Button>
          </form>
        </div>
      </header>
      <div className="min-w-0">
        <main className="page-width py-6 sm:py-10">
          <Outlet />
        </main>
        <footer className="page-width pb-6">
          <ProductAnalytics />
        </footer>
      </div>
    </div>
  )
}
