import { sessionMessageLimit, sessionWithMessageInputSchema, type SessionWithMessageInput } from '@exitslide/contracts'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from './ui/button'

type SessionField = keyof SessionWithMessageInput

export function SessionForm({
  initial = { title: '', slideUrl: '' },
  label,
  onSave,
}: {
  initial?: SessionWithMessageInput
  label: string
  onSave(input: SessionWithMessageInput): Promise<string | undefined>
}) {
  const fieldId = useId()
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<SessionField, string>>>({})
  const fieldToFocus = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)

  useEffect(() => setReady(true), [])
  useEffect(() => {
    fieldToFocus.current?.focus()
    fieldToFocus.current = null
  }, [fieldErrors])

  function clearFieldError(field: SessionField, event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (fieldErrors[field] && sessionWithMessageInputSchema.shape[field].safeParse(event.currentTarget.value).success) {
      setFieldErrors(errors => ({ ...errors, [field]: undefined }))
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || pending) return
    const fields = new FormData(event.currentTarget)
    const input = sessionWithMessageInputSchema.safeParse({
      title: fields.get('title'),
      slideUrl: fields.get('slideUrl'),
      message: fields.get('message'),
    })
    setSaved(false)
    setMessage('')
    if (!input.success) {
      const title = input.error.issues.find(issue => issue.path[0] === 'title')?.message
      const slideUrl = input.error.issues.some(issue => issue.path[0] === 'slideUrl')
        ? 'Enter a valid HTTPS slide URL without embedded credentials.'
        : undefined
      const message = input.error.issues.find(issue => issue.path[0] === 'message')?.message
      const firstInvalid = event.currentTarget.elements.namedItem(title ? 'title' : slideUrl ? 'slideUrl' : 'message')
      if (firstInvalid instanceof HTMLInputElement || firstInvalid instanceof HTMLTextAreaElement) fieldToFocus.current = firstInvalid
      setFieldErrors({ title, slideUrl, message })
      return
    }

    setFieldErrors({})
    setPending(true)
    try {
      const error = await onSave(input.data)
      if (error) setMessage(error)
      else setSaved(true)
    } catch {
      setMessage('Couldn’t save the Session. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form method="post" onSubmit={submit} className="grid gap-4">
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={fieldId + '-title'} className="font-medium">Session title</label>
        <input id={fieldId + '-title'} name="title" required maxLength={160} defaultValue={initial.title}
          aria-invalid={fieldErrors.title ? true : undefined}
          aria-describedby={fieldErrors.title ? fieldId + '-title-error' : undefined}
          onInput={event => clearFieldError('title', event)} />
        {fieldErrors.title && <p id={fieldId + '-title-error'} className="text-red-700">{fieldErrors.title}</p>}
      </div>
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={fieldId + '-url'} className="font-medium">Slide URL</label>
        <input id={fieldId + '-url'} name="slideUrl" type="url" required maxLength={2048}
          placeholder="https://…" defaultValue={initial.slideUrl} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-invalid={fieldErrors.slideUrl ? true : undefined}
          aria-describedby={fieldErrors.slideUrl ? fieldId + '-url-error' : undefined}
          onInput={event => clearFieldError('slideUrl', event)} />
        {fieldErrors.slideUrl && <p id={fieldId + '-url-error'} className="text-red-700">{fieldErrors.slideUrl}</p>}
      </div>
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={fieldId + '-message'} className="font-medium">Public message (optional)</label>
        <p id={fieldId + '-message-help'} className="text-slate-600">Up to 1,500 characters. Any message or contact details you add are visible to everyone with the session link.</p>
        <textarea id={fieldId + '-message'} name="message" rows={4} maxLength={sessionMessageLimit}
          defaultValue={initial.message ?? ''}
          aria-invalid={fieldErrors.message ? true : undefined}
          aria-describedby={fieldId + '-message-help' + (fieldErrors.message ? ' ' + fieldId + '-message-error' : '')}
          onInput={event => clearFieldError('message', event)} />
        {fieldErrors.message && <p id={fieldId + '-message-error'} className="text-red-700">{fieldErrors.message}</p>}
      </div>
      <div><Button type="submit" disabled={!ready || pending}>{pending ? 'Saving…' : label}</Button></div>
      {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
      {saved && <p role="status" className="text-sm text-slate-600">Changes saved.</p>}
    </form>
  )
}
