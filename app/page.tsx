'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CUSTOM_EXT_MAX_COUNT,
  CUSTOM_EXT_MAX_LENGTH,
} from '@/lib/constants';
import { validateCustomExtension } from '@/lib/extensions';

type ExtensionRow = {
  id: string;
  extension: string;
  kind: 'FIXED' | 'CUSTOM';
  blocked: boolean;
};

type ApiResult<T> = { ok: true; data: T } | { ok: false; reason: string };

async function api<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(url, init);
  return res.json();
}

export default function Home() {
  const [fixed, setFixed] = useState<ExtensionRow[]>([]);
  const [custom, setCustom] = useState<ExtensionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [inputError, setInputError] = useState('');

  // ── 초기 로드 ──────────────────────────────────────────────
  const load = useCallback(async () => {
    const r = await api<{ fixed: ExtensionRow[]; custom: ExtensionRow[] }>(
      '/api/extensions',
    );
    if (r.ok) {
      setFixed(r.data.fixed);
      setCustom(r.data.custom);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 현재 활성 차단 확장자 = 고정(blocked) + 커스텀 전체
  const activeBlocked = useMemo(
    () => [
      ...fixed.filter((f) => f.blocked).map((f) => f.extension),
      ...custom.map((c) => c.extension),
    ],
    [fixed, custom],
  );

  // ── 고정 확장자 토글 ───────────────────────────────────────
  async function toggleFixed(ext: ExtensionRow) {
    const next = !ext.blocked;
    setFixed((prev) =>
      prev.map((e) => (e.id === ext.id ? { ...e, blocked: next } : e)),
    );
    const r = await api<ExtensionRow>('/api/extensions/fixed', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extension: ext.extension, blocked: next }),
    });
    if (!r.ok) {
      setFixed((prev) =>
        prev.map((e) => (e.id === ext.id ? { ...e, blocked: !next } : e)),
      );
      alert(r.reason);
    }
  }

  // ── 커스텀 추가 ────────────────────────────────────────────
  async function addCustom() {
    const check = validateCustomExtension(input);
    if (!check.ok) {
      setInputError(check.reason);
      return;
    }
    if (custom.length >= CUSTOM_EXT_MAX_COUNT) {
      setInputError(`최대 ${CUSTOM_EXT_MAX_COUNT}개까지 등록할 수 있습니다.`);
      return;
    }
    const r = await api<ExtensionRow>('/api/extensions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extension: check.value }),
    });
    if (r.ok) {
      setCustom((prev) => [...prev, r.data]);
      setInput('');
      setInputError('');
    } else {
      setInputError(r.reason);
    }
  }

  // ── 커스텀 삭제 ────────────────────────────────────────────
  async function removeCustom(row: ExtensionRow) {
    const prev = custom;
    setCustom((c) => c.filter((e) => e.id !== row.id));
    const r = await api(`/api/extensions/${row.id}`, { method: 'DELETE' });
    if (!r.ok) {
      setCustom(prev);
      alert(r.reason);
    }
  }

  function onInputChange(v: string) {
    setInput(v.slice(0, CUSTOM_EXT_MAX_LENGTH));
    if (inputError) setInputError('');
  }

  return (
    <main className="container">
      {/* ── 브랜드 헤더 ─────────────────────────────────────── */}
      <div className="brand-row">
        <span className="brand-mark">f</span>
        <span className="brand-name">flow</span>
        <span className="brand-badge">내부 테스트</span>
      </div>
      <h1 className="page-title">파일 업로드 차단 기능 테스트</h1>
      <p className="page-sub">
        차단할 확장자를 설정하고, 실제 파일을 올려 정책이 적용되는지 바로
        확인하세요.
      </p>

      {/* ── 1. 파일 업로드 테스트 (메인) ───────────────────────── */}
      <UploadSection activeBlocked={activeBlocked} />

      {/* ── 2. 차단 정책 설정 ──────────────────────────────────── */}
      <div className="section-label">차단 정책 설정</div>

      {/* 고정 확장자 */}
      <section className="card">
        <h2>고정 확장자</h2>
        <p className="desc">
          자주 차단하는 확장자입니다. 클릭하면 해당 확장자 업로드가 차단됩니다.
          (기본: 해제)
        </p>
        {loading ? (
          <p className="empty">불러오는 중…</p>
        ) : (
          <div className="fixed-grid">
            {fixed.map((ext) => (
              <label
                key={ext.id}
                className={`fixed-item ${ext.blocked ? 'checked' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={ext.blocked}
                  onChange={() => toggleFixed(ext)}
                />
                {ext.extension}
              </label>
            ))}
          </div>
        )}
      </section>

      {/* 커스텀 확장자 */}
      <section className="card">
        <h2>커스텀 확장자</h2>
        <p className="desc">
          직접 차단할 확장자를 추가하세요. (최대 {CUSTOM_EXT_MAX_LENGTH}자 ·{' '}
          {CUSTOM_EXT_MAX_COUNT}개)
        </p>

        <div className="custom-input-row">
          <input
            type="text"
            placeholder="예: sh"
            value={input}
            maxLength={CUSTOM_EXT_MAX_LENGTH}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addCustom();
            }}
          />
          <button
            className="btn-primary"
            onClick={addCustom}
            disabled={input.trim().length === 0}
          >
            추가
          </button>
        </div>
        <p className="inline-error">{inputError}</p>

        <div className="count-row">
          <span>등록된 커스텀 확장자</span>
          <span>
            <strong>{custom.length}</strong> / {CUSTOM_EXT_MAX_COUNT}
          </span>
        </div>

        <div className="chips">
          {custom.length === 0 ? (
            <span className="empty">아직 추가된 확장자가 없습니다.</span>
          ) : (
            custom.map((ext) => (
              <span className="chip" key={ext.id}>
                {ext.extension}
                <button
                  aria-label={`${ext.extension} 삭제`}
                  onClick={() => removeCustom(ext)}
                >
                  ×
                </button>
              </span>
            ))
          )}
        </div>
      </section>
    </main>
  );
}

// ── 파일 업로드 섹션 ─────────────────────────────────────────
function UploadSection({ activeBlocked }: { activeBlocked: string[] }) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const json = (await res.json()) as ApiResult<{
        name: string;
        size: number;
        storage: string;
      }>;
      if (json.ok) {
        setMsg({
          type: 'success',
          text: `업로드 성공 — ${json.data.name} (${formatBytes(json.data.size)})`,
        });
      } else {
        setMsg({ type: 'error', text: `업로드 거부 — ${json.reason}` });
      }
    } catch {
      setMsg({ type: 'error', text: '네트워크 오류로 업로드에 실패했습니다.' });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <section className="card card-hero">
      <h2>파일 업로드 테스트</h2>
      <p className="desc">
        아래에 파일을 올리면 차단 정책이 실제로 적용됩니다.
      </p>

      <div
        className={`drop ${drag ? 'drag' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f) upload(f);
        }}
      >
        <div className="drop-icon">↑</div>
        <strong>{busy ? '업로드 중…' : '클릭하거나 파일을 드래그하세요'}</strong>
        <p>차단 대상 파일은 서버에서 사유와 함께 거부됩니다.</p>
        <input
          ref={inputRef}
          type="file"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
      </div>

      {msg && (
        <div className={`banner ${msg.type}`}>
          <span className="ico">{msg.type === 'success' ? '✓' : '✕'}</span>
          <span>{msg.text}</span>
        </div>
      )}

      <div className="active-summary">
        <span>현재 차단 중:</span>
        {activeBlocked.length === 0 ? (
          <span className="none">없음 (모든 파일 허용)</span>
        ) : (
          activeBlocked.map((ext) => (
            <span className="tag" key={ext}>
              {ext}
            </span>
          ))
        )}
      </div>
    </section>
  );
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
