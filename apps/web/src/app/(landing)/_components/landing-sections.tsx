/**
 * @module 책임: 랜딩의 구역 순서를 정한다 — 사장님이 확정한 랜딩 고해상도 L1(#897, 2026-12-13)의 순서 그대로 여는 칸 → 세 단계
 * 무대 → 지난 기록 비교 → 결과 확인 → 여러 사업장 → 이런 분께·가입 전 확인 → 입찰금액 확인 → 이용 방법 → 자주 묻는 질문이다(#1099). 시안의 요금 칸은
 * 요금 방식이 정해지기 전이라 뺐다(2026-12-18). 세션을 읽지 않고, 보는 사람(`visitor`)에 따라 시작 단추와 끝 구역의 신청 안내만 달라진다(#1269).
 */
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
import { LandingMotion } from './landing-motion';

export function LandingSections({ visitor }: { readonly visitor: LandingVisitor }) {
  return (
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
  );
}
