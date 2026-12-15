/**
 * Extract a Neon-compatible SQL dump from the InsForge pg_dump text file.
 * Does NOT execute SQL. Excludes auth, storage platform schemas, mesa_runs, secrets.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')
const srcPath = path.join(root, 'scripts', 'Hello Group (2)')
const outPath = path.join(root, 'database', '001_hello_group_neon.sql')

const TABLES = [
  'houses',
  'apartments',
  'rooms',
  'house_images',
  'apartment_images',
  'room_images',
  'faqs',
]
const tableSet = new Set(TABLES)
// FK-safe insert order
const INSERT_ORDER = [
  'houses',
  'faqs',
  'apartments',
  'rooms',
  'house_images',
  'apartment_images',
  'room_images',
]

const text = fs.readFileSync(srcPath, 'utf8')
const lines = text.split(/\r?\n/)

function extractFunctionSetUpdatedAt() {
  const start = lines.findIndex((l) => l.startsWith('CREATE FUNCTION public.set_updated_at'))
  if (start < 0) throw new Error('set_updated_at function not found')
  const out = []
  for (let i = start; i < lines.length; i++) {
    out.push(lines[i])
    if (lines[i].trim() === '$$;') break
  }
  return out.join('\n')
    .replace(/CREATE FUNCTION public\.set_updated_at/, 'CREATE OR REPLACE FUNCTION public.set_updated_at')
}

function extractCreateTables() {
  const creates = {}
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^CREATE TABLE public\.(\w+) \($/)
    if (!m || !tableSet.has(m[1])) continue
    const name = m[1]
    const block = [lines[i]]
    for (let j = i + 1; j < lines.length; j++) {
      block.push(lines[j])
      if (lines[j].trim() === ');') {
        creates[name] = block.join('\n')
          .replace(/^CREATE TABLE public\./, 'CREATE TABLE IF NOT EXISTS public.')
        i = j
        break
      }
    }
  }
  for (const t of TABLES) {
    if (!creates[t]) throw new Error(`Missing CREATE TABLE for ${t}`)
  }
  return creates
}

function extractCopyData() {
  const copies = {}
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^COPY public\.(\w+) \((.+)\) FROM stdin;$/)
    if (!m || !tableSet.has(m[1])) continue
    const name = m[1]
    const cols = m[2]
    const rows = []
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j] === '\\.') {
        i = j
        break
      }
      rows.push(lines[j])
    }
    copies[name] = { cols, rows }
  }
  for (const t of TABLES) {
    if (!copies[t]) throw new Error(`Missing COPY data for ${t}`)
  }
  return copies
}

function extractConstraintsAndIndexes() {
  const wanted = []
  const patterns = [
    /^ALTER TABLE ONLY public\.(houses|apartments|rooms|house_images|apartment_images|room_images|faqs)\b/,
    /^CREATE INDEX \w+ ON public\.(houses|apartments|rooms|house_images|apartment_images|room_images|faqs)\b/,
    /^CREATE UNIQUE INDEX \w+ ON public\.(houses|apartments|rooms|house_images|apartment_images|room_images|faqs)\b/,
    /^ALTER TABLE ONLY public\.(houses|apartments|rooms|house_images|apartment_images|room_images|faqs)[\s\S]*ADD CONSTRAINT/,
  ]

  // Capture ALTER TABLE ONLY ... ADD CONSTRAINT blocks (often 2-3 lines)
  for (let i = 0; i < lines.length; i++) {
    if (/^ALTER TABLE ONLY public\.(houses|apartments|rooms|house_images|apartment_images|room_images|faqs)\b/.test(lines[i])) {
      const block = [lines[i]]
      // include following indented/continuation lines until ';'
      if (!lines[i].includes(';')) {
        for (let j = i + 1; j < lines.length; j++) {
          block.push(lines[j])
          if (lines[j].includes(';')) {
            i = j
            break
          }
        }
      }
      const joined = block.join('\n')
      // skip OWNER TO
      if (/OWNER TO/.test(joined)) continue
      wanted.push(joined)
      continue
    }
    if (/^CREATE (UNIQUE )?INDEX \w+ ON public\.(houses|apartments|rooms|house_images|apartment_images|room_images|faqs)\b/.test(lines[i])) {
      wanted.push(lines[i].endsWith(';') ? lines[i] : (() => {
        const block = [lines[i]]
        for (let j = i + 1; j < lines.length; j++) {
          block.push(lines[j])
          if (lines[j].includes(';')) {
            i = j
            break
          }
        }
        return block.join('\n')
      })())
    }
  }

  // Triggers for updated_at
  for (let i = 0; i < lines.length; i++) {
    if (/^CREATE TRIGGER \w+.*ON public\.(houses|apartments|rooms|faqs)\b/.test(lines[i])
      || (/^CREATE TRIGGER /.test(lines[i]) && /public\.(houses|apartments|rooms|faqs)/.test(lines[i]))) {
      const block = [lines[i]]
      if (!lines[i].includes(';')) {
        for (let j = i + 1; j < lines.length; j++) {
          block.push(lines[j])
          if (lines[j].includes(';')) {
            i = j
            break
          }
        }
      }
      wanted.push(block.join('\n'))
    }
  }

  // Also match multi-line CREATE TRIGGER after CREATE TRIGGER name
  for (let i = 0; i < lines.length; i++) {
    if (!/^CREATE TRIGGER /.test(lines[i])) continue
    const block = [lines[i]]
    let j = i
    if (!lines[i].includes(';')) {
      for (j = i + 1; j < lines.length; j++) {
        block.push(lines[j])
        if (lines[j].includes(';')) break
      }
    }
    const joined = block.join('\n')
    if (/ON public\.(houses|apartments|rooms|faqs)\b/.test(joined) && /set_updated_at/.test(joined)) {
      wanted.push(joined.replace(/^CREATE TRIGGER /, 'DROP TRIGGER IF EXISTS ' + joined.match(/^CREATE TRIGGER (\S+)/)?.[1] + ' ON ' + (joined.match(/ON public\.\w+/)?.[0].replace('ON ', '')) + ';\nCREATE TRIGGER '))
      // simpler: emit DROP + CREATE separately below
    }
    i = j
  }

  return wanted
}

function extractTriggersClean() {
  const triggers = []
  for (let i = 0; i < lines.length; i++) {
    if (!/^CREATE TRIGGER /.test(lines[i])) continue
    const block = [lines[i]]
    let j = i
    if (!lines[i].includes(';')) {
      for (j = i + 1; j < lines.length; j++) {
        block.push(lines[j])
        if (lines[j].includes(';')) break
      }
    }
    const joined = block.join('\n')
    const m = joined.match(/CREATE TRIGGER (\S+)[\s\S]*ON public\.(houses|apartments|rooms|faqs)\b/)
    if (m && /EXECUTE FUNCTION public\.set_updated_at|EXECUTE PROCEDURE public\.set_updated_at/.test(joined)) {
      const name = m[1]
      const table = m[2]
      triggers.push({ name, table, sql: joined.replace(/EXECUTE PROCEDURE/, 'EXECUTE FUNCTION') })
    }
    i = j
  }
  return triggers
}

function unescapeCopyField(field) {
  if (field === '\\N') return null
  let out = ''
  for (let i = 0; i < field.length; i++) {
    if (field[i] === '\\' && i + 1 < field.length) {
      const n = field[i + 1]
      const map = { '\\': '\\', t: '\t', n: '\n', r: '\r', b: '\b', f: '\f' }
      out += map[n] ?? n
      i++
      continue
    }
    out += field[i]
  }
  return out
}

/** Split one COPY text row. Fields are tab-separated; \\N is null. */
function splitCopyRow(rowLine) {
  return rowLine.split('\t').map(unescapeCopyField)
}

