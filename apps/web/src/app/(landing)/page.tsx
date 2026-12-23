/** @module 책임: 로그인하지 않은 사람이 여는 랜딩(`/`)을 정적 화면으로 낸다. 세션 쿠키가 있는 사람은 `next.config`의 rewrite가 `landing-signed-in`으로 넘긴다(#1269). */
import { constructMetadata } from '@/shell/site/metadata';

import { LandingSections } from './_components/landing-sections';
import { LandingShell } from './_components/landing-shell';
import { LANDING_METADATA } from './_utils/landing-metadata';

export const metadata = constructMetadata(LANDING_METADATA);

export default function LandingPage() {
  return (
    <LandingShell visitor='guest'>
      <LandingSections visitor='guest' />
    </LandingShell>
  );
}
