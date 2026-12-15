import { SEED_FAQS } from '~/data/seed-faqs'
import type { Faq, FaqForm, LocalizedFaq } from '~/types/faq'

function normalizeShortcuts(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

export function normalizeFaq(row: Record<string, unknown>): Faq {
  return {
    id: String(row.id),
    slug: String(row.slug ?? ''),
    title_es: String(row.title_es ?? ''),
    title_en: String(row.title_en ?? ''),
    message_es: String(row.message_es ?? ''),
    message_en: String(row.message_en ?? ''),
    shortcuts: normalizeShortcuts(row.shortcuts),
    sort_order: Number(row.sort_order ?? 0),
    published: row.published !== false,
    created_at: row.created_at ? String(row.created_at) : undefined,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  }
}

export function localizeFaq(faq: Faq, locale: string): LocalizedFaq {
  const isEn = locale.startsWith('en')
  return {
    id: faq.id,
    slug: faq.slug,
    title: isEn ? faq.title_en || faq.title_es : faq.title_es,
    message: isEn ? faq.message_en || faq.message_es : faq.message_es,
    shortcuts: faq.shortcuts,
    sort_order: faq.sort_order,
  }
}

export function parseShortcutsText(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function faqToForm(faq: Faq): FaqForm {
  return {
    slug: faq.slug,
    title_es: faq.title_es,
    title_en: faq.title_en,
    message_es: faq.message_es,
    message_en: faq.message_en,
    shortcutsText: faq.shortcuts.join(', '),
    sort_order: faq.sort_order,
    published: faq.published,
  }
}

export function emptyFaqForm(): FaqForm {
  return {
    slug: '',
    title_es: '',
    title_en: '',
    message_es: '',
    message_en: '',
    shortcutsText: '',
    sort_order: 200,
    published: true,
  }
}

function formPayload(form: FaqForm) {
  return {
    slug: form.slug.trim().toLowerCase().replace(/\s+/g, '-'),
    title_es: form.title_es.trim(),
    title_en: form.title_en.trim(),
    message_es: form.message_es.trim(),
    message_en: form.message_en.trim(),
    shortcuts: parseShortcutsText(form.shortcutsText),
    sort_order: Number(form.sort_order) || 0,
    published: Boolean(form.published),
  }
}

export function useFaqs() {
  const { locale } = useI18n()
  const saving = ref(false)
  const message = ref<string | null>(null)
  const error = ref<string | null>(null)

  async function fetchFromNeon(opts: { publishedOnly?: boolean; id?: string } = {}) {
    try {
      const rows = await $fetch<Record<string, unknown>[]>('/api/faqs', {
        query: {
          published: opts.publishedOnly === false ? 'false' : 'true',
          id: opts.id || undefined,
        },
      })
      if (!Array.isArray(rows)) return null
      return rows.map(normalizeFaq)
    }
    catch {
      return null
    }
  }

  async function fetchFromInsforge(opts: { publishedOnly?: boolean; id?: string } = {}) {
    if (!hasInsforgeConfig()) return null

    try {
      const client = useInsforge()
      let query = client.database.from('faqs').select('*')
      if (opts.id) query = query.eq('id', opts.id)
      if (opts.publishedOnly) query = query.eq('published', true)

      const { data, error: err } = await query.order('sort_order', { ascending: true })
      if (err || !data) return null
      return (data as Record<string, unknown>[]).map(normalizeFaq)
    }
    catch {
      return null
    }
  }

  async function fetchRemote(opts: { publishedOnly?: boolean; id?: string } = {}) {
    const neon = await fetchFromNeon(opts)
    if (neon !== null) return neon
    return fetchFromInsforge(opts)
  }

  async function fetchFaqs(opts: { publishedOnly?: boolean } = {}) {
    const publishedOnly = opts.publishedOnly ?? true
    const remote = await fetchRemote({ publishedOnly })
    const list = remote ?? SEED_FAQS.filter((faq) => (publishedOnly ? faq.published : true))
    return list
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((faq) => localizeFaq(faq, locale.value))
  }

  async function fetchRawFaqs() {
    const remote = await fetchRemote({ publishedOnly: false })
    if (remote) return remote.slice().sort((a, b) => a.sort_order - b.sort_order)
    return SEED_FAQS.slice().sort((a, b) => a.sort_order - b.sort_order)
  }

  async function fetchRawFaq(id: string) {
    const remote = await fetchRemote({ id, publishedOnly: false })
    if (remote?.[0]) return remote[0]
    return SEED_FAQS.find((faq) => faq.id === id) || null
  }

  async function saveFaq(id: string | null, form: FaqForm) {
    saving.value = true
    message.value = null
    error.value = null
    try {
      const payload = formPayload(form)
      if (!payload.slug || !payload.title_es || !payload.message_es) {
        error.value = 'Slug, título (ES) y mensaje (ES) son obligatorios'
        return null
      }

      const { adminInsert, adminUpdate } = useAdminMutate()
      if (id) {
        const rows = await adminUpdate('faqs', payload, { column: 'id', value: id })
        if (!rows[0]) {
          error.value = 'Error al guardar'
          return null
        }
        message.value = 'Guardado'
        return normalizeFaq(rows[0] as Record<string, unknown>)
      }

      const rows = await adminInsert('faqs', [payload])
      if (!rows[0]) {
        error.value = 'Error al crear'
        return null
      }
      message.value = 'Creada'
      return normalizeFaq(rows[0] as Record<string, unknown>)
    }
    catch (e: unknown) {
      const err = e as { message?: string }
      error.value = err.message || 'Error al guardar'
      return null
    }
    finally {
      saving.value = false
    }
  }

  async function togglePublished(faq: Faq) {
    error.value = null
    try {
      const { adminUpdate } = useAdminMutate()
      const rows = await adminUpdate('faqs', { published: !faq.published }, { column: 'id', value: faq.id })
      if (!rows[0]) {
        error.value = 'No se pudo actualizar'
        return null
      }
      return normalizeFaq(rows[0] as Record<string, unknown>)
    }
    catch (e: unknown) {
      const err = e as { message?: string }
      error.value = err.message || 'No se pudo actualizar'
      return null
    }
  }

  async function deleteFaq(id: string) {
    error.value = null
    try {
      const { adminDelete } = useAdminMutate()
      await adminDelete('faqs', { column: 'id', value: id })
      return true
    }
    catch (e: unknown) {
      const err = e as { message?: string }
      error.value = err.message || 'No se pudo eliminar'
      return false
    }
  }

  return {
    saving,
    message,
    error,
    fetchFaqs,
    fetchRawFaqs,
    fetchRawFaq,
    saveFaq,
    togglePublished,
    deleteFaq,
    faqToForm,
    emptyFaqForm,
    hasInsforgeConfig,
    hasBackendConfig,
  }
}
