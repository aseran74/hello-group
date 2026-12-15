import { ACCESS_COOKIE } from './admin-auth-cookies'
import { createClient } from '@insforge/sdk'
import { useNeonAdmin } from './flags'

export type AdminIdentity = {
  id: string
  email?: string
  name?: string
}

/** Valida sesión admin (Neon nuxt-auth-utils o InsForge JWT). */
export async function requireAdminUser(event: Parameters<typeof getHeader>[0]): Promise<{ user: AdminIdentity }> {
  if (useNeonAdmin()) {
    const session = await requireUserSession(event)
    const user = session.user as AdminIdentity | undefined
    if (!user?.id) {
      throw createError({ statusCode: 401, statusMessage: 'Sesión caducada. Vuelve a iniciar sesión.' })
    }
    return { user }
  }

  const config = useRuntimeConfig()
  const baseUrl = String(config.public.insforgeUrl || '')
  const anonKey = String(config.public.insforgeAnonKey || '')
  if (!baseUrl || !anonKey) {
    throw createError({ statusCode: 500, statusMessage: 'InsForge no configurado' })
  }

  const authHeader = getHeader(event, 'authorization') || ''
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim()
  const cookieToken = getCookie(event, ACCESS_COOKIE) || ''
  const accessToken = bearer || cookieToken

  if (!accessToken) {
    throw createError({ statusCode: 401, statusMessage: 'Sesión caducada. Vuelve a iniciar sesión.' })
  }

  const client = createClient({ baseUrl, anonKey, accessToken })
  const { data, error } = await client.auth.getCurrentUser()
  if (error || !data?.user) {
    throw createError({ statusCode: 401, statusMessage: 'Sesión no válida. Vuelve a iniciar sesión.' })
  }
  return {
    user: {
      id: String(data.user.id),
      email: data.user.email,
      name: data.user.profile?.name || undefined,
    },
  }
}
