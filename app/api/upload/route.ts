/**
 * POST /api/upload    실제 파일 업로드 (차단 정책 강제 적용)
 *
 * 흐름: 파일 수신 → 크기 검증 → 확장자 차단 판정(DB 정책) → 저장 → 메타 기록
 * 차단 정책은 "업로드 시점"의 DB 상태를 조회해 적용한다.
 */
import { ok, fail } from '@/lib/http';
import { evaluateUpload, extractExtension } from '@/lib/extensions';
import { getActiveBlockedSet, insertUploadedFile } from '@/lib/repository';
import { storeFile } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10MB

function maxBytes(): number {
  const v = Number(process.env.MAX_UPLOAD_BYTES);
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_MAX_BYTES;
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

    if (file.size === 0) {
      return fail('빈 파일은 업로드할 수 없습니다.', 400);
    }

    const limit = maxBytes();
    if (file.size > limit) {
      return fail(
        `파일 크기가 허용 한도(${Math.floor(limit / 1024 / 1024)}MB)를 초과했습니다.`,
        413,
      );
    }

    // ── 차단 정책 적용 (서버측 최종 방어선) ──────────────────────────────
    const blockedSet = await getActiveBlockedSet();
    const verdict = evaluateUpload(file.name, blockedSet);
    if (verdict.blocked) {
      return fail(verdict.reason, 422);
    }

    // ── 저장 ────────────────────────────────────────────────────────────
    const bytes = Buffer.from(await file.arrayBuffer());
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
