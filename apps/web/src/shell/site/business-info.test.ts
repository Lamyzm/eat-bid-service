import { describe, expect, it } from 'bun:test';

import {
  businessInfo,
  ftcBusinessInfoUrl,
  legalDisplayGaps,
  PENDING_LEGAL_FIELDS
} from './business-info';
import type { BusinessInfo } from './business-info';

describe('공개 사업자 정보', () => {
  it('상담 시간은 사장님이 고른 평일 09:00~18:00이다', () => {
    expect(businessInfo.supportHours).toBe('평일 09:00~18:00');
  });

  it('비어 있는 법정 칸은 모두 기다리는 일이 적혀 있고, 채운 칸은 그 목록에 남지 않는다', () => {
    // 칸을 채우고 목록을 그대로 두거나, 칸을 비우고 목록에 적지 않으면 여기서 깨진다(#709).
    expect(legalDisplayGaps().map(String).toSorted()).toEqual(
      Object.keys(PENDING_LEGAL_FIELDS).toSorted()
    );
  });

  it('기다리는 일마다 issue 번호를 적는다', () => {
    for (const pending of Object.values(PENDING_LEGAL_FIELDS)) {
      expect(Number.isInteger(pending.issue) && pending.issue > 0).toBe(true);
      expect(pending.waiting.length).toBeGreaterThan(0);
    }
  });

  it('빈칸 판정은 상담 시간을 법정 칸으로 세지 않는다', () => {
    const filled: BusinessInfo = {
      companyName: 'eatbid',
      representative: '대표',
      registrationNumber: '123-45-67890',
      mailOrderNumber: '신고 면제(간이과세자)',
      address: '주소',
      contactEmail: 'help@example.com',
      contactPhone: '010-0000-0000',
      hostingProvider: 'eatbid',
      privacyOfficer: '대표',
      supportHours: null
    };
    expect(legalDisplayGaps(filled)).toEqual([]);
  });

  it('공정위 사업자정보 링크는 사업자등록번호가 있을 때만 하이픈을 뺀 번호로 만든다', () => {
    expect(ftcBusinessInfoUrl(null)).toBeNull();
    expect(ftcBusinessInfoUrl('123-45-67890')).toEndWith('wrkr_no=1234567890');
    expect(ftcBusinessInfoUrl(' 123 45 67890 ')).toEndWith('wrkr_no=1234567890');
  });
});