function sqlLiteral(value) {
  if (value === null) return 'NULL'
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  // COPY booleans are t/f
  if (value === 't') return 'TRUE'
  if (value === 'f') return 'FALSE'
  const s = String(value)
  return `'${s.replace(/'/g, "''")}'`
}

function buildInserts(copies) {
  const parts = []
  for (const table of INSERT_ORDER) {
    const { cols, rows } = copies[table]
    const colList = cols.split(', ').map((c) => c.trim())
    parts.push(`-- Data: public.${table} (${rows.length} rows)`)
    for (const row of rows) {
      const values = splitCopyRow(row)
      if (values.length !== colList.length) {
        throw new Error(`Column mismatch in ${table}: expected ${colList.length}, got ${values.length}`)
      }
      // Cast jsonb columns
      const rendered = values.map((v, idx) => {
        const col = colList[idx]
        if (v === null) return 'NULL'
        if (col === 'amenities' || col === 'activities' || col === 'reports') {
          return `${sqlLiteral(v)}::jsonb`
        }
        if (col === 'shortcuts') {
          // text[] already looks like {a,b} from COPY — use explicit cast
          return `${sqlLiteral(v)}::text[]`
        }
        if (v === 't' || v === 'f') return v === 't' ? 'TRUE' : 'FALSE'
        return sqlLiteral(v)
      })
      parts.push(
        `INSERT INTO public.${table} (${colList.join(', ')}) VALUES (${rendered.join(', ')});`,
      )
    }
    parts.push('')
  }
  return parts.join('\n')
}

