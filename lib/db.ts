/**
 * PostgreSQL 커넥션 풀.
 *
 * 서버리스(Vercel) 환경에서 인스턴스마다 풀이 새로 생성되며 재사용을 위해
 * globalThis 에 캐싱한다. Neon 은 pooled connection 문자열 사용을 권장.
 *
 * 풀은 최초 쿼리 시점에 지연 생성(lazy)한다 → 빌드/모듈 로드 시점에
 * DATABASE_URL 이 없어도 import 만으로 에러가 나지 않도록.
 */
import { Pool } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('환경변수 DATABASE_URL 이 설정되지 않았습니다.');
  }

  return new Pool({
    connectionString,
    // Neon 등 관리형 Postgres 는 SSL 필요. 로컬 미사용 시 sslmode 로 제어 가능.
    ssl: connectionString.includes('sslmode=disable')
      ? false
      : { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30_000,
  });
}

function getPool(): Pool {
  if (!globalThis.__pgPool) {
    globalThis.__pgPool = createPool();
  }
  return globalThis.__pgPool;
}

/** 간단한 쿼리 헬퍼. */
export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<T[]> {
  const result = await getPool().query(text, params as never[]);
  return result.rows as T[];
}
