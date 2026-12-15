import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { randomUUID } from 'node:crypto'

let client: S3Client | null = null

export function photoBucket() {
  const config = useRuntimeConfig()
  return String(config.neonPhotoBucket || process.env.NEON_PHOTO_BUCKET || 'house-photos')
}

export function hasNeonStorage() {
  const config = useRuntimeConfig()
  return Boolean(
    config.awsAccessKeyId
    && config.awsSecretAccessKey
    && config.awsEndpointUrlS3
    && config.awsRegion,
  )
}

function getS3() {
  const config = useRuntimeConfig()
  const endpoint = String(config.awsEndpointUrlS3 || '')
  const region = String(config.awsRegion || 'us-east-2')
  const accessKeyId = String(config.awsAccessKeyId || '')
  const secretAccessKey = String(config.awsSecretAccessKey || '')

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw createError({ statusCode: 500, statusMessage: 'Neon Object Storage no configurado (AWS_*)' })
  }

  if (!client) {
    client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      requestChecksumCalculation: 'WHEN_REQUIRED',
    })
  }
  return client
}

export function publicObjectUrl(key: string) {
  const config = useRuntimeConfig()
  const endpoint = String(config.awsEndpointUrlS3 || '').replace(/\/$/, '')
  const bucket = photoBucket()
  return `${endpoint}/${bucket}/${key.replace(/^\/+/, '')}`
}

export async function uploadPhotoObject(opts: {
  body: Buffer | Uint8Array
  folder: string
  filename: string
  contentType: string
}) {
  const folder = opts.folder.replace(/^\/+|\/+$/g, '') || 'houses/misc'
  const original = opts.filename || 'photo.jpg'
  const ext = original.includes('.')
    ? original.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '')
    : 'jpg'
  const key = `${folder}/${Date.now()}-${randomUUID().slice(0, 8)}.${ext || 'jpg'}`
  const bucket = photoBucket()

  await getS3().send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: opts.body,
    ContentType: opts.contentType || 'application/octet-stream',
    CacheControl: 'public, max-age=31536000, immutable',
  }))

  return {
    url: publicObjectUrl(key),
    key,
    bucket,
  }
}

export async function deletePhotoObject(key: string) {
  if (!key) return
  await getS3().send(new DeleteObjectCommand({
    Bucket: photoBucket(),
    Key: key.replace(/^\/+/, ''),
  }))
}
