import { describe, expect, test } from 'bun:test';

import { resultWire } from '@/app/(workspace)/home/__fixtures__/national';
import type { SidoCount } from './present-openings';
import { awardedText, countsSentence, resultDetails, resultsTitle } from './present-results';

const TODAY = '2026-11-23';

describe('방금 나온 결과 한 줄', () => {
  test('낙찰률은 소수 셋째 자리까지, 개찰 시각은 한국 시각으로 쓴다', () => {
    expect(awardedText(resultWire())).toBe('88.127%');
    expect(resultDetails(resultWire(), TODAY)).toEqual(['09:00', '경남', '참여 167곳']);
  });

  test('오늘 개찰한 공고가 아니면 시각 앞에 날을 붙인다', () => {
    const late = resultWire({ openedAt: '2026-11-22T08:00:00Z' });
    expect(resultDetails(late, TODAY)[0]).toBe('22일 17:00');
  });

  test('못 본 값은 지어내지 않는다', () => {
    const unseen = resultWire({
      awardedBidRate: null,
      openedAt: null,
      listCount: null,
      region: { sido: null, sigungu: null }
    });
    expect(awardedText(unseen)).toBe('낙찰률 모름');
    expect(resultDetails(unseen, TODAY)).toEqual(['지역 모름']);
  });
});

describe('오늘 개찰 수와 나온 결과 수', () => {
  const gyeongnam: SidoCount = {
    id: '48',
    name: '경남',
    count: 327,
    shapeKeys: ['south-gyeongsang'],
    share: 1,
    step: 5
  };
  const day = { total: 3567, sidos: [gyeongnam] };

  test('줄이 걸린 지역의 개찰 수와 결과 수를 한 문장으로 말한다', () => {
    expect(countsSentence({ sido: null, arrived: 1204 }, day)).toBe(
      '오늘 개찰은 3,567건, 오늘 나온 결과는 1,204건이에요'
    );
    expect(countsSentence({ sido: '48', arrived: 88 }, day)).toBe(
      '경남 오늘 개찰은 327건, 오늘 나온 결과는 88건이에요'
    );
  });

  test('나온 결과가 없으면 없다고 하고, 아직 못 읽었으면 개찰 수만 말한다', () => {
    expect(countsSentence({ sido: null, arrived: 0 }, day)).toBe(
      '오늘 개찰은 3,567건, 아직 나온 결과가 없어요'
    );
    expect(countsSentence({ sido: '48', arrived: 0 }, day)).toBe(
      '경남 오늘 개찰은 327건, 아직 나온 결과가 없어요'
    );
    expect(countsSentence({ sido: null, arrived: null }, day)).toBe('오늘 개찰은 3,567건이에요');
    expect(countsSentence({ sido: '48', arrived: null }, day)).toBe('경남 오늘 개찰은 327건이에요');
  });

  test('어제 개찰한 공고의 결과만 들어온 지역은 개찰 0건이다', () => {
    expect(countsSentence({ sido: '36', arrived: 1 }, day)).toBe(
      '고른 지역 오늘 개찰은 0건, 오늘 나온 결과는 1건이에요'
    );
  });
});

describe('방금 나온 결과의 제목', () => {
  const sidos = [{ id: '48', name: '경남' }];

  test('지역을 고르면 그 지역 이름을 말하고, 전국이면 방금 나온 결과다', () => {
    expect(resultsTitle('48', sidos)).toBe('경남 개찰 결과');
    expect(resultsTitle(null, sidos)).toBe('방금 나온 결과');
  });
});
