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

  // 로컬 폴백 (Blob 토큰 미설정 시)
  // 서버리스(Vercel)는 파일시스템이 읽기 전용이고 os.tmpdir()(=/tmp)만 쓰기 가능.
  // 개발 환경에서도 tmp 를 쓰면 프로젝트 디렉토리를 오염시키지 않는다.
  const { writeFile, mkdir } = await import('node:fs/promises');
  const path = await import('node:path');
  const os = await import('node:os');
  const dir = path.join(os.tmpdir(), 'safe-file-upload');
  await mkdir(dir, { recursive: true });
  const fileName = path.basename(key);
  await writeFile(path.join(dir, fileName), bytes);
  // 참고: tmp 저장 파일은 앱에서 서빙되지 않는다(휘발성). 영속 서빙이 필요하면 Blob 사용.
  return { storage: 'local', url: `tmp://${fileName}`, sha256, size: bytes.length };
}
