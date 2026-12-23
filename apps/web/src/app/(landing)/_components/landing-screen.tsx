/**
 * @module 책임: 랜딩을 공개 셸에 세우고 구역 순서를 정한다 — 사장님이 확정한 랜딩 고해상도 L1(#897, 2026-12-13)의 순서 그대로 여는 칸 → 세 단계
 * 무대 → 업체 사례 → 결과 확인 → 여러 사업장 → 이런 분께·가입 전 확인 → 바뀌는 아침 → 이용 방법 → 자주 묻는 질문이다(#1099). 시안의 요금 칸은
 * 요금 방식이 정해지기 전이라 뺐다(2026-12-18). 세션을 읽지 않고, 보는 사람(`visitor`)에 따라 시작 단추만 달라진다(#1269). 넓은 창 배율은
 * `landing.css`가 셸째 건다.
 */
import { PublicShell } from '@/shell/layout/public-shell';

import { DailySection } from '../_daily/components/daily-section';
import { FaqSection } from '../_faq/components/faq-section';
import { FitSection } from '../_fit/components/fit-section';
import { OpenSection } from '../_open/components/open-section';
import { ResultSection } from '../_result/components/result-section';
import { SeatsSection } from '../_seats/components/seats-section';
import { StageSection } from '../_stage/components/stage-section';
import { StartSection } from '../_start/components/start-section';
import { StorySection } from '../_story/components/story-section';
import type { LandingVisitor } from '../_utils/landing-entry';
import { LandingHeader } from './landing-header';
import { LandingMotion } from './landing-motion';
import './landing.css';

export function LandingScreen({ visitor }: { readonly visitor: LandingVisitor }) {
  return (
    <PublicShell
      width='landing'
      headerExtra={<LandingHeader visitor={visitor} />}
      // eaT 화면 옆에서 쓰는 도구라 처음 오는 사람은 공식 서비스로 오해하기 쉽다. 운영 주체가 따로라는 사실만 한 줄 둔다.
      footerNote={<p>eatbid는 aT·eaT와 관계없는 민간 서비스예요.</p>}
    >
      <div data-slot='landing-hero'>
        <LandingMotion />
        <OpenSection visitor={visitor} />
        <StageSection />
        <StorySection />
        <ResultSection />
        <SeatsSection />
        <FitSection />
        <DailySection visitor={visitor} />
        <StartSection />
        <FaqSection />
        <div className='footmark' data-p='' aria-hidden='true'>
          <div className='wrap'>
            <div className='mark'>eatbid</div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
