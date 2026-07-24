/**
 * GET  /api/extensions        확장자 정책 전체 조회 (고정 + 커스텀)
 * POST /api/extensions        커스텀 확장자 추가
 */
import { ok, fail } from '@/lib/http';
import { validateCustomExtension } from '@/lib/extensions';
import { CUSTOM_EXT_MAX_COUNT } from '@/lib/constants';
import {
  listExtensions,
  addCustom,
  countCustom,
  existsExtension,
} from '@/lib/repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { fixed, custom } = await listExtensions();
    return ok({ fixed, custom, limits: { maxCustom: CUSTOM_EXT_MAX_COUNT } });
  } catch (err) {
    console.error('[GET /api/extensions]', err);
    return fail('확장자 정책을 불러오지 못했습니다.', 500);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const raw = typeof body?.extension === 'string' ? body.extension : '';

    // 1) 서버측 최종 검증 (클라이언트 검증과 동일 규칙 재실행)
    const result = validateCustomExtension(raw);
    if (!result.ok) {
      return fail(result.reason, 400);
    }
    const value = result.value;

    // 2) 개수 제한 (경쟁조건은 트래픽 규모상 무시; 필요시 트랜잭션+advisory lock)
    if ((await countCustom()) >= CUSTOM_EXT_MAX_COUNT) {
      return fail(
        `커스텀 확장자는 최대 ${CUSTOM_EXT_MAX_COUNT}개까지 등록할 수 있습니다.`,
        409,
      );
    }

    // 3) 중복 확인 (고정/커스텀 통틀어)
    if (await existsExtension(value)) {
      return fail(`'${value}' 는 이미 등록된 확장자입니다.`, 409);
    }

    // 4) 저장 (unique 인덱스가 최종 방어선 — 동시성으로 null 이면 중복)
    const row = await addCustom(value);
    if (!row) {
      return fail(`'${value}' 는 이미 등록된 확장자입니다.`, 409);
    }

    return ok(row, 201);
  } catch (err) {
    console.error('[POST /api/extensions]', err);
    return fail('확장자 추가 중 오류가 발생했습니다.', 500);
  }
}
