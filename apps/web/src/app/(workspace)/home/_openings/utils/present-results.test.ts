import { describe, expect, test } from 'bun:test';

import { resultWire } from '@/app/(workspace)/home/__fixtures__/national';
import { awardedText, resultDetails } from './present-results';

describe('방금 나온 결과 한 줄', () => {
  test('낙찰률은 소수 셋째 자리까지, 개찰 시각은 한국 시각으로 쓴다', () => {
    expect(awardedText(resultWire())).toBe('88.127%');
    expect(resultDetails(resultWire())).toEqual(['09:00', '경남', '참여 167곳']);
  });

  test('못 본 값은 지어내지 않는다', () => {
    const unseen = resultWire({
      awardedBidRate: null,
      openedAt: null,
      listCount: null,
      region: { sido: null, sigungu: null }
    });
    expect(awardedText(unseen)).toBe('낙찰률 모름');
    expect(resultDetails(unseen)).toEqual(['지역 모름']);
  });
});
