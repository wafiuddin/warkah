import { mkdir, readFile, writeFile, access } from 'node:fs/promises'
import { resolve } from 'node:path'
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

let client: S3Client | undefined
export function storageClient() {
  const accessKeyId = process.env.WARKAH_S3_ACCESS_KEY_ID
  const secretAccessKey = process.env.WARKAH_S3_SECRET_ACCESS_KEY
  if (!accessKeyId || !secretAccessKey) throw new Error('Missing Warkah storage credentials')
  return (client ??= new S3Client({
    credentials: { accessKeyId, secretAccessKey },
    region: process.env.WARKAH_S3_REGION || 'us-east-1',
    endpoint: process.env.WARKAH_S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(process.env.WARKAH_S3_ENDPOINT),
  }))
}

// Only server-generated file names get here. Objects are never served by redirect.
export function imageStorage(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) {
    throw new Error('Invalid image identifier')
  }
  const filename = id + '.webp'
  const bucket = process.env.WARKAH_S3_BUCKET
  if (bucket) {
    const object = { Bucket: bucket, Key: 'uploads/' + filename }
    return {
      async put(bytes: Buffer) {
        await storageClient().send(
          new PutObjectCommand({
            ...object,
            Body: bytes,
            ContentType: 'image/webp',
            IfNoneMatch: '*',
          }),
        )
      },
      async check() {
        await storageClient().send(new HeadObjectCommand(object))
      },
      async read() {
        const { Body } = await storageClient().send(new GetObjectCommand(object))
        if (!Body) throw new Error('No image data')
        return Buffer.from(await Body.transformToByteArray())
      },
    }
  }
  const directory = process.env.WARKAH_UPLOAD_DIR || './uploads'
  const path = resolve(directory, filename)
  return {
    async put(bytes: Buffer) {
      await mkdir(directory, { recursive: true, mode: 0o700 })
      await writeFile(path, bytes, { flag: 'wx', mode: 0o600 })
    },
    check: () => access(path),
    read: () => readFile(path),
  }
}
