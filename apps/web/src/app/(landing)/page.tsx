/**
 * @module 책임: 처음 오는 사장님에게 eatbid가 무엇을 하는지 보이는 공개 랜딩(`/`)의 구역 순서를 정한다 — 첫 화면, 값을 정하는 근거,
 * 사용 방법, 공고 상세, 시작과 이용 요금, 자주 묻는 질문(#478 시안 11차 합본, #651 근거 구역). 세션을 읽지 않는 정적 화면이고, 로그인한 사람은 게이트가 결과 화면으로 보낸다.
 */
import { constructMetadata } from '@/shell/site/metadata';

import { DetailSection } from './_detail/components/detail-section';
import { FaqSection } from './_faq/components/faq-section';
import { HeroSection } from './_hero/components/hero-section';
import { HowSection } from './_how/components/how-section';
import { ProofSection } from './_proof/components/proof-section';
import { StartSection } from './_start/components/start-section';

const DESCRIPTION =
  'eaT에서 공고를 열면 그 공고에 넣을 eatbid 값을 옆 창에 띄워 드려요. 값은 사업장마다 따로 계산해요.';

const TITLE = 'eatbid — eaT 투찰 금액을 알려 드려요';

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
      <ProofSection />
      <HowSection />
      <DetailSection />
      <StartSection />
      <FaqSection />
    </div>
  );
}
