/**
 * Apply database/001_hello_group_neon.sql to Neon.
 * - Requires DATABASE_URL in .env
 * - Aborts if any target table already has rows
 * - Runs in a single transaction (SQL file already has BEGIN/COMMIT;
 *   we also wrap client-side checks outside destructive ops)
 * - Never DROP TABLE / never DELETE existing data
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')
dotenv.config({ path: path.join(root, '.env') })

const TABLES = [
  'houses',
  'apartments',
  'rooms',
  'house_images',
  'apartment_images',
  'room_images',
  'faqs',
]

const EXPECTED = {
  houses: 5,
  apartments: 6,
  rooms: 18,
  house_images: 48,
  apartment_images: 52,
  room_images: 58,
  faqs: 16,
}

function redactUrl(url) {
  try {
    const u = new URL(url)
    return `${u.protocol}//${u.hostname}${u.pathname}?sslmode=…`
  }
  catch {
    return '(invalid DATABASE_URL)'
  }
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    console.error('Missing DATABASE_URL in .env')
    process.exit(1)
  }

  console.log('Target:', redactUrl(databaseUrl))

  const sqlPath = path.join(root, 'database', '001_hello_group_neon.sql')
  if (!fs.existsSync(sqlPath)) {
    console.error('Missing SQL file. Run: node scripts/migrate/extract-neon-sql.mjs')
    process.exit(1)
  }
  const sql = fs.readFileSync(sqlPath, 'utf8')

  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  })
  await client.connect()

  try {
    const dbInfo = await client.query(
      `select current_database() as db, current_user as usr, inet_server_addr()::text as host`,
    )
    console.log('Connected:', {
      database: dbInfo.rows[0].db,
      user: dbInfo.rows[0].usr,
      host: dbInfo.rows[0].host,
    })

    // Ensure we are not pointing at a random local db without neon host
    const host = new URL(databaseUrl).hostname
    if (!/neon\.tech$/i.test(host) && !process.env.ALLOW_NON_NEON) {
      console.error(`Refusing non-Neon host (${host}). Set ALLOW_NON_NEON=1 to override.`)
      process.exit(1)
    }

    // Check existing row counts (0 or table missing is OK)
    for (const table of TABLES) {
      const exists = await client.query(
        `select to_regclass($1) is not null as ok`,
        [`public.${table}`],
      )
      if (!exists.rows[0].ok) {
        console.log(`table ${table}: does not exist yet`)
        continue
      }
      const count = await client.query(`select count(*)::int as n from public.${table}`)
      const n = count.rows[0].n
      console.log(`table ${table}: ${n} rows`)
      if (n > 0) {
        console.error(`Abort: public.${table} already has ${n} rows. Refusing to merge/overwrite.`)
        process.exit(1)
      }
    }

    console.log('Applying SQL…')
    await client.query(sql)

    // Verify counts
    const actual = {}
    let total = 0
    for (const table of TABLES) {
      const count = await client.query(`select count(*)::int as n from public.${table}`)
      actual[table] = count.rows[0].n
      total += actual[table]
    }
    console.log('Counts after migration:', actual, 'total=', total)

    for (const table of TABLES) {
      if (actual[table] !== EXPECTED[table]) {
        throw new Error(`Count mismatch for ${table}: expected ${EXPECTED[table]}, got ${actual[table]}`)
      }
    }
    if (total !== 203) throw new Error(`Expected total 203, got ${total}`)

    // Orphan checks
    const orphans = await client.query(`
      select 'house_images' as rel, count(*)::int as n from public.house_images hi
        left join public.houses h on h.id = hi.house_id where h.id is null
      union all
      select 'apartments', count(*)::int from public.apartments a
        left join public.houses h on h.id = a.house_id where h.id is null
      union all
      select 'rooms', count(*)::int from public.rooms r
        left join public.houses h on h.id = r.house_id where h.id is null
      union all
      select 'apartment_images', count(*)::int from public.apartment_images ai
        left join public.apartments a on a.id = ai.apartment_id where a.id is null
      union all
      select 'room_images', count(*)::int from public.room_images ri
        left join public.rooms r on r.id = ri.room_id where r.id is null
    `)
    const bad = orphans.rows.filter((r) => r.n > 0)
    if (bad.length) {
      console.error('Orphan rows detected:', bad)
      process.exit(1)
    }
    console.log('Orphan check: OK')
    console.log('Migration completed successfully.')
  }
  finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error('Migration failed:', err.message)
  process.exit(1)
})
