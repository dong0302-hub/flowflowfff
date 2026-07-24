-- ============================================================================
-- 파일 업로드 확장자 차단 정책 스키마 (PostgreSQL)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- blocked_extension : 확장자 차단 정책 저장 (고정 + 커스텀 통합 테이블)
--
--  · kind = 'FIXED'  : 과제에서 정의한 고정 확장자 7종(bat,cmd,com,cpl,exe,scr,js)
--                       - blocked 컬럼(true/false)으로 체크 상태를 저장
--  · kind = 'CUSTOM' : 사용자가 추가한 커스텀 확장자
--                       - 행의 존재 자체가 "차단" 을 의미 (blocked 는 항상 true)
--
--  실제 업로드 차단 여부 = "extension 이 blocked=true 인 행에 존재하는가" 로 판정.
--  고정/커스텀을 한 테이블로 통합해 업로드 검증 로직을 단일 쿼리로 단순화했다.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blocked_extension (
    id          BIGSERIAL     PRIMARY KEY,
    extension   VARCHAR(20)   NOT NULL,                         -- 커스텀 입력 최대 20자 제약
    kind        VARCHAR(10)   NOT NULL
                              CHECK (kind IN ('FIXED', 'CUSTOM')),
    blocked     BOOLEAN       NOT NULL DEFAULT FALSE,           -- 차단 활성화 여부
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- 확장자는 대소문자 구분 없이 유일해야 함(EXE 와 exe 는 동일 취급) → 중복 추가 방지.
CREATE UNIQUE INDEX IF NOT EXISTS ux_blocked_extension_lower
    ON blocked_extension (lower(extension));

-- 목록 조회/카운트 시 kind 필터가 잦으므로 보조 인덱스.
CREATE INDEX IF NOT EXISTS ix_blocked_extension_kind
    ON blocked_extension (kind);

-- 업로드 검증(차단된 확장자만 조회) 최적화용 부분 인덱스.
CREATE INDEX IF NOT EXISTS ix_blocked_extension_active
    ON blocked_extension (lower(extension))
    WHERE blocked = TRUE;

-- 고정 확장자 7종 시드. default 는 uncheck(blocked=false).
-- 이미 존재하면 무시(재실행 안전).
INSERT INTO blocked_extension (extension, kind, blocked) VALUES
    ('bat', 'FIXED', FALSE),
    ('cmd', 'FIXED', FALSE),
    ('com', 'FIXED', FALSE),
    ('cpl', 'FIXED', FALSE),
    ('exe', 'FIXED', FALSE),
    ('scr', 'FIXED', FALSE),
    ('js',  'FIXED', FALSE)
ON CONFLICT (lower(extension)) DO NOTHING;


-- ----------------------------------------------------------------------------
-- uploaded_file : 실제 업로드에 성공(차단 통과)한 파일의 메타데이터
--
--  바이너리 원본은 Vercel Blob 또는 로컬 디스크에 저장하고,
--  여기에는 이력/감사(audit)를 위한 메타데이터만 기록한다.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uploaded_file (
    id             BIGSERIAL    PRIMARY KEY,
    original_name  VARCHAR(255) NOT NULL,              -- 업로드 당시 원본 파일명
    extension      VARCHAR(50),                        -- 추출한 확장자 (소문자, 없으면 NULL)
    size_bytes     BIGINT       NOT NULL,
    content_type   VARCHAR(255),                       -- 브라우저가 보고한 MIME (참고용)
    sha256         CHAR(64),                           -- 무결성/중복 확인용 해시
    storage        VARCHAR(20)  NOT NULL,              -- 'blob' | 'local'
    storage_url    TEXT,                               -- 저장 위치 URL/경로
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_uploaded_file_created_at
    ON uploaded_file (created_at DESC);
