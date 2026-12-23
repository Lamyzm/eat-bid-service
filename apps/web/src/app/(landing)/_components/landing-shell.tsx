/**
 * @module 책임: 랜딩의 위 머리와 바닥글을 공개 셸에 세운다. 두 랜딩의 화면과 오류 화면이 함께 써서 실패해도 머리와 바닥글이 남고, 보는 사람(`visitor`)에
 * 따라 머리 단추만 달라진다(#1269). 넓은 창 배율은 `landing.css`가 셸째 걸고, 좁은 판은
 * `landing-narrow.css`가 맡는다(#1272).
 */
import type { ReactNode } from 'react';

import { PublicShell } from '@/shell/layout/public-shell';

import type { LandingVisitor } from '../_utils/landing-entry';
import { LandingHeader } from './landing-header';
import './landing.css';
// 좁은 판은 같은 선택자를 뒤에서 덮는다. 두 줄의 순서를 바꾸면 좁은 창이 무너진다.
import './landing-narrow.css';

interface LandingShellProps {
  readonly visitor: LandingVisitor;
  readonly children: ReactNode;
}

export function LandingShell({ visitor, children }: LandingShellProps) {
  return (
    <PublicShell
      width='landing'
      introLink={false}
      headerExtra={<LandingHeader visitor={visitor} />}
      // eaT 화면 옆에서 쓰는 도구라 처음 오는 사람은 공식 서비스로 오해하기 쉽다. 운영 주체가 따로라는 사실만 한 줄 둔다.
      footerNote={<p>eatbid는 aT·eaT와 관계없는 민간 서비스예요.</p>}
    >
      {children}
    </PublicShell>
  );
}
