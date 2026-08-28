/**
 * 확장자 정규화 · 검증 · 업로드 차단 판정 로직.
 *
 * 순수 함수로 분리 → 단위 테스트가 쉽고, 서버/클라이언트가 동일 규칙을 공유한다.
 * (클라이언트 검증은 UX용, 서버 검증이 최종 방어선 — validateCustomExtension 는 서버에서 재실행)
 */

import {
  CUSTOM_EXT_MAX_LENGTH,
  FIXED_EXTENSION_SET,
  PHOTO_ALLOWED_EXTENSION_SET,
  PHOTO_MAX_BYTES,
} from './constants';

export type ValidationResult =
  | { ok: true; value: string }
  | { ok: false; reason: string };

/**
 * 파일명에서 확장자를 추출한다.
 *  - 마지막 '.' 뒤 세그먼트를 소문자로 반환
 *  - 확장자가 없으면(점 없음/dotfile 등) null
 *
 * 예) "report.PDF" -> "pdf", "archive.tar.gz" -> "gz",
 *     "Makefile" -> null, ".gitignore" -> null, "a." -> null
 */
export function extractExtension(filename: string): string | null {
  if (!filename) return null;
  // 경로 구분자 제거 (원본명에 경로가 섞여 들어오는 경우 방어)
  const base = filename.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  // 점이 없거나(-1), 맨 앞(dotfile), 맨 뒤(끝이 점)면 확장자 없음
  if (dot <= 0 || dot === base.length - 1) return null;
  return base.slice(dot + 1).toLowerCase();
}

/**
 * 파일명에 포함된 "모든" 확장자 세그먼트를 소문자로 반환.
 * 이중 확장자 공격(예: invoice.pdf.exe) 방어에 사용.
 * 예) "invoice.pdf.exe" -> ["pdf", "exe"]
 */
export function extractAllExtensionSegments(filename: string): string[] {
  if (!filename) return [];
  const base = filename.split(/[\\/]/).pop() ?? '';
  const parts = base.split('.');
  // 첫 세그먼트는 파일 본체이므로 제외
  return parts
    .slice(1)
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.length > 0);
}

/**
 * 커스텀 확장자 입력값을 정규화.
 *  - 앞뒤 공백 제거, 소문자화, 선행 '.' 제거
 * 예) "  .SH " -> "sh"
 */
export function normalizeExtension(input: string): string {
  return input.trim().toLowerCase().replace(/^\.+/, '');
}

/**
 * 커스텀 확장자 추가 시 입력값 검증.
 * 정규화 → 규칙 검사 순.
 */
export function validateCustomExtension(input: string): ValidationResult {
  if (input == null) {
    return { ok: false, reason: '확장자를 입력해 주세요.' };
  }

  const value = normalizeExtension(input);

  if (value.length === 0) {
    return { ok: false, reason: '확장자를 입력해 주세요.' };
  }

  if (value.length > CUSTOM_EXT_MAX_LENGTH) {
    return {
      ok: false,
      reason: `확장자는 최대 ${CUSTOM_EXT_MAX_LENGTH}자까지 입력할 수 있습니다.`,
    };
  }

  // 확장자로 유효한 문자만 허용: 영문/숫자 (필요 시 점 포함은 정책적으로 배제)
  if (!/^[a-z0-9]+$/.test(value)) {
    return {
      ok: false,
      reason: '확장자는 영문·숫자만 사용할 수 있습니다.',
    };
  }

  // 고정 확장자는 별도 영역에서 관리 → 커스텀으로 중복 추가 금지
  if (FIXED_EXTENSION_SET.has(value)) {
    return {
      ok: false,
      reason: `'${value}' 는 고정 확장자입니다. 고정 확장자 영역에서 관리해 주세요.`,
    };
  }

  return { ok: true, value };
}

/**
 * 업로드 파일의 차단 여부 판정.
 *
 * @param filename       업로드 파일명
 * @param blockedSet     현재 활성 차단 확장자 집합(소문자) — 고정(blocked=true) ∪ 커스텀 전체
 * @returns 차단이면 { blocked:true, reason, matched }, 통과면 { blocked:false, extension }
 */
export function evaluateUpload(
  filename: string,
  blockedSet: ReadonlySet<string>,
):
  | { blocked: true; reason: string; matched: string }
  | { blocked: false; extension: string | null } {
  const segments = extractAllExtensionSegments(filename);

  // 이중 확장자 포함, 모든 확장자 세그먼트 중 하나라도 차단 목록에 있으면 거부
  for (const seg of segments) {
    if (blockedSet.has(seg)) {
      return {
        blocked: true,
        reason: `'.${seg}' 확장자는 차단 정책에 의해 업로드가 거부되었습니다.`,
        matched: seg,
      };
    }
  }

  return { blocked: false, extension: extractExtension(filename) };
}

/**
 * 사진 업로드 규격 검증: 2MB 이내 jpg 파일만 허용.
 * 클라이언트(UX) / 서버(최종 방어선) 양쪽에서 동일하게 사용한다.
 */
export function validatePhotoUpload(
  filename: string,
  sizeBytes: number,
): { ok: true } | { ok: false; reason: string } {
  const ext = extractExtension(filename);
  if (ext === null || !PHOTO_ALLOWED_EXTENSION_SET.has(ext)) {
    return { ok: false, reason: 'jpg 파일만 업로드할 수 있습니다.' };
  }

  if (sizeBytes <= 0) {
    return { ok: false, reason: '빈 파일은 업로드할 수 없습니다.' };
  }

  if (sizeBytes > PHOTO_MAX_BYTES) {
    return {
      ok: false,
      reason: `사진 크기는 2MB 이내여야 합니다. (현재 ${(sizeBytes / 1024 / 1024).toFixed(1)}MB)`,
    };
  }

  return { ok: true };
}
