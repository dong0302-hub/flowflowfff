/**
 * PATCH /api/extensions/fixed    고정 확장자 blocked 상태 토글
 * body: { extension: string, blocked: boolean }
 */
import { ok, fail } from '@/lib/http';
import { FIXED_EXTENSION_SET } from '@/lib/constants';
import { setFixedBlocked } from '@/lib/repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const extension =
      typeof body?.extension === 'string' ? body.extension.toLowerCase() : '';
    const blocked = body?.blocked;

    if (!FIXED_EXTENSION_SET.has(extension)) {
      return fail('고정 확장자 대상이 아닙니다.', 400);
    }
    if (typeof blocked !== 'boolean') {
      return fail('blocked 값은 boolean 이어야 합니다.', 400);
    }

    const row = await setFixedBlocked(extension, blocked);
    if (!row) {
      return fail('대상 고정 확장자를 찾을 수 없습니다.', 404);
    }
    return ok(row);
  } catch (err) {
    console.error('[PATCH /api/extensions/fixed]', err);
    return fail('고정 확장자 갱신 중 오류가 발생했습니다.', 500);
  }
}
