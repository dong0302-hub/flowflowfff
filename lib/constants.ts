/**
 * 도메인 상수 — 클라이언트/서버 양쪽에서 공유.
 * 검증 규칙을 한 곳에 모아 프론트/백엔드 정책 불일치를 방지한다.
 */

/** 과제에서 정의한 고정 차단 확장자 7종 (default uncheck). */
export const FIXED_EXTENSIONS = [
  'bat',
  'cmd',
  'com',
  'cpl',
  'exe',
  'scr',
  'js',
] as const;

export type FixedExtension = (typeof FIXED_EXTENSIONS)[number];

/** 커스텀 확장자 입력 최대 길이 (과제 요구). */
export const CUSTOM_EXT_MAX_LENGTH = 20;

/** 커스텀 확장자 최대 개수 (과제 요구). */
export const CUSTOM_EXT_MAX_COUNT = 200;

/** 확장자 kind 구분. */
export const KIND = {
  FIXED: 'FIXED',
  CUSTOM: 'CUSTOM',
} as const;

export type Kind = (typeof KIND)[keyof typeof KIND];

/** 고정 확장자 집합 (빠른 조회용). */
export const FIXED_EXTENSION_SET: ReadonlySet<string> = new Set(FIXED_EXTENSIONS);

/* ── 사진 업로드 규격 ──────────────────────────────────────────
 * 2MB 이내 jpg 파일만 허용, 화면 표시는 150×194px.
 * (.jpeg 는 .jpg 와 동일 포맷이므로 함께 허용)
 */
export const PHOTO_ALLOWED_EXTENSIONS = ['jpg', 'jpeg'] as const;

export const PHOTO_ALLOWED_EXTENSION_SET: ReadonlySet<string> = new Set(
  PHOTO_ALLOWED_EXTENSIONS,
);

/** 사진 최대 크기: 2MB */
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/** 사진 표시 규격(px) */
export const PHOTO_WIDTH = 150;
export const PHOTO_HEIGHT = 194;
