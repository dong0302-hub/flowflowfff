import { describe, it, expect } from 'vitest';
import {
  extractExtension,
  extractAllExtensionSegments,
  normalizeExtension,
  validateCustomExtension,
  evaluateUpload,
} from './extensions';

describe('extractExtension', () => {
  it('일반 파일명', () => {
    expect(extractExtension('report.pdf')).toBe('pdf');
  });
  it('대문자는 소문자로', () => {
    expect(extractExtension('IMAGE.PNG')).toBe('png');
  });
  it('다중 점은 마지막 세그먼트', () => {
    expect(extractExtension('archive.tar.gz')).toBe('gz');
  });
  it('확장자 없으면 null', () => {
    expect(extractExtension('Makefile')).toBeNull();
  });
  it('dotfile 은 확장자 없음', () => {
    expect(extractExtension('.gitignore')).toBeNull();
  });
  it('끝이 점이면 null', () => {
    expect(extractExtension('weird.')).toBeNull();
  });
  it('경로가 섞여도 파일명만', () => {
    expect(extractExtension('C:\\tmp\\a.EXE')).toBe('exe');
  });
});

describe('extractAllExtensionSegments', () => {
  it('이중 확장자 모두 추출', () => {
    expect(extractAllExtensionSegments('invoice.pdf.exe')).toEqual(['pdf', 'exe']);
  });
  it('단일 확장자', () => {
    expect(extractAllExtensionSegments('a.txt')).toEqual(['txt']);
  });
  it('확장자 없음', () => {
    expect(extractAllExtensionSegments('README')).toEqual([]);
  });
});

describe('normalizeExtension', () => {
  it('공백/대문자/선행점 정규화', () => {
    expect(normalizeExtension('  .SH ')).toBe('sh');
  });
});

describe('validateCustomExtension', () => {
  it('정상 입력', () => {
    const r = validateCustomExtension('sh');
    expect(r).toEqual({ ok: true, value: 'sh' });
  });
  it('선행 점 포함 입력 정규화', () => {
    expect(validateCustomExtension('.sh')).toEqual({ ok: true, value: 'sh' });
  });
  it('빈 값 거부', () => {
    expect(validateCustomExtension('   ').ok).toBe(false);
  });
  it('20자 초과 거부', () => {
    expect(validateCustomExtension('a'.repeat(21)).ok).toBe(false);
  });
  it('20자 경계 허용', () => {
    expect(validateCustomExtension('a'.repeat(20)).ok).toBe(true);
  });
  it('특수문자 거부', () => {
    expect(validateCustomExtension('sh!').ok).toBe(false);
  });
  it('고정 확장자는 커스텀으로 거부', () => {
    expect(validateCustomExtension('exe').ok).toBe(false);
    expect(validateCustomExtension('EXE').ok).toBe(false);
  });
});

describe('evaluateUpload', () => {
  const blocked = new Set(['exe', 'sh']);

  it('차단 확장자 거부', () => {
    const r = evaluateUpload('virus.exe', blocked);
    expect(r.blocked).toBe(true);
  });
  it('대문자 확장자도 차단', () => {
    const r = evaluateUpload('VIRUS.EXE', blocked);
    expect(r.blocked).toBe(true);
  });
  it('이중 확장자 우회 차단', () => {
    const r = evaluateUpload('invoice.pdf.exe', blocked);
    expect(r.blocked).toBe(true);
  });
  it('정상 파일 통과', () => {
    const r = evaluateUpload('photo.png', blocked);
    expect(r.blocked).toBe(false);
  });
  it('확장자 없는 파일 통과', () => {
    const r = evaluateUpload('README', blocked);
    expect(r.blocked).toBe(false);
  });
});
