import { NextResponse } from 'next/server';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(reason: string, status = 400) {
  return NextResponse.json({ ok: false, reason }, { status });
}
