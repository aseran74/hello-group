import { clearAuthCookies } from '../../../utils/admin-auth-cookies'
import { useNeonAdmin } from '../../../utils/flags'

export default defineEventHandler(async (event) => {
  if (useNeonAdmin()) {
    await clearUserSession(event)
  }
  clearAuthCookies(event)
  return { ok: true }
})
