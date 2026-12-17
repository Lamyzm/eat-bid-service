/**
 * @module 책임: 처음 오는 사장님에게 eatbid가 무엇을 하는지 보이는 공개 랜딩(`/`)의 구역 순서를 정한다 — 확정 와이어 L1(#897, 사장님
 * 2026-12-13)대로 첫 화면(AI 추천) → 쓰는 방법 세 단계 → 다른 업체 이야기 → 결과 확인 → 여러 사업장 → 이런 분께·가입 전 확인 → 이용
 * 방법·신청 → 자주 묻는 질문(#1096). 세션을 읽지 않는 정적 화면이고, 로그인한 사람은 게이트가 결과 화면으로 보낸다.
 */
import { constructMetadata } from '@/shell/site/metadata';

import { FaqSection } from './_faq/components/faq-section';
import { FirmsSection } from './_firms/components/firms-section';
import { FitSection } from './_fit/components/fit-section';
import { HeroSection } from './_hero/components/hero-section';
import { HowSection } from './_how/components/how-section';
import { ResultSection } from './_result/components/result-section';
import { StartSection } from './_start/components/start-section';
import { StorySection } from './_story/components/story-section';

const DESCRIPTION =
  'AI가 eaT 급식 공고마다, 사업장마다 넣을 값을 추천해요. eaT 옆 창에서 버튼을 누르면 입찰금액 칸에 들어가요.';

const TITLE = 'eatbid — AI가 넣을 값을 추천해요';

// 공유 카드·canonical·그림은 constructMetadata 하나가 짓는다(#569). 제목 안에 이미 사이트 이름이 있어 뒤에 붙이지 않는다.
export const metadata = constructMetadata({
  absoluteTitle: TITLE,
  description: DESCRIPTION,
  path: '/'
});

export default function LandingPage() {
  return (
    // 한국어 문장이 낱말 가운데서 줄을 바꾸지 않게 한다(좁은 창에서 'eaT에/서'처럼 갈라지면 읽기 어렵다).
    <div className='break-keep'>
      <HeroSection />
      <HowSection />
      <StorySection />
      <ResultSection />
      <FirmsSection />
      <FitSection />
      <StartSection />
      <FaqSection />
    </div>
  );
}
