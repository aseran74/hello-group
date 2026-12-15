import { createAdminClient } from '@insforge/sdk'

export function getInsforgeAdmin() {
  const config = useRuntimeConfig()
  const baseUrl = String(config.public.insforgeUrl || '')
  const apiKey = String(config.insforgeApiKey || '')
  if (!baseUrl || !apiKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'InsForge API key no configurada (INSFORGE_API_KEY)',
    })
  }
  return createAdminClient({ baseUrl, apiKey })
}
