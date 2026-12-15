/**
 * Remap InsForge image URLs → Neon Object Storage public URLs
 * by matching storage keys (filename) already uploaded to house-photos.
 *
 * Dry-run by default. Pass --apply to write.
 */
import dotenv from 'dotenv'
import pg from 'pg'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const apply = process.argv.includes('--apply')
const bucket = process.env.NEON_PHOTO_BUCKET || 'house-photos'
const endpoint = String(process.env.AWS_ENDPOINT_URL_S3 || '').replace(/\/$/, '')

if (!process.env.DATABASE_URL) {
  console.error('Missing DATABASE_URL')
  process.exit(1)
}
if (!endpoint) {
  console.error('Missing AWS_ENDPOINT_URL_S3')
  process.exit(1)
}

function publicUrl(key) {
  return `${endpoint}/${bucket}/${encodeURI(key).replace(/#/g, '%23')}`
}

function basenameKey(value) {
  if (!value) return null
  const s = String(value).trim()
  if (!s) return null
  try {
    if (s.includes('://')) {
      const u = new URL(s)
      const parts = u.pathname.split('/').filter(Boolean)
      return decodeURIComponent(parts[parts.length - 1] || '')
    }
  }
  catch {
    // ignore
  }
  const parts = s.split('/').filter(Boolean)
  return decodeURIComponent(parts[parts.length - 1] || s)
}

async function listBucketKeys() {
  const s3 = new S3Client({
    region: process.env.AWS_REGION || 'us-east-2',
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
  })

  const objects = []
  let token
  do {
    const res = await s3.send(new ListObjectsV2Command({
      Bucket: bucket,
      ContinuationToken: token,
    }))
    for (const obj of res.Contents || []) {
      if (obj.Key) objects.push({ key: obj.Key })
    }
    token = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (token)

  const byBase = new Map()
  const byExact = new Map()
  for (const obj of objects) {
    const key = obj.key
    byExact.set(key, key)
    const base = basenameKey(key)
    if (base) {
      if (!byBase.has(base) || !String(byBase.get(base)).includes(' (')) {
        byBase.set(base, key)
      }
      const cleaned = base.replace(/ \(\d+\)(?=\.[^.]+$)/, '')
      if (!byBase.has(cleaned)) byBase.set(cleaned, key)
    }
  }
  return { byBase, byExact, count: objects.length }
}

function resolveKey(storageKey, url, maps) {
  const candidates = [
    storageKey,
    basenameKey(storageKey),
    basenameKey(url),
  ].filter(Boolean)

  for (const c of candidates) {
    if (maps.byExact.has(c)) return maps.byExact.get(c)
    if (maps.byBase.has(c)) return maps.byBase.get(c)
    const cleaned = String(c).replace(/ \(\d+\)(?=\.[^.]+$)/, '')
    if (maps.byBase.has(cleaned)) return maps.byBase.get(cleaned)
  }
  return null
}

const maps = await listBucketKeys()
console.log(`Bucket ${bucket}: ${maps.count} objects`)

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})
await client.connect()

const updates = []

async function collect(table, idCol, urlCol, keyCol) {
  const { rows } = await client.query(
    `select ${idCol} as id, ${urlCol} as url, ${keyCol} as storage_key from ${table}`,
  )
  let matched = 0
  let missing = 0
  for (const row of rows) {
    const key = resolveKey(row.storage_key, row.url, maps)
    if (!key) {
      missing++
      continue
    }
    matched++
    const nextUrl = publicUrl(key)
    if (row.url === nextUrl && row.storage_key === key) continue
    updates.push({
      table,
      idCol,
      urlCol,
      keyCol,
      id: row.id,
      url: nextUrl,
      key,
      prevUrl: row.url,
    })
  }
  console.log(`${table}: matched=${matched} missing=${missing} pending_updates=${updates.filter((u) => u.table === table).length}`)
}

await collect('houses', 'id', 'cover_image_url', 'cover_image_key')
await collect('apartments', 'id', 'cover_image_url', 'cover_image_key')
await collect('rooms', 'id', 'cover_image_url', 'cover_image_key')
await collect('house_images', 'id', 'url', 'storage_key')
await collect('apartment_images', 'id', 'url', 'storage_key')
await collect('room_images', 'id', 'url', 'storage_key')

console.log(`Total updates: ${updates.length}`)
if (updates[0]) {
  console.log('Sample:', { table: updates[0].table, from: updates[0].prevUrl, to: updates[0].url, key: updates[0].key })
}

if (!apply) {
  console.log('Dry-run only. Re-run with --apply to write.')
  await client.end()
  process.exit(0)
}

await client.query('begin')
try {
  for (const u of updates) {
    await client.query(
      `update ${u.table} set ${u.urlCol} = $1, ${u.keyCol} = $2 where ${u.idCol} = $3`,
      [u.url, u.key, u.id],
    )
  }
  await client.query('commit')
  console.log(`Applied ${updates.length} updates`)
}
catch (e) {
  await client.query('rollback')
  throw e
}
finally {
  await client.end()
}
