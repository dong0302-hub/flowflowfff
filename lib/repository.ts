/**
 * blocked_extension / uploaded_file 데이터 접근 계층.
 * API 라우트에서 SQL 을 직접 다루지 않도록 격리.
 */
import { query } from './db';
import { KIND, type Kind } from './constants';

export type ExtensionRow = {
  id: string;
  extension: string;
  kind: Kind;
  blocked: boolean;
  created_at: string;
};

/** 전체 확장자 정책 조회 (고정 + 커스텀). */
export async function listExtensions(): Promise<{
  fixed: ExtensionRow[];
  custom: ExtensionRow[];
}> {
  const rows = await query<ExtensionRow>(
    `SELECT id, extension, kind, blocked, created_at
       FROM blocked_extension
      ORDER BY kind, created_at ASC, id ASC`,
  );
  return {
    fixed: rows.filter((r) => r.kind === KIND.FIXED),
    custom: rows.filter((r) => r.kind === KIND.CUSTOM),
  };
}

/** 현재 "활성 차단" 확장자 집합(소문자): 고정(blocked=true) ∪ 커스텀 전체. */
export async function getActiveBlockedSet(): Promise<Set<string>> {
  const rows = await query<{ extension: string }>(
    `SELECT lower(extension) AS extension
       FROM blocked_extension
      WHERE blocked = TRUE`,
  );
  return new Set(rows.map((r) => r.extension));
}

/** 고정 확장자의 blocked 상태 토글/설정. 대상이 FIXED 가 아니면 null. */
export async function setFixedBlocked(
  extension: string,
  blocked: boolean,
): Promise<ExtensionRow | null> {
  const rows = await query<ExtensionRow>(
    `UPDATE blocked_extension
        SET blocked = $2, updated_at = now()
      WHERE lower(extension) = lower($1) AND kind = 'FIXED'
      RETURNING id, extension, kind, blocked, created_at`,
    [extension, blocked],
  );
  return rows[0] ?? null;
}

/** 현재 커스텀 확장자 개수. */
export async function countCustom(): Promise<number> {
  const rows = await query<{ count: string }>(
    `SELECT count(*)::int AS count FROM blocked_extension WHERE kind = 'CUSTOM'`,
  );
  return Number(rows[0]?.count ?? 0);
}

/** 특정 확장자 존재 여부(대소문자 무시). */
export async function existsExtension(extension: string): Promise<boolean> {
  const rows = await query<{ one: number }>(
    `SELECT 1 AS one FROM blocked_extension WHERE lower(extension) = lower($1) LIMIT 1`,
    [extension],
  );
  return rows.length > 0;
}

/** 커스텀 확장자 추가. 중복이면 null 반환(unique 위반). */
export async function addCustom(extension: string): Promise<ExtensionRow | null> {
  const rows = await query<ExtensionRow>(
    `INSERT INTO blocked_extension (extension, kind, blocked)
     VALUES ($1, 'CUSTOM', TRUE)
     ON CONFLICT (lower(extension)) DO NOTHING
     RETURNING id, extension, kind, blocked, created_at`,
    [extension],
  );
  return rows[0] ?? null;
}

/** 커스텀 확장자 삭제. 삭제된 행 수 반환(0 이면 대상 없음). */
export async function deleteCustom(id: string): Promise<number> {
  const rows = await query<{ id: string }>(
    `DELETE FROM blocked_extension
      WHERE id = $1 AND kind = 'CUSTOM'
      RETURNING id`,
    [id],
  );
  return rows.length;
}

/** 업로드 성공 파일 메타데이터 기록. */
export async function insertUploadedFile(meta: {
  originalName: string;
  extension: string | null;
  sizeBytes: number;
  contentType: string | null;
  sha256: string;
  storage: string;
  storageUrl: string;
}): Promise<void> {
  await query(
    `INSERT INTO uploaded_file
       (original_name, extension, size_bytes, content_type, sha256, storage, storage_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      meta.originalName,
      meta.extension,
      meta.sizeBytes,
      meta.contentType,
      meta.sha256,
      meta.storage,
      meta.storageUrl,
    ],
  );
}
