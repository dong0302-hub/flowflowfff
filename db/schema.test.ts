/**
 * 스키마 + 핵심 쿼리 통합 테스트.
 * 실제 Postgres(PGlite, WASM) 인스턴스에 db/schema.sql 을 적용하고
 * repository 가 사용하는 SQL 을 그대로 검증한다.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  const sql = await readFile(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8');
  await db.exec(sql);
});

describe('schema.sql', () => {
  it('고정 확장자 7종이 blocked=false 로 시드된다', async () => {
    const r = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM blocked_extension WHERE kind='FIXED'`,
    );
    expect(r.rows[0].count).toBe(7);
    const blocked = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM blocked_extension WHERE kind='FIXED' AND blocked=true`,
    );
    expect(blocked.rows[0].count).toBe(0);
  });

  it('schema.sql 재실행이 안전하다 (시드 중복 없음)', async () => {
    const sql = await readFile(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8');
    await db.exec(sql);
    const r = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM blocked_extension WHERE kind='FIXED'`,
    );
    expect(r.rows[0].count).toBe(7);
  });
});

describe('repository SQL', () => {
  it('커스텀 확장자 추가', async () => {
    const r = await db.query(
      `INSERT INTO blocked_extension (extension, kind, blocked)
       VALUES ($1,'CUSTOM',TRUE)
       ON CONFLICT (lower(extension)) DO NOTHING
       RETURNING id, extension`,
      ['sh'],
    );
    expect(r.rows.length).toBe(1);
  });

  it('중복 추가는 대소문자 무시하고 차단된다', async () => {
    const r = await db.query(
      `INSERT INTO blocked_extension (extension, kind, blocked)
       VALUES ($1,'CUSTOM',TRUE)
       ON CONFLICT (lower(extension)) DO NOTHING
       RETURNING id`,
      ['SH'],
    );
    expect(r.rows.length).toBe(0); // 충돌 → 삽입 안 됨
  });

  it('고정 확장자 blocked 토글', async () => {
    const r = await db.query<{ blocked: boolean }>(
      `UPDATE blocked_extension SET blocked=$2, updated_at=now()
       WHERE lower(extension)=lower($1) AND kind='FIXED'
       RETURNING blocked`,
      ['exe', true],
    );
    expect(r.rows[0].blocked).toBe(true);
  });

  it('활성 차단 집합 = 고정(blocked=true) ∪ 커스텀', async () => {
    const r = await db.query<{ extension: string }>(
      `SELECT lower(extension) AS extension FROM blocked_extension WHERE blocked=true`,
    );
    const set = new Set(r.rows.map((x) => x.extension));
    expect(set.has('exe')).toBe(true); // 위에서 toggle 함
    expect(set.has('sh')).toBe(true); // 커스텀
    expect(set.has('bat')).toBe(false); // 미토글 고정
  });

  it('커스텀 삭제는 kind=CUSTOM 만', async () => {
    // 고정은 삭제되지 않아야 함
    const delFixed = await db.query(
      `DELETE FROM blocked_extension WHERE lower(extension)='exe' AND kind='CUSTOM' RETURNING id`,
    );
    expect(delFixed.rows.length).toBe(0);
    // 커스텀은 삭제됨
    const delCustom = await db.query(
      `DELETE FROM blocked_extension WHERE lower(extension)='sh' AND kind='CUSTOM' RETURNING id`,
    );
    expect(delCustom.rows.length).toBe(1);
  });

  it('20자 초과 확장자는 DB 제약으로도 거부된다', async () => {
    await expect(
      db.query(
        `INSERT INTO blocked_extension (extension, kind, blocked)
         VALUES ($1,'CUSTOM',TRUE)`,
        ['a'.repeat(21)],
      ),
    ).rejects.toThrow();
  });
});
