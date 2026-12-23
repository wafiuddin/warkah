import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { imageStorage, storageClient } from '../server/lib/media-storage.ts'
import { DeleteObjectCommand } from '@aws-sdk/client-s3'

const bucket = process.env.WARKAH_S3_TEST_BUCKET
assert.ok(bucket, 'Set WARKAH_S3_TEST_BUCKET to a dedicated test bucket')
process.env.WARKAH_S3_BUCKET = bucket
const client = storageClient()
const id = randomUUID()
const image = imageStorage(id)
const bytes = await sharp({ create: { width: 16, height: 16, channels: 3, background: 'blue' } })
  .webp()
  .toBuffer()
await image.put(bytes)
try {
  await image.check()
  assert.deepEqual(await image.read(), bytes)
  console.log('S3 WebP upload, metadata and download verified')
} finally {
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: 'uploads/' + id + '.webp' }))
  client.destroy()
}
