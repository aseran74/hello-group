function flagEnabled(value: unknown, defaultWhenDb: boolean) {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return defaultWhenDb
}

/** Neon catalog/API: on when DATABASE_URL exists, unless explicitly disabled. */
export function useNeonData() {
  const config = useRuntimeConfig()
  if (!hasDatabaseUrl()) return false
  return flagEnabled(config.public.useNeonData, true)
}

/** Neon admin sessions: only when explicitly enabled. */
export function useNeonAdmin() {
  const config = useRuntimeConfig()
  if (!hasDatabaseUrl()) return false
  return flagEnabled(config.public.useNeonAdmin, false)
}
