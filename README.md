# 파일 업로드 확장자 차단 정책 (Safe File Upload)

확장자 기반 **차단 정책 관리** + 그 정책이 **실제 업로드에 강제 적용**되는 웹 애플리케이션.

- **고정 확장자 7종**(`bat cmd com cpl exe scr js`) 체크/해제 → DB 저장 → 새로고침 유지
- **커스텀 확장자** 추가/삭제 (최대 20자 · 200개, 중복/대소문자 정규화)
- **실제 파일 업로드** 시 차단 정책 적용 (차단 대상은 사유와 함께 거부)

| 항목 | 링크 |
|------|------|
| 배포 URL | **https://flowflowfff123.vercel.app** |
| 고려사항 문서 | [CONSIDERATIONS.md](CONSIDERATIONS.md) |
| AI 활용 기록 | [PROMPT_LOG.md](PROMPT_LOG.md) |

---

## 기술 스택

| 구분 | 사용 |
|------|------|
| 프레임워크 | Next.js 16 (App Router, TypeScript) — 프론트/백엔드 단일 저장소 |
| DB | PostgreSQL (Neon) — `pg` 드라이버, 원시 SQL |
| 파일 저장 | Vercel Blob (배포) / 로컬 디스크 (개발 폴백) |
| 테스트 | Vitest + PGlite (인메모리 Postgres) |
| 배포 | Vercel |

---

## 아키텍처 / 검증 계층

```
[브라우저] ──fetch──▶ [Next.js API Route] ──SQL──▶ [Postgres]
   │                        │                          │
클라이언트 검증(UX)   서버 검증(최종 방어선)      DB 제약(물리적 방어)
maxLength/정규식      validateCustomExtension     UNIQUE(lower(ext)),
낙관적 업데이트        evaluateUpload              VARCHAR(20), CHECK
```

- **클라이언트 검증**은 UX용(빠른 피드백)일 뿐, 우회 가능하므로 신뢰하지 않는다.
- **서버 검증**이 최종 방어선. 클라이언트와 **동일한 순수 함수**(`lib/extensions.ts`)를 서버에서 재실행한다.
- **DB 제약**이 물리적 최종 방어(중복·길이).

---

## 데이터베이스 스키마

전체 정의: [`db/schema.sql`](db/schema.sql)

### `blocked_extension` — 확장자 차단 정책

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `id` | `BIGSERIAL` | PK | |
| `extension` | `VARCHAR(20)` | NOT NULL | 확장자 문자열 (커스텀 최대 20자) |
| `kind` | `VARCHAR(10)` | NOT NULL, `CHECK IN ('FIXED','CUSTOM')` | 고정/커스텀 구분 |
| `blocked` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | 차단 활성 여부 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT now() | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT now() | |

**인덱스**
- `UNIQUE (lower(extension))` — 대소문자 무시 유일성(중복 방지)
- `(kind)` — 고정/커스텀 필터
- `(lower(extension)) WHERE blocked=true` — 업로드 검증용 부분 인덱스

**시드**: 고정 확장자 7종을 `blocked=false`(uncheck)로 삽입 (`ON CONFLICT DO NOTHING` → 재실행 안전).

> **설계 의도**: 고정/커스텀을 한 테이블로 통합해 업로드 검증을 `WHERE blocked=true` 단일 쿼리로 처리. FIXED는 `blocked` 토글, CUSTOM은 존재 자체가 차단(항상 true).

### `uploaded_file` — 업로드 성공 파일 메타데이터

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `id` | `BIGSERIAL` | PK | |
| `original_name` | `VARCHAR(255)` | NOT NULL | 원본 파일명 |
| `extension` | `VARCHAR(50)` | | 추출 확장자(소문자, 없으면 NULL) |
| `size_bytes` | `BIGINT` | NOT NULL | |
| `content_type` | `VARCHAR(255)` | | 브라우저 보고 MIME(참고용) |
| `sha256` | `CHAR(64)` | | 무결성/중복 확인 |
| `storage` | `VARCHAR(20)` | NOT NULL | `blob` \| `local` |
| `storage_url` | `TEXT` | | 저장 위치 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT now() | |

