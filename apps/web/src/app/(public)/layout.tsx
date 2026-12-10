/** @module 책임: 로그인 없이 읽는 공개 화면(이용약관·개인정보처리방침)을 로고와 바닥글만 있는 공개 셸에 연결한다. */
import { PublicShell } from '@/shell/layout/public-shell';

export default function PublicLayout({ children }: { readonly children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
