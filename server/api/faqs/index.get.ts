import { fetchFaqsCatalog } from '../../utils/catalog'
import { useNeonData } from '../../utils/flags'

export default defineEventHandler(async (event) => {
  if (!useNeonData()) {
    throw createError({ statusCode: 404, statusMessage: 'Neon data desactivado' })
  }

  const query = getQuery(event)
  const publishedOnly = query.published !== 'false'
  const id = query.id ? String(query.id) : undefined

  return await fetchFaqsCatalog({ publishedOnly, id })
})
