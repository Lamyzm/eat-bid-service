/**
 * @module 책임: 운영자 route 묶음 `(admin)`을 공통 계정 chrome에 연결한다(ADR 0089 결정 9).
 *
 * 권한의 권위는 서버 `OperatorGuard`다. 운영자가 아니면 각 화면이 API의 403을 "볼 수 없음"으로 그린다. 운영 탭(고객·중복 투찰·설정)과
 * 메뉴 `운영`은 운영 틀(#385)이 이 layout에 더한다.
 */
import { AccountShell } from '@/capabilities/account/server';

export default function AdminLayout({ children }: { readonly children: React.ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
