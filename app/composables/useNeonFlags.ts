export function useNeonDataFlag() {
  const config = useRuntimeConfig()
  const v = config.public.useNeonData
  if (v === false || v === 'false') return false
  if (v === true || v === 'true') return true
  // Empty = auto (server decides via DATABASE_URL). Treat as available for UI.
  return true
}

export function useNeonAdminFlag() {
  const config = useRuntimeConfig()
  return config.public.useNeonAdmin === true || config.public.useNeonAdmin === 'true'
}

/** Backend de datos/admin listo (Neon o InsForge). */
export function hasBackendConfig() {
  return useNeonDataFlag() || useNeonAdminFlag() || hasInsforgeConfig()
}