const creates = extractCreateTables()
const copies = extractCopyData()
const triggers = extractTriggersClean()
const fn = extractFunctionSetUpdatedAt()

// Collect PK/FK/unique constraints from dump more carefully
const constraintBlocks = []
for (let i = 0; i < lines.length; i++) {
  if (!/^ALTER TABLE ONLY public\./.test(lines[i])) continue
  const table = lines[i].match(/^ALTER TABLE ONLY public\.(\w+)/)?.[1]
  if (!tableSet.has(table)) continue
  const block = [lines[i]]
  let j = i
  if (!lines[i].includes(';')) {
    for (j = i + 1; j < lines.length; j++) {
      block.push(lines[j])
      if (lines[j].includes(';')) break
    }
  }
  const joined = block.join('\n')
  if (/OWNER TO/.test(joined)) {
    i = j
    continue
  }
  if (/ADD CONSTRAINT/.test(joined)) {
    // Make idempotent-ish: wrap with DO block checking? Use plain ADD and rely on empty DB.
    constraintBlocks.push(joined)
  }
  i = j
}

const indexBlocks = []
for (let i = 0; i < lines.length; i++) {
  if (!/^CREATE (UNIQUE )?INDEX /.test(lines[i])) continue
  const block = [lines[i]]
  let j = i
  if (!lines[i].includes(';')) {
    for (j = i + 1; j < lines.length; j++) {
      block.push(lines[j])
      if (lines[j].includes(';')) break
    }
  }
  const joined = block.join('\n')
  if (/ON public\.(houses|apartments|rooms|house_images|apartment_images|room_images|faqs)\b/.test(joined)) {
    indexBlocks.push(joined.replace(/^CREATE (UNIQUE )?INDEX /, 'CREATE $1INDEX IF NOT EXISTS '))
  }
  i = j
}

const counts = Object.fromEntries(TABLES.map((t) => [t, copies[t].rows.length]))
const total = TABLES.reduce((s, t) => s + counts[t], 0)

const sql = []
sql.push(`-- Hello Group → Neon PostgreSQL`)
sql.push(`-- Generated from InsForge dump "scripts/Hello Group (2)" (schema+data only).`)
sql.push(`-- Excludes: InsForge platform schemas, auth credentials, storage secrets, mesa_runs.`)
sql.push(`-- Expected rows: ${total}`)
sql.push(`-- Counts: ${JSON.stringify(counts)}`)
sql.push('')
sql.push('BEGIN;')
sql.push('')
sql.push('CREATE EXTENSION IF NOT EXISTS pgcrypto;')
sql.push('')
sql.push(fn)
sql.push('')

for (const t of INSERT_ORDER.filter((x) => ['houses', 'faqs', 'apartments', 'rooms'].includes(x)).concat(
  ['house_images', 'apartment_images', 'room_images'],
)) {
  // dedupe order already in INSERT_ORDER
}
for (const t of ['houses', 'faqs', 'apartments', 'rooms', 'house_images', 'apartment_images', 'room_images']) {
  sql.push(creates[t])
  sql.push('')
}

sql.push('-- Primary keys, unique, foreign keys')
for (const c of constraintBlocks) sql.push(c)
sql.push('')

sql.push('-- Indexes')
for (const ix of indexBlocks) sql.push(ix)
sql.push('')

sql.push('-- updated_at triggers')
for (const tr of triggers) {
  sql.push(`DROP TRIGGER IF EXISTS ${tr.name} ON public.${tr.table};`)
  sql.push(tr.sql)
  sql.push('')
}

sql.push('-- Data')
sql.push(buildInserts(copies))
sql.push('COMMIT;')
sql.push('')

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, sql.join('\n'), 'utf8')

console.log(JSON.stringify({ outPath, total, counts }, null, 2))
