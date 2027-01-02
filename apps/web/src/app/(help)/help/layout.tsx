/**
 * @module 책임: 도움말의 모든 화면을 묶음 탭과 찾기가 늘 보이는 머리 아래에 세운다(#1713). 서버는 세션도 API도 읽지 않는다. 로그인이 막힌 사람이 읽는 글이라 로그인 게이트 밖에 있다
 * (ADR 0096).
 */
import { PublicShell } from '@/shell/layout/public-shell';

import { HelpBar } from './_bar/components/help-bar';

export default function HelpLayout({ children }: LayoutProps<'/help'>) {
  return (
    <PublicShell width='landing' headerExtra={<HelpBar />}>
      {children}
    </PublicShell>
  );
}
