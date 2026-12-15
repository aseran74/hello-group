export function useNeonDataFlag() {
  const config = useRuntimeConfig()
  return config.public.useNeonData === true || config.public.useNeonData === 'true'
}

export function useNeonAdminFlag() {
  const config = useRuntimeConfig()
  return config.public.useNeonAdmin === true || config.public.useNeonAdmin === 'true'
}

/** Backend de datos/admin listo (Neon o InsForge). */
export function hasBackendConfig() {
  return useNeonDataFlag() || useNeonAdminFlag() || hasInsforgeConfig()
}
