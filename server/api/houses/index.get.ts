import { fetchHousesCatalog } from '../../utils/catalog'
import { useNeonData } from '../../utils/flags'

export default defineEventHandler(async (event) => {
  if (!useNeonData()) {
    throw createError({ statusCode: 404, statusMessage: 'Neon data desactivado' })
  }

  const query = getQuery(event)
  const publishedOnly = query.published !== 'false'
  const id = query.id ? String(query.id) : undefined
  const slug = query.slug ? String(query.slug) : undefined

  return await fetchHousesCatalog({ publishedOnly, id, slug })
})
