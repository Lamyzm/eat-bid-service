import { describe, expect, test } from 'bun:test';

import {
  CHUNCHEON,
  DAEJEON,
  NAMHAE,
  RULE,
  firmListResponse
} from '@/app/(admin)/admin/firms/__fixtures__/firms';
import { periodName } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import { areaNames } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';

import {
  countedText,
  groupNote,
  recommendableText,
  setAsideText,
  sharePercentText
} from './rule-text';

const names = areaNames(firmListResponse().areas);

describe('기준의 글', () => {
  test('묶음 옆의 기준은 응답의 숫자로 만든다', () => {
    const response = firmListResponse();
    expect(groupNote(response, 'both')).toBe('투찰 300건 이상, 낙찰은 평균의 82.5% 미만');
    expect(groupNote(response, 'many')).toBe('투찰 300건 이상');
    expect(groupNote(response, 'few')).toBe('참여 업체 평균 5건 이상, 낙찰은 평균의 82.5% 미만');
  });

  test('나눌 수 없거나 바꾼 기준이 아직 반영되지 않았으면 그 까닭을 적는다', () => {
    expect(groupNote(firmListResponse({ rule: null }), 'all')).toContain('기준을 아직 정하지 않아');
    const uncounted = firmListResponse({ countedHighBidFloorMultiplier: null });
    expect(groupNote(uncounted, 'many')).toContain('높은 투찰 건수를 계산한 뒤에');
    const changed = firmListResponse({ countedHighBidFloorMultiplier: '1.3000' });
    expect(groupNote(changed, 'both')).toContain('다음 계산부터');
    expect(groupNote(changed, 'many')).toBe('투찰 300건 이상');
  });

  test('비율의 소수점은 반올림하지 않고 옮긴다', () => {
    expect(['0.800000', '0.825000', '1.000000', '0.005000'].map(sharePercentText)).toEqual([
      '80%',
      '82.5%',
      '100%',
      '0.5%'
    ]);
  });

  test('빼기로 한 지역은 이름으로 적고 셋부터는 줄인다', () => {
    expect(setAsideText('excluded-area', RULE, names).hide).toBe(
      '경남 남해군이 주 지역인 업체 빼기'
    );
    const three = {
      ...RULE,
      excludedAreaCodeValueIds: [DAEJEON, CHUNCHEON, NAMHAE].map((area) => area.codeValueId)
    };
    expect(setAsideText('excluded-area', three, names).mark).toBe(
      '대전·강원 춘천시 외 1곳이 주 지역'
    );
    expect(setAsideText('inactive', RULE, names)).toEqual({
      hide: '최근 45일 투찰이 없는 업체 빼기',
      show: '최근 45일 투찰이 없는 업체도 보기',
      mark: '최근 45일 투찰 없음'
    });
    expect(setAsideText('few-recommendable', RULE, names)).toEqual({
      hide: '추천이 나오는 공고가 27.5% 미만인 업체 빼기',
      show: '추천이 나오는 공고가 27.5% 미만인 업체도 보기',
      mark: '추천이 나오는 공고가 27.5% 미만'
    });
  });
});

describe('세는 기간의 글', () => {
  test('추천이 나오는 공고 비율이 어느 기간의 무엇 가운데인지 적는다', () => {
    expect(recommendableText('2026년')).toStartWith('추천이 나오는 공고 비율은 2026년 투찰 가운데');
  });

  test('한 해를 꽉 채우면 그해 이름을, 두 해에 걸치면 12달이라고 부른다', () => {
    expect(periodName({ fromKst: '2026-01-01', throughKst: '2026-12-31' })).toBe('2026년');
    expect(periodName({ fromKst: '2026-02-01', throughKst: '2027-01-31' })).toBe('12달');
  });

  test('두 해에 걸친 기간은 끝날의 해도 적고 계산한 때를 잇는다', () => {
    const asOf = '2027-02-03T03:00:00Z';
    expect(
      countedText({ fromKst: '2026-02-01', throughKst: '2027-01-31' }, '2027-02-02T12:40:00Z', asOf)
    ).toBe('2026년 2월 1일~2027년 1월 31일 개찰 결과로 어제 21:40에 계산했어요');
    expect(countedText({ fromKst: '2026-01-01', throughKst: '2026-12-31' }, asOf, asOf)).toBe(
      '2026년 1월 1일~12월 31일 개찰 결과로 오늘 12:00에 계산했어요'
    );
  });
});
