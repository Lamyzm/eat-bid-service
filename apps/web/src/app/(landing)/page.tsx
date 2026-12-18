/**
 * @module 책임: 처음 오는 사장님에게 eatbid가 무엇을 하는지 보이는 공개 랜딩(`/`)의 구역 순서를 정한다 — 사장님이 확정한 랜딩 고해상도 L1
 * (#897, 2026-12-13)의 순서 그대로 여는 칸 → 세 단계 무대 → 업체 사례 → 결과 확인 → 여러 사업장 → 이런 분께·가입 전 확인 → 바뀌는 아침
 * → 이용 방법 → 자주 묻는 질문이다(#1099). 시안의 요금 칸은 요금 방식이 정해지기 전이라 뺐다(2026-12-18). 세션을 읽지 않는 정적 화면이고,
 * 로그인한 사람은 게이트가 결과 화면으로 보낸다.
 */
import { constructMetadata } from '@/shell/site/metadata';

import { LandingMotion } from './_components/landing-motion';
import { DailySection } from './_daily/components/daily-section';
import { FaqSection } from './_faq/components/faq-section';
import { FitSection } from './_fit/components/fit-section';
import { OpenSection } from './_open/components/open-section';
import { ResultSection } from './_result/components/result-section';
import { SeatsSection } from './_seats/components/seats-section';
import { StageSection } from './_stage/components/stage-section';
import { StartSection } from './_start/components/start-section';
import { StorySection } from './_story/components/story-section';

const DESCRIPTION =
  '공고마다 얼마에 넣을지 AI가 알려드려요. 전국 급식 공고를 학습해 사업장마다 따로 알려드리고, eaT 옆에서 버튼 한 번으로 입찰금액 칸을 채워요.';

const TITLE = 'eatbid — 공고마다 얼마에 넣을지 AI가 알려드려요';

// 공유 카드·canonical·그림은 constructMetadata 하나가 짓는다(#569). 제목 안에 이미 사이트 이름이 있어 뒤에 붙이지 않는다.
export const metadata = constructMetadata({
  absoluteTitle: TITLE,
  description: DESCRIPTION,
  path: '/'
});

export default function LandingPage() {
  return (
    <div data-slot='landing-hero'>
      <LandingMotion />
      <OpenSection />
      <StageSection />
      <StorySection />
      <ResultSection />
      <SeatsSection />
      <FitSection />
      <DailySection />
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
