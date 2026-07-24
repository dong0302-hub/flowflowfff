/**
 * 파일 저장 추상화.
 *
 *  - BLOB_READ_WRITE_TOKEN 이 있으면 Vercel Blob 에 저장(배포/서버리스 환경).
 *  - 없으면 로컬 ./uploads 디렉토리에 저장(개발용 폴백).
 *
 * 서버리스 환경의 파일시스템은 휘발성이므로, 배포 시엔 Blob(또는 S3 등 외부
 * 오브젝트 스토리지)를 쓰는 것이 원칙. 이 추상화로 환경별 차이를 흡수한다.
 */
import { createHash } from 'node:crypto';

export type StoredFile = {
  storage: 'blob' | 'local';
  url: string;
  sha256: string;
  size: number;
};

/** 안전한 저장 파일명 생성 (경로 조작·중복 방지). */
function safeStorageKey(originalName: string, sha256: string): string {
  const ext = originalName.includes('.')
    ? originalName.slice(originalName.lastIndexOf('.') + 1).toLowerCase()
    : 'bin';
  const safeExt = /^[a-z0-9]+$/.test(ext) ? ext : 'bin';
  return `uploads/${sha256.slice(0, 16)}.${safeExt}`;
}

export async function storeFile(
  originalName: string,
  bytes: Buffer,
): Promise<StoredFile> {
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const key = safeStorageKey(originalName, sha256);

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    // Vercel Blob 사용
    const { put } = await import('@vercel/blob');
    const blob = await put(key, bytes, {
      access: 'public',
      addRandomSuffix: false,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return { storage: 'blob', url: blob.url, sha256, size: bytes.length };
  }

  // 로컬 폴백
  const { writeFile, mkdir } = await import('node:fs/promises');
  const path = await import('node:path');
  const dir = path.join(process.cwd(), 'uploads');
  await mkdir(dir, { recursive: true });
  const filePath = path.join(dir, path.basename(key));
  await writeFile(filePath, bytes);
  return { storage: 'local', url: `/uploads/${path.basename(key)}`, sha256, size: bytes.length };
}
