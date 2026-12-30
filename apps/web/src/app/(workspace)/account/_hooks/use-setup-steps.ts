/** @module 책임: 머리의 준비 단계를 등록한 사업장과 준비 상태에서 구한다. 둘 가운데 하나라도 모르면 단계를 말하지 않는다. */
'use client';

import { setupSteps, type SetupStep } from '../_utils/readiness-view';
import { useBusinesses, useReadiness } from './use-account-reads';

/** 모두 끝났거나 아직 모르면 빈 목록이다. */
export function useSetupSteps(): readonly SetupStep[] {
  const businesses = useBusinesses();
  const readiness = useReadiness();
  if (businesses.kind !== 'ready' || readiness.kind !== 'ready') return [];
  return setupSteps({
    businessCount: businesses.value.businesses.length,
    pass: readiness.value.pass,
    connections: readiness.value.businesses
  });
}
