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
