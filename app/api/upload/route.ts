/**
 * POST /api/upload    사진 업로드 (2MB 이내 jpg만 허용 + 차단 정책 강제 적용)
 *
 * 흐름: 파일 수신 → 사진 규격 검증(jpg·2MB) → 확장자 차단 판정(DB 정책)
 *       → JPEG 매직바이트 검증 → 저장 → 메타 기록
 * 차단 정책은 "업로드 시점"의 DB 상태를 조회해 적용한다.
 */
import { ok, fail } from '@/lib/http';
import {
  evaluateUpload,
  extractExtension,
  validatePhotoUpload,
} from '@/lib/extensions';
import { getActiveBlockedSet, insertUploadedFile } from '@/lib/repository';
import { storeFile } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** JPEG 파일은 FF D8 FF 로 시작한다 — 확장자만 jpg 로 바꾼 위장 파일 방어. */
function isJpeg(bytes: Buffer): boolean {
  return (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  );
}

export async function POST(req: Request) {
  try {
    const form = await req.formData().catch(() => null);
    if (!form) {
      return fail('multipart/form-data 형식이 아닙니다.', 400);
    }

    const file = form.get('file');
    if (!(file instanceof File)) {
      return fail('업로드할 파일이 없습니다. (field name: file)', 400);
    }

    // ── 사진 규격 검증: 2MB 이내 jpg 만 허용 ────────────────────────────
    const photo = validatePhotoUpload(file.name, file.size);
    if (!photo.ok) {
      return fail(photo.reason, 422);
    }

    // ── 차단 정책 적용 (서버측 최종 방어선) ──────────────────────────────
    const blockedSet = await getActiveBlockedSet();
    const verdict = evaluateUpload(file.name, blockedSet);
    if (verdict.blocked) {
      return fail(verdict.reason, 422);
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!isJpeg(bytes)) {
      return fail('jpg 형식이 아닌 파일입니다. (내용 검사 실패)', 422);
    }

    // ── 저장 ────────────────────────────────────────────────────────────
    const stored = await storeFile(file.name, bytes);

    await insertUploadedFile({
      originalName: file.name,
      extension: extractExtension(file.name),
      sizeBytes: stored.size,
      contentType: file.type || null,
      sha256: stored.sha256,
      storage: stored.storage,
      storageUrl: stored.url,
    });

    return ok(
      {
        name: file.name,
        size: stored.size,
        extension: extractExtension(file.name),
        storage: stored.storage,
        url: stored.url,
        sha256: stored.sha256,
      },
      201,
    );
  } catch (err) {
    console.error('[POST /api/upload]', err);
    return fail('업로드 처리 중 오류가 발생했습니다.', 500);
  }
}