---

## API

| 메서드 | 경로 | 설명 |
|--------|------|------|
| `GET` | `/api/extensions` | 고정+커스텀 정책 전체 조회 |
| `POST` | `/api/extensions` | 커스텀 확장자 추가 `{ extension }` |
| `DELETE` | `/api/extensions/:id` | 커스텀 확장자 삭제 |
| `PATCH` | `/api/extensions/fixed` | 고정 확장자 토글 `{ extension, blocked }` |
| `POST` | `/api/upload` | 파일 업로드 (multipart, field: `file`) |

응답 형식: 성공 `{ ok: true, data }`, 실패 `{ ok: false, reason }`.

**차단 응답 예시** (`POST /api/upload`, HTTP 422):
```json
{ "ok": false, "reason": "'.exe' 확장자는 차단 정책에 의해 업로드가 거부되었습니다." }
```

---

## 로컬 실행 방법

### 1. 사전 준비
- Node.js 20+ (개발 환경 확인: v24)
- PostgreSQL 접속 문자열 — [Neon](https://neon.tech) 무료 DB 권장(로컬/배포 공용)

### 2. 설치 & 환경변수
```bash
npm install
cp .env.example .env      # Windows PowerShell: copy .env.example .env
# .env 파일에 DATABASE_URL 입력 (Neon의 pooled connection 문자열, sslmode=require)
```

### 3. DB 마이그레이션 (테이블 생성 + 고정 확장자 시드)
```bash
npm run migrate
```

### 4. 개발 서버
```bash
npm run dev
# http://localhost:3000
```

> **파일 저장**: `.env` 에 `BLOB_READ_WRITE_TOKEN` 이 있으면 Vercel Blob, 없으면 `./uploads` 로컬 저장(개발용).

### 5. 테스트
```bash
npm test          # 단위(로직) + 통합(스키마 on PGlite), 총 31개
```

---

## 배포 (Vercel)

1. 이 저장소를 GitHub에 push.
2. [Neon](https://neon.tech)에서 무료 Postgres 생성 → **pooled** connection string 확보.
3. [Vercel](https://vercel.com)에서 저장소 Import.
4. **Storage → Blob** 생성 (자동으로 `BLOB_READ_WRITE_TOKEN` 주입) — 파일 영구 저장용.
5. **Environment Variables** 에 `DATABASE_URL` 등록.
6. 배포 후 최초 1회 스키마 적용:
   - 로컬에서 `.env` 의 `DATABASE_URL` 을 배포 DB로 두고 `npm run migrate`, 또는
   - Neon SQL 콘솔에 [`db/schema.sql`](db/schema.sql) 붙여넣기.
7. 배포 URL을 README 상단에 기입.

> Vercel 대신 Railway/Render도 가능 — 그 경우 Blob 대신 로컬 볼륨 또는 S3 사용. `lib/storage.ts` 만 교체하면 됨.

---

## 프로젝트 구조

```
app/
  page.tsx                    정책 관리 + 업로드 UI (클라이언트)
  api/extensions/route.ts     GET 목록 / POST 커스텀 추가
  api/extensions/[id]/route.ts DELETE 커스텀 삭제
  api/extensions/fixed/route.ts PATCH 고정 토글
  api/upload/route.ts         파일 업로드 + 차단 강제
lib/
  constants.ts    도메인 상수(고정 7종, 20자/200개)
  extensions.ts   정규화·검증·차단판정 (순수 함수, 클라/서버 공용)
  repository.ts   DB 접근 계층
  db.ts           PG 커넥션 풀
  storage.ts      파일 저장 추상화(Blob/로컬)
  http.ts         응답 헬퍼
db/
  schema.sql      테이블/인덱스/시드 정의
  schema.test.ts  실제 Postgres(PGlite) 통합 테스트
scripts/
  migrate.mjs     마이그레이션 실행
```
