import type { ReactNode } from 'react'

export function DashboardHeading({ title, description, action }: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-xl text-slate-600">{description}</p>}
      </div>
      {action}
    </header>
  )
}

export function DashboardLoading() {
  return <p role="status" className="surface px-4 py-5 text-slate-600 sm:px-6">Loading…</p>
}
