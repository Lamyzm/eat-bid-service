/**
 * @module 책임: 로그인 없이 읽는 공개 화면(이용약관·개인정보처리방침·도움말)을 로고와 `도움말`·`로그인`(로그인한 사람은 `내 홈`) 입구만 있는 공개 셸에 연결한다.
 *
 * 확장 설치의 중간 단계와 글 하나를 읽는 화면에서 도움말 첫 화면으로 한 번에 돌아가는 길은 로고 옆 `도움말`이다(#1596). 도움말은 로그인이 막힌 사람이 읽는 곳이라 머리에 로그인 입구가 있어야 한다(onboarding spec §1.4). 서버는 세션을 읽지 않아 화면이 정적이고,
 * 로그인한 사람의 `내 홈`은 브라우저가 바꿔 단다(`public-entry-link.tsx`).
 */
import Link from 'next/link';

import { PublicEntryLink } from '@/shell/layout/public-entry-link';
import { PublicShell } from '@/shell/layout/public-shell';

const HEADER_LINK =
  'pressable inline-flex min-h-11 items-center rounded-control px-3 text-label font-semibold text-ink-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50';

export default function PublicLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <PublicShell
      headerExtra={
        <nav
          aria-label='도움말과 로그인'
          className='-ms-3 flex flex-1 items-center justify-between'
        >
          <Link href='/help' className={HEADER_LINK}>
            도움말
          </Link>
          <PublicEntryLink className={HEADER_LINK} />
        </nav>
      }
    >
      {children}
    </PublicShell>
  );
}
