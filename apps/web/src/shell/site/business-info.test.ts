import { describe, expect, it } from 'bun:test';

import { businessFieldText, businessInfo, MISSING_BUSINESS_FIELD } from './business-info';

describe('공개 사업자 정보', () => {
  it('상담 시간은 사장님이 고른 평일 09:00~18:00이다', () => {
    expect(businessInfo.supportHours).toBe('평일 09:00~18:00');
  });

  it('법정 표시 칸은 비어 있으면 입력 필요로 보인다', () => {
    expect(businessFieldText(null)).toBe(MISSING_BUSINESS_FIELD);
    expect(businessFieldText('eatbid')).toBe('eatbid');
  });
});
