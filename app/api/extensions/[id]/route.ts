/**
 * DELETE /api/extensions/:id     커스텀 확장자 삭제
 */
import { ok, fail } from '@/lib/http';
import { deleteCustom } from '@/lib/repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!/^\d+$/.test(id)) {
      return fail('잘못된 요청입니다.', 400);
    }

    const deleted = await deleteCustom(id);
    if (deleted === 0) {
      return fail('삭제할 커스텀 확장자를 찾을 수 없습니다.', 404);
    }
    return ok({ id });
  } catch (err) {
    console.error('[DELETE /api/extensions/:id]', err);
    return fail('확장자 삭제 중 오류가 발생했습니다.', 500);
  }
}
