import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '파일 업로드 확장자 차단 정책',
  description: '확장자 기반 차단 정책 관리 및 안전한 파일 업로드 처리',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
