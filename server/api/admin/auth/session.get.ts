import { createClient } from '@insforge/sdk'
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  clearAuthCookies,
  setAuthCookies,
} from '../../../utils/admin-auth-cookies'
import { useNeonAdmin } from '../../../utils/flags'

export default defineEventHandler(async (event) => {
  if (useNeonAdmin()) {
    const session = await getUserSession(event)
    const user = session.user
      ? {
          id: String((session.user as { id: string }).id),
          email: (session.user as { email?: string }).email,
          profile: { name: (session.user as { name?: string }).name || null },
        }
      : null
    return { user, accessToken: null, provider: 'neon' }
  }

  const config = useRuntimeConfig()
  const baseUrl = String(config.public.insforgeUrl || '')
  const anonKey = String(config.public.insforgeAnonKey || '')

  if (!baseUrl || !anonKey) {
    return { user: null, accessToken: null, provider: 'insforge' }
  }

  let accessToken = getCookie(event, ACCESS_COOKIE) || null
  const refreshToken = getCookie(event, REFRESH_COOKIE) || null

  if (!accessToken && !refreshToken) {
    return { user: null, accessToken: null, provider: 'insforge' }
  }

  const client = createClient({
    baseUrl,
    anonKey,
    isServerMode: true,
    accessToken: accessToken || undefined,
  })

  if (!accessToken && refreshToken) {
    const refreshed = await client.auth.refreshSession({ refreshToken })
    if (refreshed.error || !refreshed.data?.accessToken) {
      clearAuthCookies(event)
      return { user: null, accessToken: null, provider: 'insforge' }
    }
    accessToken = refreshed.data.accessToken
    setAuthCookies(event, {
      accessToken,
      refreshToken: refreshed.data.refreshToken || refreshToken,
    })
    client.setAccessToken(accessToken)
  }

  const { data, error } = await client.auth.getCurrentUser()

  if (error || !data?.user) {
    if (refreshToken) {
      const refreshed = await client.auth.refreshSession({ refreshToken })
      if (!refreshed.error && refreshed.data?.accessToken) {
        accessToken = refreshed.data.accessToken
        setAuthCookies(event, {
          accessToken,
          refreshToken: refreshed.data.refreshToken || refreshToken,
        })
        client.setAccessToken(accessToken)
        const again = await client.auth.getCurrentUser()
        if (again.data?.user) {
          return { user: again.data.user, accessToken, provider: 'insforge' }
        }
      }
    }
    clearAuthCookies(event)
    return { user: null, accessToken: null, provider: 'insforge' }
  }

  return { user: data.user, accessToken, provider: 'insforge' }
})
