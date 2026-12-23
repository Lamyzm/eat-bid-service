/**
 * @module 책임: 세션 쿠키가 있는 사람이 `/`에서 보는 랜딩을 정적 화면으로 낸다. 글과 구역은 같고 시작 단추만 `내 홈으로`다(#1269). 게이트가 `/`를
 * 이 화면으로 넘기므로 주소창에는 `/`가 남고, 이 주소를 직접 열면 게이트가 `/`로 보낸다.
 */
import { constructMetadata } from '@/shell/site/metadata';

import { LandingScreen } from '../_components/landing-screen';
import { LANDING_METADATA } from '../_utils/landing-metadata';

export const metadata = constructMetadata(LANDING_METADATA);

export default function SignedInLandingPage() {
  return <LandingScreen visitor='signed-in' />;
}
