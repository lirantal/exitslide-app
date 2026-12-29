import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { SessionForm } from '../components/session-form'
import { createSession } from '../server/sessions'
import { serverAnalyticsContext } from '../analytics/product-analytics'
import { DashboardHeading } from '../components/dashboard-heading'

export const Route = createFileRoute('/dashboard/new')({
  head: () => ({ meta: [{ title: 'New Session | ExitSlide' }] }),
  component: NewSession,
})

function NewSession() {
  const create = useServerFn(createSession)
  const router = useRouter()

  return (
    <section className="grid max-w-2xl gap-5 sm:gap-7">
      <Link to="/dashboard" search={{}} className="app-link justify-self-start text-sm">All sessions</Link>
      <DashboardHeading title="New Session" description="Add a title and a slide URL to create a link you can share with your audience." />
      <div className="surface grid w-full gap-5 p-4 sm:p-6">
        <SessionForm label="Publish Session" onSave={async input => {
          const result = await create({ data: { ...input, analytics: serverAnalyticsContext() } })
          if (!result.ok) return result.message
          await router.invalidate()
          await router.navigate({ to: '/dashboard/$sessionId', params: { sessionId: result.data.id }, search: {} })
        }} />
      </div>
    </section>
  )
}
