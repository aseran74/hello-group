import { neon } from '@neondatabase/serverless'

let sql: ReturnType<typeof neon> | null = null

export function hasDatabaseUrl() {
  return Boolean(useRuntimeConfig().databaseUrl || process.env.DATABASE_URL)
}

export function getDb() {
  const url = String(useRuntimeConfig().databaseUrl || process.env.DATABASE_URL || '')
  if (!url) {
    throw createError({ statusCode: 500, statusMessage: 'DATABASE_URL no configurada' })
  }
  if (!sql) sql = neon(url)
  return sql
}
