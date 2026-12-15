import bcrypt from 'bcryptjs'
import { createClient } from '@insforge/sdk'
import {
  clearAuthCookies,
  setAuthCookies,
} from '../../../utils/admin-auth-cookies'
import { getDb } from '../../../utils/db'
import { useNeonAdmin } from '../../../utils/flags'

type LoginBody = {
  email?: string
  password?: string
}

export default defineEventHandler(async (event) => {
  const body = await readBody<LoginBody>(event)
  const email = body?.email?.trim().toLowerCase()
  const password = body?.password

  if (!email || !password) {
    throw createError({ statusCode: 400, statusMessage: 'Email y contraseña son obligatorios' })
  }

  if (useNeonAdmin()) {
    const sql = getDb()
    const rows = await sql`
      select id, email, password_hash, name
      from admin_users
      where email = ${email}
      limit 1
    `
    const row = rows[0] as
      | { id: string; email: string; password_hash: string; name: string }
      | undefined

    if (!row) {
      throw createError({ statusCode: 401, statusMessage: 'No se pudo iniciar sesión' })
    }

    const ok = await bcrypt.compare(password, row.password_hash)
    if (!ok) {
      throw createError({ statusCode: 401, statusMessage: 'No se pudo iniciar sesión' })
    }

    await sql`
      update admin_users
      set last_login_at = now()
      where id = ${row.id}
    `

    const user = { id: row.id, email: row.email, name: row.name }
    await setUserSession(event, { user })
    clearAuthCookies(event)

    return {
      user,
      accessToken: null,
      provider: 'neon',
    }
  }

  const config = useRuntimeConfig()
  const baseUrl = String(config.public.insforgeUrl || '')
  const anonKey = String(config.public.insforgeAnonKey || '')

  if (!baseUrl || !anonKey) {
    throw createError({ statusCode: 500, statusMessage: 'InsForge no está configurado' })
  }

  const client = createClient({ baseUrl, anonKey, isServerMode: true })
  const { data, error } = await client.auth.signInWithPassword({ email, password })

  if (error || !data?.accessToken || !data?.user) {
    clearAuthCookies(event)
    throw createError({
      statusCode: error?.statusCode || 401,
      statusMessage: error?.message || 'No se pudo iniciar sesión',
    })
  }

  setAuthCookies(event, {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken ?? null,
  })

  return {
    user: data.user,
    accessToken: data.accessToken,
    provider: 'insforge',
  }
})
