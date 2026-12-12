import { describe, expect, test } from 'bun:test';

import {
  areaList,
  areaText,
  firmName,
  presentBrowseLine,
  presentFirmChip,
  presentFirmOption
} from './firm-text';

const area = (code: string, label: string | null) => ({
  codeValueId: code,
  code,
  scheme: 'eat:eligibility-area',
  label
});

describe('업체를 부르는 글', () => {
  test('참가제한지역은 라벨의 / 하나로 시군구나 시도만 남기고, 라벨이 없으면 코드 대신 확인 안 됨으로 적는다', () => {
    expect(areaText(area('15653', '경남/김해시'))).toBe('김해시');
    expect(areaText(area('15000', '경남/전체'))).toBe('경남');
    expect(areaText(area('15999', '세종'))).toBe('세종');
    expect(areaText(area('15700', null))).toBe('지역 확인 안 됨');
  });

  test('이름이 없는 업체는 사업자번호로, 그것도 없으면 이름 없음으로 부른다', () => {
    expect(
      firmName({ supplierPartyId: '1', supplierLabel: '가나식품', businessNumber: '9000000016' })
    ).toBe('가나식품');
    expect(
      firmName({ supplierPartyId: '1', supplierLabel: null, businessNumber: '9000000016' })
    ).toBe('900-00-00016');
    expect(firmName({ supplierPartyId: '1', supplierLabel: null, businessNumber: null })).toBe(
      '이름 없음'
    );
  });

  test('둘러보기 줄은 업체 이름과 그 업체가 넣은 공고 지역이고, 넣은 공고가 없으면 그 사실을 쓴다', () => {
    const firm = {
      supplierPartyId: '7701',
      supplierLabel: '가나식품',
      businessNumber: '9000000016'
    };
    expect(
      presentBrowseLine({
        firm,
        eligibilityAreas: [area('15653', '경남/김해시'), area('15000', '경남/전체')]
      })
    ).toEqual({ name: '가나식품', market: '김해시, 경남 공고' });
    expect(presentBrowseLine({ firm, eligibilityAreas: [] }).market).toBe('넣은 공고가 없어요');
  });

  test('지역이 셋 이상이면 둘만 적고 나머지는 외 N곳으로 접는다', () => {
    expect(
      areaList([
        area('15653', '경남/김해시'),
        area('15000', '경남/전체'),
        area('11000', '서울/전체'),
        area('26000', '부산/전체')
      ])
    ).toBe('김해시, 경남 외 2곳');
  });

  test('검색 후보는 사업자번호를 하이픈으로 쓰고 최근 명단의 개찰일을 KST 달력으로 읽는다', () => {
    expect(
      presentFirmOption({
        supplierPartyId: '7701',
        supplierLabel: '가나식품',
        businessNumber: '9000000016',
        // UTC로는 27일이지만 KST로는 28일 새벽이다.
        lastOpenedAt: '2026-11-27T16:00:00Z',
        latestEligibilityAreas: [area('15653', '경남/김해시')]
      })
    ).toEqual({
      firmId: '7701',
      name: '가나식품',
      businessNumber: '900-00-00016',
      latest: '마지막 개찰 2026년 11월 28일 · 김해시 공고'
    });
    expect(
      presentFirmOption({
        supplierPartyId: '7',
        supplierLabel: null,
        businessNumber: '9000000035',
        lastOpenedAt: null,
        latestEligibilityAreas: null
      })
    ).toEqual({ firmId: '7', name: '900-00-00035', businessNumber: '900-00-00035', latest: null });
  });

  test('명단 지역이 없거나 비었으면 최근 명단은 개찰일만 쓴다', () => {
    const base = {
      supplierPartyId: '8',
      supplierLabel: '다라식품',
      businessNumber: null,
      lastOpenedAt: '2026-11-27T16:00:00Z'
    };
    for (const latestEligibilityAreas of [null, []]) {
      expect(presentFirmOption({ ...base, latestEligibilityAreas })).toEqual({
        firmId: '8',
        name: '다라식품',
        businessNumber: null,
        latest: '마지막 개찰 2026년 11월 28일'
      });
    }
  });

  test('최근 칩은 업체 번호와 부르는 이름만 싣는다', () => {
    expect(
      presentFirmChip({
        supplierPartyId: '7701',
        supplierLabel: '가나식품',
        businessNumber: '9000000016',
        viewedAt: '2026-12-05T03:00:00Z'
      })
    ).toEqual({ firmId: '7701', name: '가나식품' });
  });
});
