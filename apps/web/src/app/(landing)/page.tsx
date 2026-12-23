/** @module 책임: 로그인하지 않은 사람이 여는 랜딩(`/`)을 정적 화면으로 낸다. 세션 쿠키가 있는 사람은 게이트가 `landing-signed-in`으로 넘긴다(#1269). */
import { constructMetadata } from '@/shell/site/metadata';

import { LandingScreen } from './_components/landing-screen';
import { LANDING_METADATA } from './_utils/landing-metadata';

export const metadata = constructMetadata(LANDING_METADATA);

export default function LandingPage() {
  return <LandingScreen visitor='guest' />;
}
