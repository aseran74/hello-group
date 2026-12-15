/**
 * Create the first Neon admin locally.
 * Usage:
 *   node scripts/migrate/create-admin.mjs --email you@example.com --password '********'
 * Requires DATABASE_URL. Does not read InsForge dumps.
 */
import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import pg from 'pg'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

function arg(name) {
  const idx = process.argv.indexOf(`--${name}`)
  if (idx >= 0) return process.argv[idx + 1]
  return undefined
}

const email = (arg('email') || process.env.ADMIN_EMAIL || '').trim().toLowerCase()
const password = arg('password') || process.env.ADMIN_PASSWORD || ''
const name = arg('name') || process.env.ADMIN_NAME || 'Hello Group Admin'

if (!process.env.DATABASE_URL) {
  console.error('Missing DATABASE_URL')
  process.exit(1)
}
if (!email || !password) {
  console.error('Usage: node scripts/migrate/create-admin.mjs --email admin@example.com --password ********')
  process.exit(1)
}
if (password.length < 10) {
  console.error('Password must be at least 10 characters')
  process.exit(1)
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})
await client.connect()
try {
  await client.query(fsReadAdminSql())
  const hash = await bcrypt.hash(password, 12)
  const existing = await client.query('select id from public.admin_users where email = $1', [email])
  if (existing.rowCount) {
    await client.query(
      'update public.admin_users set password_hash = $2, name = $3, updated_at = now() where email = $1',
      [email, hash, name],
    )
    console.log('Updated admin:', email)
  }
  else {
    await client.query(
      'insert into public.admin_users (email, password_hash, name) values ($1, $2, $3)',
      [email, hash, name],
    )
    console.log('Created admin:', email)
  }
}
finally {
  await client.end()
}

function fsReadAdminSql() {
  // Ensure table exists
  return `
CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  name text NOT NULL DEFAULT 'Admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);
`
}
