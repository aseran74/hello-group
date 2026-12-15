export function useNeonData() {
  const config = useRuntimeConfig()
  if (!hasDatabaseUrl()) return false
  return config.public.useNeonData === true || config.public.useNeonData === 'true'
}

export function useNeonAdmin() {
  const config = useRuntimeConfig()
  if (!hasDatabaseUrl()) return false
  return config.public.useNeonAdmin === true || config.public.useNeonAdmin === 'true'
}
