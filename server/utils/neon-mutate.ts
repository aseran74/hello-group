import { getDb } from './db'

const ALLOWED_TABLES = new Set([
  'houses',
  'house_images',
  'rooms',
  'room_images',
  'apartments',
  'apartment_images',
  'faqs',
])

const ALLOWED_MATCH = new Set([
  'id',
  'house_id',
  'room_id',
  'apartment_id',
  'slug',
])

type MutateInput = {
  table: string
  op: 'insert' | 'update' | 'delete'
  values?: Record<string, unknown> | Record<string, unknown>[]
  match?: { column: string; value: string | number | boolean }
}

function assertTable(table: string) {
  if (!ALLOWED_TABLES.has(table)) {
    throw createError({ statusCode: 400, statusMessage: `Tabla no permitida: ${table}` })
  }
}

function quoteIdent(name: string) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) {
    throw createError({ statusCode: 400, statusMessage: `Identificador no válido: ${name}` })
  }
  return `"${name}"`
}

export async function neonMutate(input: MutateInput) {
  assertTable(input.table)
  const sql = getDb()
  const table = quoteIdent(input.table)

  if (input.op === 'insert') {
    if (!input.values) {
      throw createError({ statusCode: 400, statusMessage: 'Falta values para insert' })
    }
    const rows = Array.isArray(input.values) ? input.values : [input.values]
    const out: Record<string, unknown>[] = []
    for (const row of rows) {
      const keys = Object.keys(row)
      if (!keys.length) continue
      const cols = keys.map(quoteIdent).join(', ')
      const rawValues = keys.map((k) => row[k])
      const placeholders = rawValues.map((v, i) => placeholderFor(v, i + 1)).join(', ')
      const values = rawValues.map(serializeValue)
      const result = await sql.query(
        `insert into ${table} (${cols}) values (${placeholders}) returning *`,
        values,
      )
      if (result?.[0]) out.push(result[0] as Record<string, unknown>)
    }
    return out
  }

  if (!input.match?.column || input.match.value === undefined || input.match.value === null) {
    throw createError({ statusCode: 400, statusMessage: 'Falta match.column/value' })
  }
  if (!ALLOWED_MATCH.has(input.match.column)) {
    throw createError({ statusCode: 400, statusMessage: `Match column no permitida: ${input.match.column}` })
  }

  const matchCol = quoteIdent(input.match.column)

  if (input.op === 'update') {
    if (!input.values || Array.isArray(input.values)) {
      throw createError({ statusCode: 400, statusMessage: 'values debe ser un objeto para update' })
    }
    const keys = Object.keys(input.values)
    if (!keys.length) {
      throw createError({ statusCode: 400, statusMessage: 'values vacío' })
    }
    const rawValues = keys.map((k) => input.values![k as keyof typeof input.values])
    const sets = keys.map((k, i) => `${quoteIdent(k)} = ${placeholderFor(rawValues[i], i + 1)}`).join(', ')
    const values = rawValues.map(serializeValue)
    values.push(input.match.value)
    const result = await sql.query(
      `update ${table} set ${sets} where ${matchCol} = $${keys.length + 1} returning *`,
      values,
    )
    return (result || []) as Record<string, unknown>[]
  }

  const result = await sql.query(
    `delete from ${table} where ${matchCol} = $1 returning *`,
    [input.match.value],
  )
  return (result || []) as Record<string, unknown>[]
}

function isJsonLike(value: unknown) {
  return value !== null && typeof value === 'object' && !(value instanceof Date) && !Array.isArray(value)
}

function isPlainArray(value: unknown) {
  return Array.isArray(value)
}

function serializeValue(value: unknown) {
  if (value === undefined) return null
  if (isJsonLike(value) || (isPlainArray(value) && (value as unknown[]).some((item) => typeof item === 'object'))) {
    return JSON.stringify(value)
  }
  return value
}

function placeholderFor(value: unknown, index: number) {
  if (isJsonLike(value) || (isPlainArray(value) && (value as unknown[]).some((item) => typeof item === 'object'))) {
    return `$${index}::jsonb`
  }
  return `$${index}`
}
