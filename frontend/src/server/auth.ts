import { createServerFn } from '@tanstack/react-start'
import { getAuth } from '@workos/authkit-tanstack-react-start'

export const isSignedIn = createServerFn({ method: 'GET' }).handler(async () => {
  const { user } = await getAuth()
  return Boolean(user)
})
