/** @module 책임: 첫 방문 랜딩(`/`)을 공개 셸에 세우고 위 머리에 쪽 안 메뉴와 로그인·이용 신청 입구를 넣는다(#478, #1096). 넓은 창 배율은 `landing.css`가 셸째 건다. */
import { PublicShell } from '@/shell/layout/public-shell';

import { LandingHeader } from './_components/landing-header';
import './_components/landing.css';

export default function LandingLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <PublicShell
      width='landing'
      headerExtra={<LandingHeader />}
      // eaT 화면 옆에서 쓰는 도구라 처음 오는 사람은 공식 서비스로 오해하기 쉽다. 운영 주체가 따로라는 사실만 한 줄 둔다.
      footerNote={<p>eatbid는 aT·eaT와 관계없는 민간 서비스예요.</p>}
    >
      {children}
    </PublicShell>
  );
}
