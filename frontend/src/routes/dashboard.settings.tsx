import { createFileRoute, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getAuth } from '@workos/authkit-tanstack-react-start'
import { DashboardHeading, DashboardLoading } from '../components/dashboard-heading'

const getAccount = createServerFn({ method: 'GET' }).handler(async () => {
  const { user } = await getAuth()
  if (!user) throw redirect({ href: '/sign-in' })
  return { email: user.email, name: [user.firstName, user.lastName].filter(Boolean).join(' ') }
})

export const Route = createFileRoute('/dashboard/settings')({
  head: () => ({ meta: [{ title: 'Account settings | ExitSlide' }] }),
  loader: () => getAccount(),
  pendingComponent: DashboardLoading,
  component: AccountSettings,
})

function AccountSettings() {
  const { email, name } = Route.useLoaderData()

  return (
    <div className="grid max-w-2xl gap-5 sm:gap-7">
      <DashboardHeading title="Account settings" />
      <section className="surface grid gap-4 p-4 sm:p-6" aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="text-xl font-semibold tracking-tight">Profile</h2>
        <dl className="grid gap-4">
          {name && <div className="grid gap-1">
            <dt className="text-sm font-medium text-slate-600">Name</dt>
            <dd className="[overflow-wrap:anywhere]">{name}</dd>
          </div>}
          <div className="grid gap-1">
            <dt className="text-sm font-medium text-slate-600">Sign-in email</dt>
            <dd className="[overflow-wrap:anywhere]">{email}</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}
