/**
 * DB 마이그레이션/시드 실행 스크립트.
 *   실행: npm run migrate   (node --env-file=.env scripts/migrate.mjs)
 * db/schema.sql 을 그대로 실행한다. (모든 문이 IF NOT EXISTS / ON CONFLICT 로 재실행 안전)
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('환경변수 DATABASE_URL 이 필요합니다. (.env 확인)');
    process.exit(1);
  }

  const sql = await readFile(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');

  const client = new pg.Client({
    connectionString,
    ssl: connectionString.includes('sslmode=disable')
      ? false
      : { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    await client.query(sql);
    console.log('✅ 마이그레이션 완료 (schema.sql 적용 + 고정 확장자 시드)');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ 마이그레이션 실패:', err.message);
  process.exit(1);
});
