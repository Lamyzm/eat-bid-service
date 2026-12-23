/**
 * @module 책임: 세션 쿠키가 있는 사람이 `/`에서 보는 랜딩을 정적 화면으로 낸다. 구역은 같고, 시작 단추가 `내 홈으로`이며 끝 구역에 신청 안내가 없다(#1269).
 * `next.config`의 rewrite가 `/`를 이 화면으로 넘기므로 주소창에는 `/`가 남고, 이 주소를 직접 열면 게이트가 `/`로 보낸다.
 */
import { constructMetadata } from '@/shell/site/metadata';

import { LandingSections } from '../_components/landing-sections';
import { LandingShell } from '../_components/landing-shell';
import { LANDING_METADATA } from '../_utils/landing-metadata';

export const metadata = constructMetadata(LANDING_METADATA);

export default function SignedInLandingPage() {
  return (
    <LandingShell visitor='signed-in'>
      <LandingSections visitor='signed-in' />
    </LandingShell>
  );
}
